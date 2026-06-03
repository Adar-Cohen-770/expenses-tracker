"""
Phase 2 tests: 2FA Email-OTP flow, Google OAuth session exchange, and updated
auth model (auth_provider, two_fa_enabled) on /auth/me and /auth/register.

Uses pymongo for direct DB inspection of otp_codes collection and TTL index.
"""
import os
import uuid
import time
import pytest
import requests
from pymongo import MongoClient

# ---------- Config ----------
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.strip().split("=", 1)[1].strip().strip('"')
                break
BASE_URL = (BASE_URL or "").rstrip("/")
API = f"{BASE_URL}/api"

MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "test_database"
# Load from backend/.env to stay in sync
with open("/app/backend/.env") as f:
    for line in f:
        line = line.strip()
        if line.startswith("MONGO_URL="):
            MONGO_URL = line.split("=", 1)[1].strip().strip('"')
        elif line.startswith("DB_NAME="):
            DB_NAME = line.split("=", 1)[1].strip().strip('"')

mongo_client = MongoClient(MONGO_URL)
mdb = mongo_client[DB_NAME]


# ---------- Helpers ----------
def _register(email_prefix="test_2fa"):
    email = f"{email_prefix}_{uuid.uuid4().hex[:8]}@example.com"
    password = "Passw0rd!"
    s = requests.Session()
    r = s.post(f"{API}/auth/register", json={"email": email, "password": password, "name": "Tester"}, timeout=20)
    assert r.status_code == 200, r.text
    return {"session": s, "email": email, "password": password, "data": r.json()}


# ---------- Register / login (refactored fields) ----------
class TestRegisterAndModel:
    def test_register_includes_new_fields(self):
        u = _register("test_reg_2fa")
        d = u["data"]
        assert d["auth_provider"] == "local"
        assert d["two_fa_enabled"] is False
        assert d["email"] == u["email"]
        assert d["role"] == "user"

    def test_me_includes_new_fields(self):
        u = _register("test_me_2fa")
        r = u["session"].get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["auth_provider"] == "local"
        assert d["two_fa_enabled"] is False

    def test_login_without_2fa_returns_user_and_cookies(self):
        u = _register("test_login_no2fa")
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": u["email"], "password": u["password"]}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["requires_otp"] is False
        assert d["user"] is not None
        assert d["user"]["email"] == u["email"]
        assert d["user"]["two_fa_enabled"] is False
        assert d["user"]["auth_provider"] == "local"
        assert s.cookies.get("access_token"), "access_token cookie missing"
        assert s.cookies.get("refresh_token"), "refresh_token cookie missing"


# ---------- 2FA enable/disable ----------
class TestToggle2FA:
    def test_enable_2fa_wrong_password_rejected(self):
        u = _register("test_2fa_enable_wrong")
        r = u["session"].post(f"{API}/auth/2fa/enable", json={"password": "wrong-pass"}, timeout=20)
        assert r.status_code == 401, r.text

    def test_enable_2fa_correct_password(self):
        u = _register("test_2fa_enable_ok")
        r = u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["two_fa_enabled"] is True
        # Confirm on /me
        me = u["session"].get(f"{API}/auth/me", timeout=20).json()
        assert me["two_fa_enabled"] is True

    def test_disable_2fa_correct_password(self):
        u = _register("test_2fa_disable_ok")
        # First enable
        r1 = u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20)
        assert r1.status_code == 200
        r2 = u["session"].post(f"{API}/auth/2fa/disable", json={"password": u["password"]}, timeout=20)
        assert r2.status_code == 200
        assert r2.json()["two_fa_enabled"] is False
        me = u["session"].get(f"{API}/auth/me", timeout=20).json()
        assert me["two_fa_enabled"] is False

    def test_2fa_enable_requires_auth(self):
        r = requests.post(f"{API}/auth/2fa/enable", json={"password": "x"}, timeout=20)
        assert r.status_code == 401


# ---------- 2FA login OTP flow ----------
class TestOTPLogin:
    def test_login_with_2fa_enabled_returns_otp_required_and_persists_code(self):
        u = _register("test_otp_login")
        # Enable 2FA
        assert u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20).status_code == 200

        # Fresh session - login should require OTP and NOT set cookies
        s2 = requests.Session()
        r = s2.post(f"{API}/auth/login", json={"email": u["email"], "password": u["password"]}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["requires_otp"] is True
        assert d.get("user") is None
        assert d["message"] == "OTP sent to your email"
        # cookies NOT set
        assert not s2.cookies.get("access_token"), "access_token should NOT be set when OTP required"

        # otp_codes entry exists
        otp_doc = mdb.otp_codes.find_one({"email": u["email"]})
        assert otp_doc is not None, "OTP not persisted in otp_codes collection"
        assert "otp" in otp_doc and len(otp_doc["otp"]) == 6 and otp_doc["otp"].isdigit()
        assert "expires_at" in otp_doc

    def test_verify_otp_invalid_returns_400(self):
        u = _register("test_otp_invalid")
        assert u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20).status_code == 200
        # Trigger OTP
        requests.post(f"{API}/auth/login", json={"email": u["email"], "password": u["password"]}, timeout=20)
        # Wrong OTP
        r = requests.post(f"{API}/auth/verify-otp", json={"email": u["email"], "otp": "000000"}, timeout=20)
        # Could collide with random OTP but extremely unlikely; use known-bad alphanumeric? Pydantic accepts string
        if r.status_code == 200:
            # rare collision - try another
            r = requests.post(f"{API}/auth/verify-otp", json={"email": u["email"], "otp": "999999"}, timeout=20)
        assert r.status_code == 400, r.text
        assert "Invalid OTP" in r.json().get("detail", "") or "expired" in r.json().get("detail", "").lower()

    def test_verify_otp_no_entry_returns_400(self):
        # Use a freshly created user with no OTP issued
        u = _register("test_otp_none")
        # Ensure no OTP code in DB for this email
        mdb.otp_codes.delete_one({"email": u["email"]})
        r = requests.post(f"{API}/auth/verify-otp", json={"email": u["email"], "otp": "123456"}, timeout=20)
        assert r.status_code == 400
        assert "No OTP found" in r.json().get("detail", "")

    def test_verify_otp_success_sets_cookies_and_clears_otp(self):
        u = _register("test_otp_ok")
        assert u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20).status_code == 200
        s2 = requests.Session()
        r = s2.post(f"{API}/auth/login", json={"email": u["email"], "password": u["password"]}, timeout=20)
        assert r.json()["requires_otp"] is True

        # Fetch actual OTP from DB
        otp_doc = mdb.otp_codes.find_one({"email": u["email"]})
        assert otp_doc is not None
        otp = otp_doc["otp"]

        rv = s2.post(f"{API}/auth/verify-otp", json={"email": u["email"], "otp": otp}, timeout=20)
        assert rv.status_code == 200, rv.text
        d = rv.json()
        assert d["email"] == u["email"]
        assert d["two_fa_enabled"] is True
        assert s2.cookies.get("access_token"), "access_token cookie not set after OTP verify"
        # OTP should be deleted post-success
        assert mdb.otp_codes.find_one({"email": u["email"]}) is None, "OTP not deleted after successful verify"

        # And /me works with new cookies
        me = s2.get(f"{API}/auth/me", timeout=20)
        assert me.status_code == 200
        assert me.json()["email"] == u["email"]

    def test_resend_otp_replaces_old_code(self):
        u = _register("test_otp_resend")
        assert u["session"].post(f"{API}/auth/2fa/enable", json={"password": u["password"]}, timeout=20).status_code == 200
        s2 = requests.Session()
        s2.post(f"{API}/auth/login", json={"email": u["email"], "password": u["password"]}, timeout=20)
        first = mdb.otp_codes.find_one({"email": u["email"]})
        assert first is not None
        # Wait a moment so created_at differs
        time.sleep(1)
        r = requests.post(f"{API}/auth/resend-otp", json={"email": u["email"]}, timeout=20)
        assert r.status_code == 200, r.text
        second = mdb.otp_codes.find_one({"email": u["email"]})
        assert second is not None
        # Should still be exactly one document for this email
        count = mdb.otp_codes.count_documents({"email": u["email"]})
        assert count == 1, f"expected 1 otp doc, got {count}"
        # Old code should typically have been replaced (random chance of equality is 1 in 1e6)
        assert second["otp"] != first["otp"] or second["created_at"] != first["created_at"]

    def test_resend_otp_unknown_user_returns_404(self):
        r = requests.post(f"{API}/auth/resend-otp", json={"email": "nobody_xyz@example.com"}, timeout=20)
        assert r.status_code == 404


# ---------- Google OAuth ----------
class TestGoogleOAuth:
    def test_google_session_invalid_session_id_returns_401(self):
        r = requests.post(f"{API}/auth/google/session", json={"session_id": "invalid_session_xyz_" + uuid.uuid4().hex}, timeout=30)
        assert r.status_code == 401, f"Expected 401 got {r.status_code}: {r.text}"

    def test_google_session_missing_session_id_returns_422(self):
        r = requests.post(f"{API}/auth/google/session", json={}, timeout=10)
        assert r.status_code == 422


# ---------- TTL Index ----------
class TestTTLIndex:
    def test_otp_codes_ttl_index_exists(self):
        idx = mdb.otp_codes.index_information()
        # find an index keyed on expires_at with expireAfterSeconds
        found = False
        for name, info in idx.items():
            keys = info.get("key", [])
            if any(k[0] == "expires_at" for k in keys) and "expireAfterSeconds" in info:
                found = True
                assert info["expireAfterSeconds"] == 0
                break
        assert found, f"TTL index on expires_at not found. Indexes: {idx}"

    def test_otp_codes_email_unique_index(self):
        idx = mdb.otp_codes.index_information()
        found = False
        for name, info in idx.items():
            keys = info.get("key", [])
            if any(k[0] == "email" for k in keys) and info.get("unique"):
                found = True
                break
        assert found, f"Unique index on otp_codes.email not found. Indexes: {idx}"


# ---------- Regression: existing endpoints still work ----------
class TestExistingEndpointsRegression:
    def test_accounts_list_works_post_refactor(self):
        u = _register("test_regression_acct")
        r = u["session"].get(f"{API}/accounts", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_transactions_list_works_post_refactor(self):
        u = _register("test_regression_tx")
        r = u["session"].get(f"{API}/transactions", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_analytics_summary_works_post_refactor(self):
        u = _register("test_regression_an")
        r = u["session"].get(f"{API}/analytics/summary", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "total_spent" in d and "transaction_count" in d and "categories" in d

    def test_admin_login_still_works(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": "admin@expense.com", "password": "admin123"}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d["requires_otp"] is False
        assert d["user"]["email"] == "admin@expense.com"
        assert d["user"]["role"] == "admin"
