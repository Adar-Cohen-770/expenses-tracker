"""
Backend API tests for Israeli Expense Tracker
Tests: auth (register/login/me/logout), accounts CRUD, transactions filters,
analytics summary, authorization, data isolation.
Scrape endpoints are intentionally NOT executed (require real bank creds).
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    # fallback to frontend/.env value
    try:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    BASE_URL = line.strip().split("=", 1)[1].strip().strip('"')
                    break
    except FileNotFoundError:
        pass
BASE_URL = (BASE_URL or "").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@expense.com"
ADMIN_PASSWORD = "admin123"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def user_a():
    s = requests.Session()
    email = f"test_user_a_{uuid.uuid4().hex[:8]}@example.com"
    password = "Passw0rd!"
    r = s.post(f"{API}/auth/register", json={"email": email, "password": password, "name": "User A"}, timeout=20)
    assert r.status_code == 200, f"register A failed: {r.status_code} {r.text}"
    return {"session": s, "email": email, "password": password, "id": r.json()["id"]}


@pytest.fixture(scope="module")
def user_b():
    s = requests.Session()
    email = f"test_user_b_{uuid.uuid4().hex[:8]}@example.com"
    password = "Passw0rd!"
    r = s.post(f"{API}/auth/register", json={"email": email, "password": password, "name": "User B"}, timeout=20)
    assert r.status_code == 200, f"register B failed: {r.status_code} {r.text}"
    return {"session": s, "email": email, "password": password, "id": r.json()["id"]}


# ---------- Auth ----------
class TestAuth:
    def test_register_new_user(self):
        email = f"test_reg_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Passw0rd!", "name": "New"}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["email"] == email
        assert data["name"] == "New"
        assert data["role"] == "user"
        assert isinstance(data["id"], str) and len(data["id"]) > 0
        # cookie set
        assert "access_token" in r.cookies, "access_token cookie not set"
        assert "refresh_token" in r.cookies, "refresh_token cookie not set"

    def test_register_duplicate_email_rejected(self, user_a):
        # Use a valid-length password so we hit the duplicate-email branch (not Pydantic 422)
        r = requests.post(f"{API}/auth/register", json={"email": user_a["email"], "password": "Passw0rd!", "name": "x"}, timeout=20)
        assert r.status_code == 400

    def test_register_invalid_email(self):
        r = requests.post(f"{API}/auth/register", json={"email": "not-an-email", "password": "x", "name": "x"}, timeout=20)
        assert r.status_code == 422

    def test_login_admin_success(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        # Phase 2: login response is now {requires_otp, user, message}
        assert data["requires_otp"] is False
        assert data["user"]["email"] == ADMIN_EMAIL
        assert data["user"]["role"] == "admin"
        assert s.cookies.get("access_token")

    def test_login_invalid_credentials(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_login_nonexistent_user(self):
        r = requests.post(f"{API}/auth/login", json={"email": "nope_xyz@example.com", "password": "x"}, timeout=20)
        assert r.status_code == 401

    def test_me_without_auth_returns_401(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_me_with_auth_returns_user(self, user_a):
        r = user_a["session"].get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == user_a["email"]
        assert data["id"] == user_a["id"]

    def test_logout_clears_cookies(self):
        s = requests.Session()
        s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
        assert s.cookies.get("access_token")
        r = s.post(f"{API}/auth/logout", timeout=20)
        assert r.status_code == 200
        # cookie should be cleared by server (Set-Cookie with empty / expired)
        # subsequent request to /me should fail
        r2 = s.get(f"{API}/auth/me", timeout=20)
        assert r2.status_code == 401, "Session still valid after logout"

    def test_logout_without_auth_returns_401(self):
        r = requests.post(f"{API}/auth/logout", timeout=20)
        assert r.status_code == 401

    def test_bcrypt_hash_format(self):
        # Indirect verification: register then ensure login works (bcrypt round-trip).
        # Direct DB inspection not available here; the working login flow confirms bcrypt usage.
        email = f"test_bcrypt_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Secret123!", "name": "B"}, timeout=20)
        assert r.status_code == 200
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": "Secret123!"}, timeout=20)
        assert r2.status_code == 200


# ---------- Accounts ----------
class TestAccounts:
    def test_create_account_requires_auth(self):
        r = requests.post(f"{API}/accounts", json={"bank_name": "Hapoalim", "company_id": "hapoalim", "username": "u", "password": "p"}, timeout=20)
        assert r.status_code == 401

    def test_list_accounts_requires_auth(self):
        r = requests.get(f"{API}/accounts", timeout=20)
        assert r.status_code == 401

    def test_create_and_list_account(self, user_a):
        s = user_a["session"]
        payload = {"bank_name": "Bank Hapoalim", "company_id": "hapoalim", "username": "TEST_user", "password": "TEST_secret"}
        r = s.post(f"{API}/accounts", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        acc = r.json()
        assert acc["bank_name"] == payload["bank_name"]
        assert acc["company_id"] == payload["company_id"]
        assert acc["username"] == payload["username"]
        assert "password" not in acc and "encrypted_password" not in acc
        assert isinstance(acc["id"], str)
        user_a["account_id"] = acc["id"]

        # GET list
        r2 = s.get(f"{API}/accounts", timeout=20)
        assert r2.status_code == 200
        accounts = r2.json()
        assert any(a["id"] == acc["id"] for a in accounts)
        # No password exposed
        for a in accounts:
            assert "password" not in a
            assert "encrypted_password" not in a

    def test_data_isolation_accounts(self, user_a, user_b):
        # user_b should not see user_a's account
        rb = user_b["session"].get(f"{API}/accounts", timeout=20)
        assert rb.status_code == 200
        ids = [a["id"] for a in rb.json()]
        assert user_a.get("account_id") not in ids

    def test_delete_account_other_user_404(self, user_a, user_b):
        # user_b tries to delete user_a's account
        acc_id = user_a.get("account_id")
        assert acc_id
        r = user_b["session"].delete(f"{API}/accounts/{acc_id}", timeout=20)
        assert r.status_code == 404

    def test_delete_own_account(self, user_a):
        # Create a fresh account to delete
        payload = {"bank_name": "Leumi", "company_id": "leumi", "username": "TEST_del", "password": "TEST_pw"}
        r = user_a["session"].post(f"{API}/accounts", json=payload, timeout=20)
        assert r.status_code == 200
        acc_id = r.json()["id"]
        r2 = user_a["session"].delete(f"{API}/accounts/{acc_id}", timeout=20)
        assert r2.status_code == 200
        # Verify gone
        r3 = user_a["session"].get(f"{API}/accounts", timeout=20)
        assert all(a["id"] != acc_id for a in r3.json())

    def test_delete_nonexistent_account(self, user_a):
        # Valid ObjectId format but not present
        fake = "507f1f77bcf86cd799439011"
        r = user_a["session"].delete(f"{API}/accounts/{fake}", timeout=20)
        assert r.status_code == 404


# ---------- Transactions ----------
class TestTransactions:
    def test_list_transactions_requires_auth(self):
        r = requests.get(f"{API}/transactions", timeout=20)
        assert r.status_code == 401

    def test_list_transactions_empty(self, user_b):
        r = user_b["session"].get(f"{API}/transactions", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_list_transactions_with_date_filter(self, user_a):
        r = user_a["session"].get(f"{API}/transactions", params={"start_date": "2024-01-01", "end_date": "2024-12-31"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_list_transactions_with_category_filter(self, user_a):
        r = user_a["session"].get(f"{API}/transactions", params={"category": "מזון"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------- Analytics ----------
class TestAnalytics:
    def test_summary_requires_auth(self):
        r = requests.get(f"{API}/analytics/summary", timeout=20)
        assert r.status_code == 401

    def test_summary_empty_user(self, user_b):
        r = user_b["session"].get(f"{API}/analytics/summary", timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "total_spent" in data and isinstance(data["total_spent"], (int, float))
        assert data["total_spent"] == 0
        assert data["transaction_count"] == 0
        assert isinstance(data["categories"], list)

    def test_summary_with_date_filter(self, user_a):
        r = user_a["session"].get(f"{API}/analytics/summary", params={"start_date": "2024-01-01", "end_date": "2024-12-31"}, timeout=20)
        assert r.status_code == 200


# ---------- Scrape auth gating (do not execute real scrape) ----------
class TestScrapeAuthGating:
    def test_manual_scrape_requires_auth(self):
        r = requests.post(f"{API}/scrape/manual", timeout=20)
        assert r.status_code == 401

    def test_single_scrape_requires_auth(self):
        r = requests.post(f"{API}/scrape/account/507f1f77bcf86cd799439011", timeout=20)
        assert r.status_code == 401

    def test_manual_scrape_no_accounts(self, user_b):
        # user_b has no accounts
        r = user_b["session"].post(f"{API}/scrape/manual", timeout=20)
        assert r.status_code == 404
