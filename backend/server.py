from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from pathlib import Path
import os

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import logging
from pydantic import BaseModel, Field, ConfigDict, EmailStr, validator
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
from bson import ObjectId
import subprocess
import json
from cryptography.fernet import Fernet
import base64
from emergentintegrations.llm.chat import LlmChat, UserMessage
import asyncio
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
import resend
import secrets
import random
import httpx

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Encryption setup
ENCRYPTION_KEY = os.environ['ENCRYPTION_KEY'].encode()
cipher = Fernet(ENCRYPTION_KEY)

# JWT config
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"

# Resend config
resend.api_key = os.environ['RESEND_API_KEY']
SENDER_EMAIL = os.environ.get('SENDER_EMAIL', 'onboarding@resend.dev')

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Helper functions
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
    return hashed.decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))

def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(hours=1), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def encrypt_data(data: str) -> str:
    return cipher.encrypt(data.encode()).decode()

def decrypt_data(encrypted: str) -> str:
    return cipher.decrypt(encrypted.encode()).decode()

async def get_current_user(request: Request):
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["_id"] = str(user["_id"])
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Models
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str
    
    @validator('password')
    def password_min_length(cls, v):
        if len(v) < 6:
            raise ValueError('Password must be at least 6 characters')
        return v

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    role: str = "user"
    two_fa_enabled: bool = False
    auth_provider: str = "local"
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None

class OTPVerify(BaseModel):
    email: EmailStr
    otp: str

class LoginResponse(BaseModel):
    requires_otp: bool = False
    user: Optional[UserResponse] = None
    message: str = ""
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None

class GoogleSessionRequest(BaseModel):
    session_id: str

class Toggle2FARequest(BaseModel):
    password: str

class BankAccountCreate(BaseModel):
    bank_name: str
    company_id: str
    username: str
    password: str

class BankAccountResponse(BaseModel):
    id: str
    bank_name: str
    company_id: str
    username: str
    created_at: str
    is_demo: bool = False

class TransactionResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    date: str
    description: str
    amount: float
    category: str
    currency: str
    account_id: str

class CategorySummary(BaseModel):
    category: str
    total: float
    count: int

class AnalyticsSummary(BaseModel):
    total_spent: float
    transaction_count: int
    categories: List[CategorySummary]

class BudgetCreate(BaseModel):
    category: str
    monthly_limit: float

class BudgetResponse(BaseModel):
    id: str
    category: str
    monthly_limit: float
    current_spent: float = 0
    percentage: float = 0

# Helper to set auth cookies
def set_auth_cookies(response: Response, user_id: str, email: str):
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=True, samesite="none", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=True, samesite="none", max_age=604800, path="/")
    return access_token, refresh_token

# Email OTP helpers
def generate_otp() -> str:
    return f"{random.randint(0, 999999):06d}"

async def send_otp_email(email: str, otp: str, name: str = ""):
    html_content = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #5a7a6e;">קוד אימות</h2>
        <p>שלום {name},</p>
        <p>קוד האימות שלך לכניסה למערכת מעקב ההוצאות הוא:</p>
        <div style="background: #f5f5f0; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #5a7a6e; border-radius: 8px; margin: 20px 0;">
            {otp}
        </div>
        <p style="color: #888;">הקוד תקף ל-10 דקות. אם לא ביקשת קוד זה, התעלם מהודעה זו.</p>
    </div>
    """
    params = {
        "from": SENDER_EMAIL,
        "to": [email],
        "subject": "קוד אימות למעקב הוצאות",
        "html": html_content,
    }
    try:
        await asyncio.to_thread(resend.Emails.send, params)
        return True
    except Exception as e:
        logging.error(f"Failed to send OTP email: {e}")
        return False

# Auth endpoints
@api_router.post("/auth/register", response_model=UserResponse)
async def register(user: UserRegister, response: Response):
    email = user.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed = hash_password(user.password)
    user_doc = {
        "email": email,
        "password_hash": hashed,
        "name": user.name,
        "role": "user",
        "two_fa_enabled": False,
        "auth_provider": "local",
        "created_at": datetime.now(timezone.utc)
    }
    result = await db.users.insert_one(user_doc)
    user_id = str(result.inserted_id)
    
    set_auth_cookies(response, user_id, email)
    
    access_token = create_access_token(user_id, email)
    refresh_token_val = create_refresh_token(user_id)
    return UserResponse(
        id=user_id, email=email, name=user.name, role="user",
        two_fa_enabled=False, auth_provider="local",
        access_token=access_token, refresh_token=refresh_token_val
    )

@api_router.post("/auth/login", response_model=LoginResponse)
async def login(credentials: UserLogin, response: Response):
    email = credentials.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    user_id = str(user["_id"])
    
    # Check if 2FA enabled
    if user.get("two_fa_enabled"):
        otp = generate_otp()
        otp_expires = datetime.now(timezone.utc) + timedelta(minutes=10)
        
        await db.otp_codes.update_one(
            {"email": email},
            {"$set": {
                "email": email,
                "otp": otp,
                "expires_at": otp_expires,
                "created_at": datetime.now(timezone.utc)
            }},
            upsert=True
        )
        
        await send_otp_email(email, otp, user["name"])
        
        return LoginResponse(
            requires_otp=True,
            message="OTP sent to your email"
        )
    
    set_auth_cookies(response, user_id, email)
    
    access_token = create_access_token(user_id, email)
    refresh_token_val = create_refresh_token(user_id)
    return LoginResponse(
        requires_otp=False,
        user=UserResponse(
            id=user_id,
            email=email,
            name=user["name"],
            role=user.get("role", "user"),
            two_fa_enabled=user.get("two_fa_enabled", False),
            auth_provider=user.get("auth_provider", "local")
        ),
        access_token=access_token,
        refresh_token=refresh_token_val
    )

@api_router.post("/auth/verify-otp", response_model=UserResponse)
async def verify_otp(data: OTPVerify, response: Response):
    email = data.email.lower()
    otp_doc = await db.otp_codes.find_one({"email": email})
    
    if not otp_doc:
        raise HTTPException(status_code=400, detail="No OTP found. Please login again.")
    
    expires_at = otp_doc["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    
    if expires_at < datetime.now(timezone.utc):
        await db.otp_codes.delete_one({"email": email})
        raise HTTPException(status_code=400, detail="OTP expired")
    
    if otp_doc["otp"] != data.otp:
        raise HTTPException(status_code=400, detail="Invalid OTP")
    
    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    await db.otp_codes.delete_one({"email": email})
    
    user_id = str(user["_id"])
    set_auth_cookies(response, user_id, email)
    
    access_token = create_access_token(user_id, email)
    refresh_token_val = create_refresh_token(user_id)
    return UserResponse(
        id=user_id,
        email=email,
        name=user["name"],
        role=user.get("role", "user"),
        two_fa_enabled=user.get("two_fa_enabled", False),
        auth_provider=user.get("auth_provider", "local"),
        access_token=access_token,
        refresh_token=refresh_token_val
    )

@api_router.post("/auth/resend-otp")
async def resend_otp(data: dict):
    email = data.get("email", "").lower()
    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    otp = generate_otp()
    otp_expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    
    await db.otp_codes.update_one(
        {"email": email},
        {"$set": {
            "email": email,
            "otp": otp,
            "expires_at": otp_expires,
            "created_at": datetime.now(timezone.utc)
        }},
        upsert=True
    )
    
    await send_otp_email(email, otp, user["name"])
    return {"message": "OTP resent"}

@api_router.post("/auth/google/session", response_model=UserResponse)
async def google_session(data: GoogleSessionRequest, response: Response):
    """Exchange Emergent OAuth session_id for our JWT auth cookies"""
    try:
        async with httpx.AsyncClient() as client:
            res = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": data.session_id},
                timeout=10
            )
            if res.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            session_data = res.json()
    except httpx.RequestError as e:
        logging.error(f"Auth provider connection error: {e}")
        raise HTTPException(status_code=502, detail="Authentication provider unavailable")
    
    email = session_data["email"].lower()
    name = session_data.get("name", email.split("@")[0])
    
    user = await db.users.find_one({"email": email})
    if user:
        user_id = str(user["_id"])
        # Update name if missing
        if not user.get("name"):
            await db.users.update_one({"_id": user["_id"]}, {"$set": {"name": name}})
    else:
        # Create new user with Google auth
        user_doc = {
            "email": email,
            "name": name,
            "role": "user",
            "auth_provider": "google",
            "picture": session_data.get("picture"),
            "two_fa_enabled": False,
            "created_at": datetime.now(timezone.utc)
        }
        result = await db.users.insert_one(user_doc)
        user_id = str(result.inserted_id)
        user = user_doc
    
    set_auth_cookies(response, user_id, email)
    
    access_token = create_access_token(user_id, email)
    refresh_token_val = create_refresh_token(user_id)
    return UserResponse(
        id=user_id,
        email=email,
        name=name,
        role=user.get("role", "user"),
        two_fa_enabled=user.get("two_fa_enabled", False),
        auth_provider=user.get("auth_provider", "google"),
        access_token=access_token,
        refresh_token=refresh_token_val
    )

@api_router.post("/auth/2fa/enable")
async def enable_2fa(data: Toggle2FARequest, current_user: dict = Depends(get_current_user)):
    user = await db.users.find_one({"_id": ObjectId(current_user["_id"])})
    if user.get("auth_provider") == "google":
        # Google users don't have a password
        pass
    elif not user.get("password_hash") or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid password")
    
    await db.users.update_one(
        {"_id": ObjectId(current_user["_id"])},
        {"$set": {"two_fa_enabled": True}}
    )
    return {"message": "2FA enabled", "two_fa_enabled": True}

@api_router.post("/auth/2fa/disable")
async def disable_2fa(data: Toggle2FARequest, current_user: dict = Depends(get_current_user)):
    user = await db.users.find_one({"_id": ObjectId(current_user["_id"])})
    if user.get("auth_provider") == "google":
        pass
    elif not user.get("password_hash") or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid password")
    
    await db.users.update_one(
        {"_id": ObjectId(current_user["_id"])},
        {"$set": {"two_fa_enabled": False}}
    )
    return {"message": "2FA disabled", "two_fa_enabled": False}

@api_router.post("/auth/logout")
async def logout(response: Response, current_user: dict = Depends(get_current_user)):
    response.delete_cookie(key="access_token", path="/")
    response.delete_cookie(key="refresh_token", path="/")
    return {"message": "Logged out successfully"}

@api_router.post("/auth/refresh")
async def refresh_token(request: Request, response: Response):
    """Refresh access_token using refresh_token (from cookie or body)"""
    rt = request.cookies.get("refresh_token")
    if not rt:
        # Try Authorization header (Bearer)
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            rt = auth[7:]
    if not rt:
        raise HTTPException(status_code=401, detail="No refresh token")
    try:
        payload = jwt.decode(rt, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        
        user_id = str(user["_id"])
        set_auth_cookies(response, user_id, user["email"])
        access_token = create_access_token(user_id, user["email"])
        refresh_token_val = create_refresh_token(user_id)
        return {"message": "Token refreshed", "access_token": access_token, "refresh_token": refresh_token_val}
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Refresh token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["_id"],
        email=current_user["email"],
        name=current_user["name"],
        role=current_user.get("role", "user"),
        two_fa_enabled=current_user.get("two_fa_enabled", False),
        auth_provider=current_user.get("auth_provider", "local")
    )

# Bank Accounts endpoints
@api_router.post("/accounts", response_model=BankAccountResponse)
async def create_account(account: BankAccountCreate, current_user: dict = Depends(get_current_user)):
    encrypted_password = encrypt_data(account.password)
    account_doc = {
        "user_id": current_user["_id"],
        "bank_name": account.bank_name,
        "company_id": account.company_id,
        "username": account.username,
        "encrypted_password": encrypted_password,
        "created_at": datetime.now(timezone.utc)
    }
    result = await db.bank_accounts.insert_one(account_doc)
    return BankAccountResponse(
        id=str(result.inserted_id),
        bank_name=account.bank_name,
        company_id=account.company_id,
        username=account.username,
        created_at=account_doc["created_at"].isoformat()
    )

@api_router.get("/accounts", response_model=List[BankAccountResponse])
async def get_accounts(current_user: dict = Depends(get_current_user)):
    accounts = await db.bank_accounts.find({"user_id": current_user["_id"]}, {"_id": 1, "bank_name": 1, "company_id": 1, "username": 1, "created_at": 1, "is_demo": 1}).to_list(1000)
    return [BankAccountResponse(
        id=str(acc["_id"]),
        bank_name=acc["bank_name"],
        company_id=acc["company_id"],
        username=acc["username"],
        created_at=acc["created_at"].isoformat(),
        is_demo=acc.get("is_demo", False)
    ) for acc in accounts]

@api_router.post("/accounts/{account_id}/verify")
async def verify_account_connection(account_id: str, current_user: dict = Depends(get_current_user)):
    """Quick check if scraper can login to the bank with stored credentials"""
    try:
        obj_id = ObjectId(account_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid account id")
    
    account = await db.bank_accounts.find_one({"_id": obj_id, "user_id": current_user["_id"]})
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    
    if account.get("is_demo"):
        return {"success": True, "message": "חשבון דמו - תמיד תקין"}
    
    password = decrypt_data(account["encrypted_password"])
    # Use scrape_account_data as a verification - if it returns success, connection works
    result = await scrape_account_data(
        account_id,
        account["company_id"],
        account["username"],
        password,
        current_user["_id"]
    )
    
    if result.get("success"):
        return {"success": True, "message": f"חיבור תקין - נסרקו {result.get('transaction_count', 0)} עסקאות"}
    else:
        return {"success": False, "message": result.get("error", "שגיאה לא ידועה")}

@api_router.delete("/accounts/{account_id}")
async def delete_account(account_id: str, current_user: dict = Depends(get_current_user)):
    try:
        obj_id = ObjectId(account_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid account id")
    result = await db.bank_accounts.delete_one({"_id": obj_id, "user_id": current_user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Account not found")
    await db.transactions.delete_many({"account_id": account_id})
    return {"message": "Account deleted"}

# Demo account creation
DEMO_TRANSACTIONS = [
    # מזון
    {"desc": "סופר-פארם קניון", "amount": -120, "category": "מזון"},
    {"desc": "שופרסל דיל", "amount": -485, "category": "מזון"},
    {"desc": "רמי לוי שיווק", "amount": -342, "category": "מזון"},
    {"desc": "מאפיית לחמים", "amount": -45, "category": "מזון"},
    {"desc": "טיב טעם", "amount": -278, "category": "מזון"},
    {"desc": "אוסם ישראל", "amount": -156, "category": "מזון"},
    {"desc": "בית קפה ארומה", "amount": -42, "category": "מזון"},
    {"desc": "מסעדת אגאדיר", "amount": -185, "category": "מזון"},
    {"desc": "פיצה האט", "amount": -89, "category": "מזון"},
    # תחבורה
    {"desc": "סונול תחנת דלק", "amount": -350, "category": "תחבורה"},
    {"desc": "פז דלק", "amount": -280, "category": "תחבורה"},
    {"desc": "רב קו - תחבורה ציבורית", "amount": -213, "category": "תחבורה"},
    {"desc": "Gett מונית", "amount": -68, "category": "תחבורה"},
    {"desc": "כביש 6 - חוצה ישראל", "amount": -32, "category": "תחבורה"},
    {"desc": "חניון עזריאלי", "amount": -45, "category": "תחבורה"},
    # בידור
    {"desc": "Netflix מנוי חודשי", "amount": -55, "category": "בידור"},
    {"desc": "Spotify Premium", "amount": -19.90, "category": "בידור"},
    {"desc": "סינמה סיטי - כרטיסים", "amount": -78, "category": "בידור"},
    {"desc": "Disney Plus", "amount": -27.90, "category": "בידור"},
    {"desc": "קונצרט בהיכל התרבות", "amount": -240, "category": "בידור"},
    # קניות
    {"desc": "זארה Zara", "amount": -329, "category": "קניות"},
    {"desc": "H&M", "amount": -189, "category": "קניות"},
    {"desc": "Castro", "amount": -245, "category": "קניות"},
    {"desc": "Amazon רכישה אונליין", "amount": -156.50, "category": "קניות"},
    {"desc": "KSP אלקטרוניקה", "amount": -890, "category": "קניות"},
    {"desc": "AliExpress", "amount": -67.30, "category": "קניות"},
    # בריאות
    {"desc": "סופר-פארם תרופות", "amount": -78, "category": "בריאות"},
    {"desc": "קופת חולים - השתתפות", "amount": -25, "category": "בריאות"},
    {"desc": "ביקור רופא פרטי", "amount": -350, "category": "בריאות"},
    {"desc": "בדיקות מעבדה", "amount": -120, "category": "בריאות"},
    # חשבונות
    {"desc": "חברת חשמל", "amount": -425, "category": "חשבונות"},
    {"desc": "פלאפון", "amount": -89, "category": "חשבונות"},
    {"desc": "פרטנר אינטרנט", "amount": -120, "category": "חשבונות"},
    {"desc": "מי אביבים - מים", "amount": -185, "category": "חשבונות"},
    {"desc": "ארנונה - עירייה", "amount": -380, "category": "חשבונות"},
    {"desc": "ביטוח רכב - מנורה", "amount": -290, "category": "חשבונות"},
    # שונות
    {"desc": "משיכה ממכשיר אוטומטי", "amount": -500, "category": "שונות"},
    {"desc": "משכורת חודשית", "amount": 12500, "category": "שונות"},
    {"desc": "החזר מס", "amount": 850, "category": "שונות"},
]

async def create_demo_transactions(account_id: str, user_id: str, count: int = 60):
    """Create realistic-looking demo transactions"""
    transactions = []
    now = datetime.now(timezone.utc)
    
    for i in range(count):
        template = random.choice(DEMO_TRANSACTIONS)
        # Random date in last 90 days
        days_ago = random.randint(0, 90)
        txn_date = now - timedelta(days=days_ago)
        # Add some noise to amount (±15%)
        noise = random.uniform(0.85, 1.15)
        amount = round(template["amount"] * noise, 2)
        
        txn = {
            "user_id": user_id,
            "account_id": account_id,
            "date": txn_date.strftime("%Y-%m-%d"),
            "processed_date": txn_date.strftime("%Y-%m-%d"),
            "amount": amount,
            "original_amount": amount,
            "currency": "ILS",
            "description": template["desc"],
            "memo": "",
            "category": template["category"],
            "scraped_at": now
        }
        transactions.append(txn)
    
    if transactions:
        await db.transactions.insert_many(transactions)
    return len(transactions)

@api_router.post("/accounts/demo", response_model=BankAccountResponse)
async def create_demo_account(current_user: dict = Depends(get_current_user)):
    """Create a demo bank account with realistic mock transactions"""
    account_doc = {
        "user_id": current_user["_id"],
        "bank_name": "חשבון דמו",
        "company_id": "demo",
        "username": "demo_user",
        "encrypted_password": encrypt_data("demo_password"),
        "is_demo": True,
        "created_at": datetime.now(timezone.utc)
    }
    result = await db.bank_accounts.insert_one(account_doc)
    account_id = str(result.inserted_id)
    
    # Create demo transactions
    await create_demo_transactions(account_id, current_user["_id"], count=60)
    
    return BankAccountResponse(
        id=account_id,
        bank_name="חשבון דמו",
        company_id="demo",
        username="demo_user",
        created_at=account_doc["created_at"].isoformat(),
        is_demo=True
    )

# Scraping endpoints
async def categorize_transaction(description: str) -> str:
    try:
        chat = LlmChat(
            api_key=os.environ['EMERGENT_LLM_KEY'],
            session_id=f"categorize-{uuid.uuid4()}",
            system_message="You are a financial assistant. Categorize transaction descriptions into one of these categories ONLY: מזון, תחבורה, בידור, קניות, בריאות, חשבונות, שונות. Return only the category name, nothing else."
        ).with_model("gemini", "gemini-3-flash-preview")
        
        user_message = UserMessage(text=f"Categorize this transaction: {description}")
        response = await chat.send_message(user_message)
        category = response.strip()
        
        valid_categories = ["מזון", "תחבורה", "בידור", "קניות", "בריאות", "חשבונות", "שונות"]
        if category not in valid_categories:
            category = "שונות"
        
        return category
    except Exception as e:
        logging.error(f"Categorization error: {e}")
        return "שונות"

async def scrape_account_data(account_id: str, company_id: str, username: str, password: str, user_id: str):
    try:
        # Pass credentials via stdin (more secure than argv)
        input_data = json.dumps({
            "companyId": company_id,
            "username": username,
            "password": password
        })
        
        result = await asyncio.to_thread(
            subprocess.run,
            ["node", "/app/israeli-scraper/scraper.js"],
            input=input_data,
            capture_output=True,
            text=True,
            timeout=180
        )
        
        if result.returncode != 0 and not result.stdout:
            logging.error(f"Scraper exit {result.returncode}: stderr={result.stderr[:500]}")
            return {"success": False, "error": f"Scraper failed: {result.stderr[:300]}"}
        
        try:
            # The scraper may emit debug logs - get only the last JSON line
            stdout_lines = [l.strip() for l in result.stdout.strip().split('\n') if l.strip()]
            json_line = None
            for line in reversed(stdout_lines):
                if line.startswith('{') and line.endswith('}'):
                    json_line = line
                    break
            if not json_line:
                logging.error(f"No JSON in scraper stdout: {result.stdout[:500]}")
                return {"success": False, "error": "Scraper produced no valid output"}
            data = json.loads(json_line)
        except json.JSONDecodeError as je:
            logging.error(f"Scraper invalid JSON: stdout={result.stdout[:500]} stderr={result.stderr[:500]}")
            return {"success": False, "error": f"Invalid scraper response: {je}"}
        
        if not data.get("success"):
            return {"success": False, "error": data.get("errorMessage", "Scraping failed")}
        
        transaction_count = 0
        for account in data.get("accounts", []):
            for txn in account.get("txns", []):
                category = await categorize_transaction(txn.get("description", ""))
                
                txn_doc = {
                    "user_id": user_id,
                    "account_id": account_id,
                    "date": txn.get("date"),
                    "processed_date": txn.get("processedDate"),
                    "amount": float(txn.get("chargedAmount", 0)),
                    "original_amount": float(txn.get("originalAmount", 0)),
                    "currency": txn.get("originalCurrency", "ILS"),
                    "description": txn.get("description", ""),
                    "memo": txn.get("memo", ""),
                    "category": category,
                    "scraped_at": datetime.now(timezone.utc)
                }
                
                await db.transactions.update_one(
                    {
                        "account_id": account_id,
                        "date": txn.get("date"),
                        "amount": txn_doc["amount"],
                        "description": txn_doc["description"]
                    },
                    {"$set": txn_doc},
                    upsert=True
                )
                transaction_count += 1
        
        return {"success": True, "transaction_count": transaction_count}
    except subprocess.TimeoutExpired:
        return {"success": False, "error": "Scraping timeout"}
    except Exception as e:
        logging.error(f"Scraping error: {e}")
        return {"success": False, "error": str(e)}

@api_router.post("/scrape/manual")
async def manual_scrape(current_user: dict = Depends(get_current_user)):
    accounts = await db.bank_accounts.find({"user_id": current_user["_id"]}).to_list(1000)
    if not accounts:
        raise HTTPException(status_code=404, detail="No accounts found")
    
    results = []
    for account in accounts:
        account_id = str(account["_id"])
        if account.get("is_demo"):
            # Demo account - no need to scrape, data is already there
            results.append({
                "account_id": account_id,
                "bank_name": account["bank_name"],
                "success": True,
                "transaction_count": 0,
                "is_demo": True,
                "message": "חשבון דמו - אין צורך בסריקה"
            })
            continue
        
        password = decrypt_data(account["encrypted_password"])
        result = await scrape_account_data(
            account_id,
            account["company_id"],
            account["username"],
            password,
            current_user["_id"]
        )
        results.append({
            "account_id": account_id,
            "bank_name": account["bank_name"],
            **result
        })
    
    return {"results": results}

@api_router.post("/scrape/account/{account_id}")
async def scrape_single_account(account_id: str, current_user: dict = Depends(get_current_user)):
    try:
        obj_id = ObjectId(account_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid account id")
    account = await db.bank_accounts.find_one({"_id": obj_id, "user_id": current_user["_id"]})
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    
    password = decrypt_data(account["encrypted_password"])
    result = await scrape_account_data(
        account_id,
        account["company_id"],
        account["username"],
        password,
        current_user["_id"]
    )
    
    return result

# Transactions endpoints
@api_router.get("/transactions", response_model=List[TransactionResponse])
async def get_transactions(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
    min_amount: Optional[float] = None,
    max_amount: Optional[float] = None,
    current_user: dict = Depends(get_current_user)
):
    query = {"user_id": current_user["_id"]}
    
    if start_date or end_date:
        date_query = {}
        if start_date:
            date_query["$gte"] = start_date
        if end_date:
            date_query["$lte"] = end_date
        query["date"] = date_query
    
    if category:
        query["category"] = category
    
    if search:
        query["description"] = {"$regex": search, "$options": "i"}
    
    # Amount filter (compare against absolute value of negative amounts = spending)
    if min_amount is not None or max_amount is not None:
        amount_conditions = []
        if min_amount is not None:
            amount_conditions.append({"$or": [
                {"amount": {"$lte": -min_amount}},  # negative <= -min (e.g. -200 <= -100)
                {"$and": [{"amount": {"$gte": min_amount}}, {"amount": {"$gt": 0}}]}
            ]})
        if max_amount is not None:
            amount_conditions.append({"$or": [
                {"amount": {"$gte": -max_amount}},  # negative >= -max
                {"$and": [{"amount": {"$lte": max_amount}}, {"amount": {"$gt": 0}}]}
            ]})
        if amount_conditions:
            query["$and"] = amount_conditions
    
    transactions = await db.transactions.find(query, {"_id": 1, "date": 1, "description": 1, "amount": 1, "category": 1, "currency": 1, "account_id": 1}).sort("date", -1).to_list(1000)
    
    return [TransactionResponse(
        id=str(txn["_id"]),
        date=txn["date"],
        description=txn["description"],
        amount=txn["amount"],
        category=txn["category"],
        currency=txn["currency"],
        account_id=txn["account_id"]
    ) for txn in transactions]

# Analytics endpoints
@api_router.get("/analytics/summary", response_model=AnalyticsSummary)
async def get_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    query = {"user_id": current_user["_id"]}
    
    if start_date or end_date:
        date_query = {}
        if start_date:
            date_query["$gte"] = start_date
        if end_date:
            date_query["$lte"] = end_date
        query["date"] = date_query
    
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": "$category",
                "total": {"$sum": "$amount"},
                "count": {"$sum": 1}
            }
        }
    ]
    
    results = await db.transactions.aggregate(pipeline).to_list(1000)
    
    total_spent = sum([abs(r["total"]) for r in results if r["total"] < 0])
    transaction_count = sum([r["count"] for r in results])
    
    categories = [CategorySummary(
        category=r["_id"],
        total=abs(r["total"]) if r["total"] < 0 else 0,
        count=r["count"]
    ) for r in results if r["total"] < 0]
    
    return AnalyticsSummary(
        total_spent=total_spent,
        transaction_count=transaction_count,
        categories=categories
    )

# Budget endpoints
@api_router.get("/budgets", response_model=List[BudgetResponse])
async def get_budgets(current_user: dict = Depends(get_current_user)):
    budgets = await db.budgets.find({"user_id": current_user["_id"]}).to_list(1000)
    
    # Get spending in last 30 days per category
    cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d")
    
    pipeline = [
        {"$match": {
            "user_id": current_user["_id"],
            "amount": {"$lt": 0},
            "date": {"$gte": cutoff}
        }},
        {"$group": {"_id": "$category", "total": {"$sum": "$amount"}}}
    ]
    spending = {r["_id"]: abs(r["total"]) for r in await db.transactions.aggregate(pipeline).to_list(100)}
    
    result = []
    for budget in budgets:
        category = budget["category"]
        spent = spending.get(category, 0)
        limit = budget["monthly_limit"]
        pct = (spent / limit * 100) if limit > 0 else 0
        result.append(BudgetResponse(
            id=str(budget["_id"]),
            category=category,
            monthly_limit=limit,
            current_spent=round(spent, 2),
            percentage=round(pct, 1)
        ))
    return result

@api_router.post("/budgets", response_model=BudgetResponse)
async def create_or_update_budget(budget: BudgetCreate, current_user: dict = Depends(get_current_user)):
    existing = await db.budgets.find_one({
        "user_id": current_user["_id"],
        "category": budget.category
    })
    
    if existing:
        await db.budgets.update_one(
            {"_id": existing["_id"]},
            {"$set": {"monthly_limit": budget.monthly_limit}}
        )
        budget_id = str(existing["_id"])
    else:
        result = await db.budgets.insert_one({
            "user_id": current_user["_id"],
            "category": budget.category,
            "monthly_limit": budget.monthly_limit,
            "created_at": datetime.now(timezone.utc)
        })
        budget_id = str(result.inserted_id)
    
    # Get spending in last 30 days
    cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d")
    pipeline = [
        {"$match": {
            "user_id": current_user["_id"],
            "category": budget.category,
            "amount": {"$lt": 0},
            "date": {"$gte": cutoff}
        }},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}}
    ]
    result = await db.transactions.aggregate(pipeline).to_list(1)
    spent = abs(result[0]["total"]) if result else 0
    pct = (spent / budget.monthly_limit * 100) if budget.monthly_limit > 0 else 0
    
    return BudgetResponse(
        id=budget_id,
        category=budget.category,
        monthly_limit=budget.monthly_limit,
        current_spent=round(spent, 2),
        percentage=round(pct, 1)
    )

@api_router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, current_user: dict = Depends(get_current_user)):
    try:
        obj_id = ObjectId(budget_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid budget id")
    result = await db.budgets.delete_one({"_id": obj_id, "user_id": current_user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Budget not found")
    return {"message": "Budget deleted"}

@api_router.get("/analytics/monthly")
async def get_monthly_summary(current_user: dict = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": current_user["_id"], "amount": {"$lt": 0}}},
        {
            "$group": {
                "_id": {"$substr": ["$date", 0, 7]},  # YYYY-MM
                "total": {"$sum": "$amount"},
                "count": {"$sum": 1}
            }
        },
        {"$sort": {"_id": 1}}
    ]
    
    results = await db.transactions.aggregate(pipeline).to_list(1000)
    
    # Get last 12 months
    now = datetime.now(timezone.utc)
    months = []
    for i in range(11, -1, -1):
        month_date = now - timedelta(days=i * 30)
        month_key = month_date.strftime("%Y-%m")
        match = next((r for r in results if r["_id"] == month_key), None)
        months.append({
            "month": month_key,
            "total": abs(match["total"]) if match else 0,
            "count": match["count"] if match else 0
        })
    
    return {"months": months}

@api_router.get("/analytics/comparison")
async def get_month_comparison(current_user: dict = Depends(get_current_user)):
    """Compare current month with previous month"""
    now = datetime.now(timezone.utc)
    
    # Current month range
    curr_start = now.replace(day=1).strftime("%Y-%m-%d")
    # Previous month range
    if now.month == 1:
        prev_month_date = now.replace(year=now.year - 1, month=12, day=1)
    else:
        prev_month_date = now.replace(month=now.month - 1, day=1)
    prev_start = prev_month_date.strftime("%Y-%m-%d")
    prev_end = (now.replace(day=1) - timedelta(days=1)).strftime("%Y-%m-%d")
    
    async def category_breakdown(start, end=None):
        match = {"user_id": current_user["_id"], "amount": {"$lt": 0}, "date": {"$gte": start}}
        if end:
            match["date"]["$lte"] = end
        pipeline = [
            {"$match": match},
            {"$group": {"_id": "$category", "total": {"$sum": "$amount"}}}
        ]
        results = await db.transactions.aggregate(pipeline).to_list(100)
        return {r["_id"]: abs(r["total"]) for r in results}
    
    current = await category_breakdown(curr_start)
    previous = await category_breakdown(prev_start, prev_end)
    
    current_total = sum(current.values())
    previous_total = sum(previous.values())
    
    change = current_total - previous_total
    change_percent = ((change / previous_total) * 100) if previous_total > 0 else (100 if current_total > 0 else 0)
    
    # Per-category change
    all_categories = set(current.keys()) | set(previous.keys())
    categories_change = []
    for cat in all_categories:
        curr_val = current.get(cat, 0)
        prev_val = previous.get(cat, 0)
        diff = curr_val - prev_val
        categories_change.append({
            "category": cat,
            "current": round(curr_val, 2),
            "previous": round(prev_val, 2),
            "change": round(diff, 2),
            "change_percent": round(((diff / prev_val) * 100) if prev_val > 0 else (100 if curr_val > 0 else 0), 1)
        })
    categories_change.sort(key=lambda x: abs(x["change"]), reverse=True)
    
    top_category = max(current.items(), key=lambda x: x[1])[0] if current else None
    
    return {
        "current_month_total": round(current_total, 2),
        "previous_month_total": round(previous_total, 2),
        "change": round(change, 2),
        "change_percent": round(change_percent, 1),
        "top_category": top_category,
        "categories": categories_change[:5]  # Top 5 by change magnitude
    }

# Startup events
@app.on_event("startup")
async def startup_event():
    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.bank_accounts.create_index("user_id")
    await db.transactions.create_index([("user_id", 1), ("date", -1)])
    await db.transactions.create_index("account_id")
    await db.otp_codes.create_index("expires_at", expireAfterSeconds=0)
    await db.otp_codes.create_index("email", unique=True)
    
    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@expense.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        hashed = hash_password(admin_password)
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hashed,
            "name": "Admin",
            "role": "admin",
            "created_at": datetime.now(timezone.utc)
        })
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
    
    # Write test credentials
    Path("/app/memory").mkdir(exist_ok=True)
    with open("/app/memory/test_credentials.md", "w") as f:
        f.write(f"# Test Credentials\n\n")
        f.write(f"## Admin Account\n")
        f.write(f"- Email: {admin_email}\n")
        f.write(f"- Password: {admin_password}\n")
        f.write(f"- Role: admin\n\n")
        f.write(f"## API Endpoints\n")
        f.write(f"- POST /api/auth/register\n")
        f.write(f"- POST /api/auth/login\n")
        f.write(f"- GET /api/auth/me\n")
        f.write(f"- POST /api/auth/logout\n")
    
    # Start scheduler for weekly scraping
    scheduler = AsyncIOScheduler()
    scheduler.add_job(weekly_scrape, CronTrigger(day_of_week='sun', hour=2, minute=0))
    scheduler.start()
    app.state.scheduler = scheduler

async def weekly_scrape():
    users = await db.users.find({}).to_list(1000)
    for user in users:
        user_id = str(user["_id"])
        accounts = await db.bank_accounts.find({"user_id": user_id}).to_list(1000)
        for account in accounts:
            try:
                account_id = str(account["_id"])
                password = decrypt_data(account["encrypted_password"])
                await scrape_account_data(
                    account_id,
                    account["company_id"],
                    account["username"],
                    password,
                    user_id
                )
            except Exception as e:
                logging.error(f"Weekly scrape error for account {account_id}: {e}")

@app.on_event("shutdown")
async def shutdown_event():
    client.close()
    if hasattr(app.state, 'scheduler'):
        app.state.scheduler.shutdown()

# Include the router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https://.*\.preview\.emergentagent\.com|http://localhost:\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)
