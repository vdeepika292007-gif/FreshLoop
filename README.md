# FreshLoop — Intelligent Food Inventory & Waste Intelligence

> **Smarter stock. Less waste.**

FreshLoop is an intelligent food-inventory and waste-intelligence platform for restaurants, supermarkets, hostels, college canteens, and institutional food-service operators. It helps teams track inventory batches, record immutable stock movements, maintain food waste logs, monitor operator-recorded dates, and receive advisory insights.

---

## 1. System Architecture

```text
React + TypeScript + Vite + Tailwind (Port 5173)
             │
             ▼
Node.js + Express + TypeScript Main API (Port 4000) <───> MongoDB (Port 27017)
             │
   private internal HTTP
    X-Internal-Service-Key
             ▼
Python + Flask AI/ML Microservice (Port 5001)
 (pandas / NumPy / scikit-learn advisory analytics)
```

### Architectural Ownership Boundaries
- **Browser:** Communicates exclusively with the Node.js API (`http://localhost:4000/api`). Never receives the internal AI secret or connects to Flask directly.
- **Node.js Main API:** The sole public entry point. Governs all authentication, multi-tenant organization authorization, business validation, stock movement ledger integrity, audit logging, and database operations.
- **Persistent MongoDB Database:** Stores organizations, users, memberships, ingredient catalogues, inventory batches, immutable stock movements, waste logs, and advisory insight runs.
- **Python Flask AI Service:** Private internal microservice running deterministic descriptive analytics and trend clustering over validated historical records.

---

## 2. Mandatory Food-Safety Guardrails

FreshLoop operates under strict, non-negotiable food-safety restrictions:
1. **Never declares food safe or unsafe.**
2. **Never predicts, alters, extends, or recommends changing expiry, use-by, best-before, or recorded dates.**
3. **Displays operator-entered date labels exactly as recorded** on physical packaging by kitchen staff.
4. **Reminders are procedural review prompts**, never food safety determinations or certifications.
5. **Advisory AI outputs are descriptive only**, disclose their evidence, acknowledge sample limitations, and require responsible human operator confirmation.
6. **No autonomous actions** (no automatic purchasing, discard, donation, or transfer orders).

---

## 3. Demo Workspace Credentials & Sample Data Reference

A realistic, interconnected demo restaurant workspace (**Green Valley Bistro [Sample Kitchen]**) is seeded into MongoDB (`mongodb://127.0.0.1:27017/freshloop`, stored in `E:\FreshLoop\data\db`).

### One-Click Demo Access
Open [http://localhost:5173/login](http://localhost:5173/login) and click **Explore Green Valley Bistro Demo**, or sign in with any of the role accounts below:

| Role | Name | Email | Password |
|------|------|-------|----------|
| **Owner** | Chef Gordon [Demo] | `demo@freshloop.io` | `[REDACTED_DEMO_PASSWORD]` |
| **Manager** | Meera Nair [Demo Manager] | `manager.demo@freshloop.io` | `[REDACTED_DEMO_PASSWORD]` |
| **Kitchen Staff** | Rohan Verma [Demo Chef] | `staff.demo@freshloop.io` | `[REDACTED_DEMO_PASSWORD]` |

### Seeded Sample Dataset & Where It Lives
- **Dataset Contents:** `20` ingredients, `5` fictional suppliers, `2` branches, `26` inventory batches (`21` active, `5` depleted), `82` stock movements, `16` food waste events, `1` recipe mapping, and `3` pre-computed advisory insights.
- **Seed Logic:** `backend/src/utils/seedHelper.ts` (`seedOrganizationData`) and `backend/src/utils/seedDemoData.ts` (`npm --prefix backend run seed`).
- **Demo APIs:** `POST /api/v1/auth/demo-login` (`backend/src/modules/auth/auth.routes.ts`) and `POST /api/v1/organizations/:orgId/seed-demo` (`backend/src/modules/organizations/organization.routes.ts`).
- **UI Controls:** **Explore Green Valley Bistro Demo** (`frontend/src/pages/LoginPage.tsx`), **Load Sample Kitchen Data** (`frontend/src/pages/DashboardPage.tsx`), and **Reset Demo Data** (`frontend/src/components/layout/AppLayout.tsx`).

*You can also click **"Get Started"** to create a fresh, isolated workspace for your own restaurant.*

---

## 4. Beginner-Friendly Windows Setup & Startup Guide

You can launch all services in 1 click using the provided launcher scripts, or open separate terminal windows.

### Option A: One-Click Startup (Recommended)

#### Using Windows PowerShell:
```powershell
cd E:\FreshLoop
.\start-all.ps1
```

#### Using Windows Command Prompt or File Explorer:
Double-click `start-all.bat` in `E:\FreshLoop`, or run:
```cmd
cd E:\FreshLoop
start-all.bat
```
*This launches MongoDB, the Python Flask AI service, the Node.js Express API, and the Vite React frontend in separate windows.*

---

### Option B: Manual Windows PowerShell Launch (Step-by-Step)

Open 4 separate Windows PowerShell terminals:

#### Terminal 1 — MongoDB:
```powershell
& "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" --dbpath "E:\FreshLoop\data\db" --bind_ip 127.0.0.1
```
*MongoDB starts on port `27017` with persistent data saved in `E:\FreshLoop\data\db`.*

#### Terminal 2 — Python Flask AI Service:
```powershell
cd E:\FreshLoop
python ai-service/run.py
```
*AI microservice starts on `http://127.0.0.1:5001` (Health check: `http://127.0.0.1:5001/api/v1/health`).*

#### Terminal 3 — Node.js Express API:
```powershell
cd E:\FreshLoop\backend
npm run dev
```
*(Optional: Run `npm run seed` beforehand to populate demo data).*  
*API server starts on `http://localhost:4000` (Health check: `http://localhost:4000/api/health`).*

#### Terminal 4 — React Vite Frontend:
```powershell
cd E:\FreshLoop\frontend
npm run dev
```
*Frontend opens at `http://localhost:5173` (or `http://localhost:5174` if 5173 is busy — now fully supported via dynamic CORS and reverse proxy).*

---

### Option C: Manual Windows Command Prompt (`cmd.exe`) Launch

Open 4 separate Command Prompt windows:

#### Window 1 (MongoDB):
```cmd
"C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" --dbpath "E:\FreshLoop\data\db" --bind_ip 127.0.0.1
```

#### Window 2 (AI Service):
```cmd
cd E:\FreshLoop
python ai-service/run.py
```

#### Window 3 (Backend API):
```cmd
cd E:\FreshLoop\backend
npm run dev
```

#### Window 4 (Frontend):
```cmd
cd E:\FreshLoop\frontend
npm run dev
```

---

## 5. Automated Testing Suites

FreshLoop includes automated tests across backend, AI service, and frontend:

### Run Backend Integration & E2E Tests (44 Tests across 8 Suites)
```cmd
cd E:\FreshLoop\backend
npm test
```
*Covers health endpoints, user signup/login, multi-tenant isolation, role hierarchy (owner/admin/manager/staff/viewer), ingredient catalogue, atomic stock receiving & decrements, cycle count adjustments, waste tracking, recorded-date alert queues, reports aggregation, and advisory AI integration.*

### Run Python AI Service Tests (7 Tests)
```cmd
cd E:\FreshLoop
pytest
```
*Covers Pydantic schema validation, unauthorized access denial, sparse data baseline detection, rich waste pattern clustering, and food-safety disclaimer enforcement.*

### Run Frontend Component Tests
```cmd
cd E:\FreshLoop\frontend
npm test
```

### Production Build Verification
```cmd
npm run build
```
*(Compiles backend TypeScript to `/dist` and bundles optimized frontend assets via Vite).*

---

## 6. Product Modules Summary

1. **Public Landing Page & Auth:** Registration, password hashing, session tokens, and multi-organization switching.
2. **Organization Management:** Role-based access control, teammate invitations, and custom date reminder window settings.
3. **Ingredient Catalogue:** Searchable food master list with strict base units, categories, and storage notes.
4. **Inventory Batches:** Lot tracking with locations, remaining stock balances, and physical packaging date labels.
5. **Stock Movement Ledger:** Append-only ledger recording all receipts, usages, adjustments, and waste deductions.
6. **Waste Tracking:** Category classification (Spoilage, Trim, Plate Waste, Overproduction) linked to batch balances.
7. **Date Review Queue:** Procedural review queues flagging overdue and upcoming batches without altering dates.
8. **Dashboard & Analytics:** Real database-derived totals, Recharts visualizations, and live activity feeds.
9. **Reports & Exports:** Filtered summaries and one-click CSV downloads for audits.
10. **Advisory AI Insights:** Statistical pattern detection across waste logs, stock velocity, and operator-recorded dates.

---

## 7. Environment Variables, Production Deployment & Backup Checklist

### Environment Variables (`.env`)
- `NODE_ENV`: `development` | `production` | `test`
- `PORT`: Node.js API port (default `4000`)
- `FRONTEND_URL`: Allowed frontend origin (e.g. `http://localhost:5173` or production domain)
- `MONGODB_URI`: MongoDB connection string (default `mongodb://127.0.0.1:27017/freshloop`)
- `JWT_SECRET`: Secret key for signing session JWTs (min 16 chars; use 32+ random chars in production)
- `COOKIE_SECRET`: Secret key for signing cookies (min 16 chars)
- `AI_SERVICE_URL`: Internal Flask AI service URL (default `http://127.0.0.1:5001`)
- `AI_SERVICE_SECRET`: Shared internal key between Node.js and Flask (`X-Internal-Service-Key`; never expose to browser)
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` *(Optional)*: Provision only when enabling external email notifications.

### Production Deployment Steps
1. Build backend & frontend: `npm run build`
2. Set `NODE_ENV=production`, strong `JWT_SECRET`, `COOKIE_SECRET`, `AI_SERVICE_SECRET`, and managed `MONGODB_URI`.
3. Keep Flask AI service bound to private loopback/internal VPC (`127.0.0.1:5001`) so only Node.js can reach it.
4. Run Node.js API (`npm run start:backend`), Flask via WSGI/gunicorn (`python ai-service/run.py`), and serve `frontend/dist` behind HTTPS reverse proxy (Nginx/Cloudflare).

### Security & Backup Checklist
- **Database Backups:** Schedule daily `mongodump --db freshloop --out E:\Backups\freshloop_YYYYMMDD` (or managed MongoDB Atlas snapshots).
- **Restore Verification:** Test restores via `mongorestore --db freshloop <backup_dir>`.
- **Access Control:** Keep `AI_SERVICE_SECRET`, `JWT_SECRET`, and `.env` out of version control.
- **Audit Trail:** Review `GET /api/v1/audit` in Organization & Team for all member, branch, batch, and AI actions.

## 8. License

Proprietary & Confidential — FreshLoop Platform. All Rights Reserved.
