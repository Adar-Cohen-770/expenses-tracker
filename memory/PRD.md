# Expense Tracker App - PRD

## Original Problem Statement
אפליקציית מעקב הוצאות בעברית עם:
- התממשקות לבנקים/כרטיסי אשראי דרך `israeli-bank-scrapers`
- טופס מאובטח עם הצפנה לחשבונות וסיסמאות (תמיכה במספר חשבונות)
- דשבורד נוח עם מיון לקטגוריות
- קטגוריזציה אוטומטית עם Gemini 3 Flash

## User Choices
- AI Provider: Gemini 3 Flash (gemini-3-flash-preview)
- Visualizations: Pie charts + detailed tables (popup/modal)
- Filters: Date range (custom, last month, year)
- Auth: JWT-based email/password (planned: Google OAuth + OTP)
- Scanning: Manual + weekly automatic

## Architecture
- **Backend**: FastAPI + MongoDB + JWT auth + bcrypt + Fernet encryption
- **Frontend**: React + Tailwind + Shadcn UI + Recharts + Phosphor icons
- **Scraping**: Node.js subprocess (`israeli-bank-scrapers` library)
- **AI Categorization**: Gemini 3 Flash via Emergent LLM Key
- **Scheduler**: APScheduler for weekly automatic scans (Sunday 2 AM)

## Implemented Features (Phase 1 - Feb 2026)
- ✅ User authentication (register, login, logout, /me) with JWT httpOnly cookies
- ✅ Bank account management (CRUD) with Fernet-encrypted credentials
- ✅ Israeli banks support: Leumi, Hapoalim, Discount, Mizrahi, Beinleumi, Massad, Max, Cal, Isracard, Amex
- ✅ Manual & per-account scraping endpoints
- ✅ AI-powered Hebrew categorization (מזון, תחבורה, בידור, קניות, בריאות, חשבונות, שונות)
- ✅ Transaction storage with deduplication (upsert by account+date+amount+description)
- ✅ Analytics summary endpoint (total spent, count, by category)
- ✅ Dashboard with summary cards, Pie chart, recent transactions table, date range picker
- ✅ Transaction detail modal/dialog
- ✅ Accounts management page with add/delete
- ✅ Weekly automatic scraping (Sunday 2 AM via APScheduler)
- ✅ RTL Hebrew UI with sage green / terracotta organic design
- ✅ Work Sans + IBM Plex Sans fonts

## Implemented Features (Phase 2 - Feb 2026)
- ✅ Emergent-managed Google OAuth (sign-in button on login + register pages)
- ✅ AuthCallback handler that exchanges session_id for JWT cookies
- ✅ Email OTP 2FA via Resend (6-digit code, 10-min expiry)
- ✅ POST /api/auth/verify-otp, /resend-otp, /2fa/enable, /2fa/disable, /google/session
- ✅ OTP TTL index on MongoDB (auto-cleanup)
- ✅ Beautiful OTP verification page with countdown resend
- ✅ Settings page with profile display + 2FA toggle
- ✅ User model now tracks auth_provider ('local' | 'google') and two_fa_enabled

## Test Results
- Phase 1 Backend: 28/28 tests passed (100%)
- Phase 2 Backend: 49/49 tests passed (100%) - includes regression + new OTP/Google tests

## Backlog (P1/P2)
### P1 - Important
- Google OAuth login (user planned for future phase)
- OTP/SMS auth (user planned for future phase)
- Brute force protection on login (5 attempts → 15min lockout)
- Cookie hardening: secure=True, samesite='none' for HTTPS
- Real-time scrape progress indication (currently blocking)
- Batched Gemini categorization for performance

### P2 - Nice to have
- Export reports (Excel/PDF)
- Budget alerts (warn when category exceeds budget)
- Multi-currency display preferences
- Custom category management
- Mobile app version
- Receipt OCR upload
- Spending trends over time (bar chart)
- Compare months/years

## Key Files
- `/app/backend/server.py` - main FastAPI app with all endpoints
- `/app/backend/.env` - environment vars (MONGO_URL, JWT_SECRET, ENCRYPTION_KEY, EMERGENT_LLM_KEY)
- `/app/israeli-scraper/scraper.js` - Node.js subprocess for bank scraping
- `/app/frontend/src/pages/Login.js`, `Register.js`, `Dashboard.js`, `Accounts.js`
- `/app/frontend/src/contexts/AuthContext.js` - auth state management
- `/app/design_guidelines.json` - design system reference

## Credentials
- Admin: admin@expense.com / admin123
- See `/app/memory/test_credentials.md`
