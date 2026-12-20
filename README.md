# FreshLoop — Food Operations Intelligence & Sustainability Platform

> **Manage Smarter. Waste Less. Share More.**

FreshLoop is a full-stack Food Operations Intelligence and Sustainability Platform built for independent restaurants, small and medium-sized hotels, cafes, bakeries, cloud kitchens, and institutional kitchens (such as college canteens and hostel messes), with a primary focus on Indian food-service workflows (INR `₹`, `Asia/Kolkata` timezone). It unifies inventory and batch management, immutable stock movements, purchasing, waste tracking, prep planning, business intelligence analytics, and surplus food redistribution with verified NGOs through **Community Connect**.

**Repository:** [https://github.com/vdeepika292007-gif/FreshLoop](https://github.com/vdeepika292007-gif/FreshLoop)

## 🌐 Live Demo

**FreshLoop is deployed and available online!**

Visit the live application:

👉 https://freshloop-app.vercel.app/



## Table of Contents

- [Problem Statement](#problem-statement)
- [Proposed Solution](#proposed-solution)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Installation and Setup (Windows)](#installation-and-setup-windows)
- [Environment Variables](#environment-variables)
- [Testing and Build Verification](#testing-and-build-verification)
- [Demo and Usage](#demo-and-usage)
- [Screenshots](#screenshots)
- [Future Scope](#future-scope)
- [Project Information & License](#project-information--license)

---

## Problem Statement

Independent restaurants and small food businesses frequently face:
- **Manual inventory tracking:** Paper logs and disconnected spreadsheets make it hard to know current stock levels across branches.
- **Difficulty monitoring batches and expiry:** Without batch-level visibility, older stock is overlooked, leading to avoidable spoilage.
- **Food wastage and poor stock visibility:** Kitchens lack structured tracking of waste reasons, top wasted ingredients, and stock movement deltas.
- **Limited operational and financial insights:** Owners struggle to connect purchasing spend, operating expenses, sales revenue, and waste losses in one view.
- **Difficulty coordinating surplus food redistribution:** Eligible surplus food often goes unused because restaurants and verified NGOs lack a structured request, approval, and pickup-tracking workflow.

---

## Proposed Solution

FreshLoop brings daily kitchen operations, financial and operational analytics, and NGO surplus food recovery into a single multi-tenant platform:
- **Restaurant & Hotel Workspace:** Manages ingredients, FEFO-oriented batch tracking, immutable stock movements, purchasing, receiving checks, blind spot-counts, day close, waste logging, prep planning, food safety logs, and business intelligence dashboards.
- **Community Connect & NGO Portal:** Enables restaurants to publish reviewed surplus food listings and lets verified NGOs discover nearby food, submit quantity requests, coordinate scheduled pickups, and track collections on an interactive Mapbox map.
- **Internal Advisory Analytics Service:** A private Python/Flask microservice provides statistical trend analysis, demand estimates, and optional OCR structuring while keeping all operational decisions under human review.

---

## Key Features

### 1. Smart Inventory Management
- **Ingredient Catalogue & Batch Tracking:** Maintain ingredients with base units, categories, minimum stock thresholds, and active/depleted/archived batch lifecycles (`backend/src/modules/ingredients`, `backend/src/modules/batches`).
- **FEFO-Oriented Prioritisation:** Intelligence and batch-risk workflows prioritise earlier-expiring batches (First-Expired, First-Out) and flag low-stock and near-expiry items.
- **Smart Search & Alerts:** Case-insensitive search across ingredient names and batch/lot numbers, paired with stock and recorded-date alert queues (`backend/src/modules/alerts`).
- **Food-Safety Guardrail:** FreshLoop displays operator-entered packaging dates as recorded and never predicts, alters, or extends expiry dates or declares food safe/unsafe.

### 2. Stock Movement Management
- **Append-Only Movement Ledger:** Tracks every inventory change with explicit transaction types (`receive`, `use`, `adjust`, `waste`, `transfer`, `return`) and positive delta quantities (`backend/src/modules/stock-movements`).
- **Operational Workflows:** Supports receiving stock batches, logging usage, recording waste deductions, blind spot-counts (where expected quantities and variances remain hidden throughout draft counting until submission), and inter-branch stock transfers.

### 3. Prep Planner
- **Demand Estimation & Adjustments:** Generates dish-level preparation estimates (low, expected, and high ranges) for a target date using historical data, an optional festival multiplier, and optional expected cover counts (`frontend/src/pages/PrepPlannerPage.tsx`).
- **Custom Menu Items & Saved Plans:** Operators can add menu items, manually adjust suggested prep quantities, add notes, and save/reopen prep plans (`GET/POST /api/v1/intelligence/prep-planner`, `prep-plans`, `menu-items`).

### 4. Community Connect (Restaurant & NGO Portals)
- **Two-Sided Ecosystem:** Separate role-appropriate experiences for Restaurants/Hotels (`/app/community`) and verified NGOs (`/ngo`) backed by shared MongoDB models (`CommunityListing`, `CommunityRequest`, `DistributionRecord`).
- **End-to-End Lifecycle:** Surplus listing creation and review, NGO discovery with city/quantity filters, duplicate-request guards, atomic quantity reservation upon restaurant approval, partial approval/handover support, dual handover confirmation, and distribution recording.
- **11-Stage Collection Tracker:** Tracks each transaction from *Food Published* and *NGOs Notified* through *Approval*, *Pickup Scheduled*, *En Route*, *Arrived*, *Handover in Progress*, and *Collection Completed*.

### 5. Live Collection Tracking
- **Interactive Mapbox Streets View:** Uses Mapbox GL JS (`mapbox://styles/mapbox/streets-v12`) with 3D building extrusions, pickup/NGO/destination markers, route and travelled-trail polylines from Mapbox Directions API (`backend/src/modules/community/routingProvider.ts`), an animated food collection van marker oriented by travel bearing, **Follow Van**, **Route Overview**, and **3D/2D View** toggles (`frontend/src/components/community/CollectionMap.tsx`).
- **Consent-Based Real GPS vs. Demo Simulation:**
  - **Real GPS Mode:** Requires explicit NGO consent and browser geolocation permission, validates and throttles coordinates, marks stale updates, enforces participant-only access, and automatically stops sharing upon handover completion or cancellation.
  - **Demo GPS Mode (`ENABLE_DEMO=true`):** Clearly labelled `DEMO GPS — SIMULATED LOCATION`. Uses deterministic simulated waypoints for sample organisations so reviewers can preview the route and animated vehicle without real device GPS or waiting for live approval. Simulated coordinates are strictly isolated from real customer workspaces.
  - **SVG Fallback:** When WebGL or a Mapbox public token (`pk.`) is unavailable, the map falls back cleanly to a diagnostic notice and SVG route plot.

### 6. Business Performance and Reporting
- **Business Intelligence Dashboard (`/app/reports/monthly`):**
  - **Date Filters:** `This Month`, `Last Month`, `Last 3 Months`, `Last 6 Months`, `This Year`, and `Custom Range`, plus branch filtering.
  - **Top KPI Cards (INR):** Total Revenue (Sales Records + Day Close fallback), Total Expenses (Confirmed Purchases + Logged Operating Expenses, without double-counting waste), Estimated Net Profit/Loss, Purchasing Spend, Food Waste Cost (Estimated), and Live Active Inventory Value.
  - **Interactive Recharts Visualisations:** Monthly Revenue vs Expenses (grouped bar chart), Estimated Profit & Loss Trend (line chart), Purchasing Spend by Supplier (donut chart with `Unassigned` grouping for missing suppliers), Waste by Category (donut chart), Top Wasted Ingredients (horizontal bar chart), Monthly Waste Trend (line chart), Stock Movement Summary (bar chart of movement deltas), Top Used Ingredients (bar chart), and Monthly Surplus Listed vs Verified Collected (bar chart).
- **Exports & Transparency:**
  - **PDF Export (`GET /api/v1/reports/monthly/pdf`):** Generates a multi-section PDF with FreshLoop branding, reporting period, KPI summary, vector bar charts (`pdfBuilder.ts`), supplier/waste/recovery summaries, and explicit missing-data/estimate notes.
  - **CSV Exports:** Authorized downloads for active inventory, stock movements, waste events, purchases, and inventory valuation (`/app/reports`).
  - **Data Integrity:** Estimates and missing periods are explicitly labelled; historical inventory value snapshots and unverified CO2 multipliers are not fabricated.

### 7. AI-Powered Operational Insights
- **Explainable Recommendations:** Combines internal Python/Flask analytics (`ai-service`) and backend operational rules (`backend/src/modules/intelligence`) to surface *Today's 3 Priorities*, *Where Money Leaks (Leak Radar)*, supplier price-spike warnings, low-stock/expiry risk cues, and waste pattern clusters.
- **Human-in-the-Loop:** All AI outputs are advisory only, include confidence/data-sufficiency indicators, and never trigger autonomous purchasing, discard, or donation actions.
- **Optional Bill Snap OCR:** Supports optional Gemini-assisted invoice structuring when explicitly enabled (`ENABLE_LLM_OCR=true` and `GEMINI_API_KEY`); disabled by default.

### 8. User Roles, Organization Management, and Audit Trail
- **Multi-Tenant Organization Isolation:** Users can belong to multiple organizations and switch contexts via `X-Organization-Id`, with strict server-side membership checks (`backend/src/middleware/auth.ts`).
- **Role-Based Access Control (RBAC):** Supports `owner`, `admin`, `manager`, `staff`, `receiving`, `compliance`, and `viewer` roles mapped to granular permissions (`backend/src/config/permissions.ts`), plus branch management and team invitations.
- **Audit Trail:** Records key authentication, organization, inventory, purchasing, spot-count, community, and AI actions (`backend/src/modules/audit`).

---

## Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide React, Mapbox GL JS |
| **Backend API** | Node.js, Express, TypeScript, Mongoose, Zod, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, Cookie Parser, Express Rate Limit, Axios, Morgan |
| **Database** | MongoDB |
| **AI Microservice** | Python, Flask, Pydantic, Pandas, NumPy, scikit-learn, python-dotenv |
| **Maps & Routing** | Mapbox GL JS (`mapbox://styles/mapbox/streets-v12`), Mapbox Directions API |
| **Testing** | Vitest, Supertest, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), jsdom, pytest |

---

## System Architecture

```mermaid
flowchart LR
    Browser["React + Vite Frontend<br/>(Port 5173)"] -->|"HTTPS / REST + JWT Cookies<br/>X-Organization-Id"| API["Node.js + Express API<br/>(Port 4000)"]
    API -->|"Mongoose ODM"| DB[("MongoDB<br/>(Port 27017)")]
    API -->|"Internal HTTP +<br/>X-Internal-Service-Key"| AI["Python Flask AI Service<br/>(Port 5001)"]
    API -->|"Mapbox Directions API"| Mapbox["Mapbox Platform"]
    Browser -->|"Mapbox Streets GL JS<br/>(Public pk. token)"| Mapbox
```

- **Browser:** Communicates only with the Node.js Express API (`/api`) and Mapbox public map tiles/styles. Never connects directly to the Flask AI service or receives internal service secrets.
- **Node.js Express API:** Handles authentication, multi-tenant isolation, RBAC permissions, business validation, ledger integrity, PDF/CSV generation, and Mapbox Directions routing.
- **MongoDB:** Persists users, organizations, memberships, branches, ingredients, batches, stock movements, purchases, waste events, day closes, operating expenses, safety logs, audit logs, and Community Connect records.
- **Python Flask AI Service:** Private internal service bound to loopback (`127.0.0.1:5001`) for descriptive analytics, waste clustering, and optional OCR helpers.

---

## Project Structure

```text
FreshLoop/
├── ai-service/                 # Python Flask internal analytics & OCR microservice
│   ├── app/
│   │   ├── routes/             # health, insights, ocr endpoints
│   │   ├── schemas/            # Pydantic validation schemas
│   │   └── services/           # Pandas / NumPy / scikit-learn analytics
│   ├── tests/                  # pytest test suite
│   ├── requirements.txt
│   └── run.py
├── backend/                    # Node.js + Express + TypeScript API
│   ├── src/
│   │   ├── config/             # env validation, database connection, RBAC permissions
│   │   ├── middleware/         # auth, org isolation, error handling, rate limiters
│   │   ├── modules/            # Domain modules (auth, batches, community, intelligence,
│   │   │                       #   ingredients, purchases, receiving, reports, safety,
│   │   │                       #   sales, spot-counts, stock-movements, waste-events, etc.)
│   │   └── utils/              # Demo data seeding & helpers
│   ├── tests/                  # Vitest + Supertest integration & E2E tests
│   └── package.json
├── frontend/                   # React + TypeScript + Vite + Tailwind CSS client
│   ├── src/
│   │   ├── app/                # Router & application shell
│   │   ├── components/         # UI primitives, layout, Community Connect map & timeline
│   │   ├── features/auth/      # AuthContext & protected routes
│   │   ├── lib/                # API client, navigation config, formatters
│   │   ├── pages/              # Restaurant pages & NGO portal pages (pages/ngo/)
│   │   └── test/               # Vitest + Testing Library component tests
│   └── package.json
├── .env.example                # Safe environment variable template
├── package.json                # Root workspace scripts (start, build, test, seed)
├── start-freshloop.mjs         # Unified local launcher for API, Web, and AI service
├── start-all.ps1               # Windows PowerShell launcher script
└── start-all.bat               # Windows Command Prompt launcher script
```

---

## Installation and Setup (Windows)

### Prerequisites
- **Node.js** (v18+ or v20+ recommended) and **npm**
- **MongoDB** (Community Server running locally on port `27017`, or a MongoDB Atlas URI)
- **Python** (3.10+ recommended) with `pip`
- *(Optional)* A **Mapbox** public access token (`pk.`) for interactive 3D Mapbox Streets and road routing

### 1. Clone the Repository
```powershell
git clone https://github.com/vdeepika292007-gif/FreshLoop.git
cd FreshLoop
```

### 2. Install Dependencies
Install root, backend, frontend, and Python AI service dependencies:
```powershell
npm install
npm --prefix backend install
npm --prefix frontend install
pip install -r ai-service/requirements.txt
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and update the values for your local environment:
```powershell
Copy-Item .env.example .env
```
If running the AI service with its own local `.env`, also ensure `INTERNAL_SERVICE_SECRET` matches `AI_SERVICE_SECRET`.

### 4. Start MongoDB
Ensure your local MongoDB instance is running on `127.0.0.1:27017` (pointing to your chosen `--dbpath`, or running as a Windows service).

### 5. Start the Application
You can start the backend, frontend, and AI service together from the root directory:
```powershell
npm start
```
*(Runs `node start-freshloop.mjs`.)*

Or start each service in separate PowerShell terminals:

```powershell
# Terminal 1 — Python Flask AI Service (Port 5001)
npm run dev:ai

# Terminal 2 — Node.js Express Backend (Port 4000)
npm run dev:backend

# Terminal 3 — React + Vite Frontend (Port 5173)
npm run dev:frontend
```

*(Optional)* Seed the sample demo workspace:
```powershell
npm run seed
```

Once running:
- **Frontend:** `http://localhost:5173`
- **Backend Health:** `http://localhost:4000/api/health`
- **AI Service Health:** `http://127.0.0.1:5001/health`

---

## Environment Variables

Configure these variables in your local `.env` file (never commit `.env` or real secrets to version control):

| Variable | Description | Example / Default |
|---|---|---|
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `PORT` | Backend Express server port | `4000` |
| `FRONTEND_URL` | Allowed CORS origin for the React frontend | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/freshloop` |
| `JWT_SECRET` | Secret for signing auth JWTs (32+ chars in production) | `replace_with_unique_32_char_secret` |
| `JWT_EXPIRES_IN` | JWT expiration duration | `7d` |
| `COOKIE_SECRET` | Secret for signing HTTP cookies (32+ chars in production) | `replace_with_unique_32_char_secret` |
| `ENABLE_DEMO` | Enables demo login & simulated demo tracking | `true` |
| `DEMO_PASSWORD` | Optional local password override for seeded demo users | *(leave unset or set locally)* |
| `UPLOAD_DIR` | Private directory for uploaded files | `./uploads` |
| `AI_SERVICE_URL` | Internal Flask AI service URL | `http://127.0.0.1:5001` |
| `AI_SERVICE_SECRET` | Shared secret between Node.js and Flask (`X-Internal-Service-Key`) | `replace_with_unique_32_char_secret` |
| `INTERNAL_SERVICE_SECRET` | Flask-side matching key for `AI_SERVICE_SECRET` | `replace_with_unique_32_char_secret` |
| `AI_SERVICE_TIMEOUT_MS` | Timeout for internal AI requests (ms) | `8000` |
| `ENABLE_LLM_OCR` | Optional Gemini-assisted invoice structuring (`true`/`false`) | `false` |
| `GEMINI_API_KEY` | Optional Gemini API key (only used if `ENABLE_LLM_OCR=true`) | *(empty by default)* |
| `ROUTING_PROVIDER` | Route provider (`none`, `mapbox`, or `osrm`) | `none` |
| `MAPBOX_ACCESS_TOKEN` | Public Mapbox token (`pk.`) for Directions API & Mapbox GL map | *(empty by default)* |
| `VITE_MAPBOX_ACCESS_TOKEN` | Optional frontend-only Vite Mapbox token override | *(optional)* |
| `OSRM_BASE_URL` | Optional OSRM server URL if `ROUTING_PROVIDER=osrm` | *(empty by default)* |
| `FLASK_RUN_HOST` | Host interface for Flask AI service | `127.0.0.1` |
| `FLASK_RUN_PORT` | Port for Flask AI service | `5001` |

---

## Testing and Build Verification

FreshLoop includes automated tests across the backend, frontend, and Python AI service, plus TypeScript and Vite production builds.

### Run Automated Tests
```powershell
# Backend integration & E2E tests (Vitest + Supertest, requires MongoDB)
npm run test:backend

# Frontend component tests (Vitest + Testing Library)
npm run test:frontend

# Python AI service tests (pytest)
npm run test:ai

# Run all suites sequentially
npm test
```

### Run Production Builds
```powershell
# Compile backend TypeScript and build frontend Vite bundle
npm run build
```

*(Note: No tests or builds were executed during this documentation-only update; run the commands above locally to verify your environment.)*

---

## Demo and Usage

When `ENABLE_DEMO=true` in local development, FreshLoop provides one-click demo access on the login page (`/login`) without needing to manually create accounts:
- **Restaurant / Hotel Demo:** Explore **Green Valley Bistro [Sample Kitchen]** (plus linked sample Hotel and Cafe workspaces) with pre-populated ingredients, batches, stock movements, waste events, purchases, day closes, and Business Intelligence analytics.
- **NGO Portal Demo:** Explore **Hope Community Kitchen [Sample NGO]** (verified) and a pending-verification NGO sample account to test food discovery, requests, pickups, and distribution records.
- **Simulated Demo GPS:** For sample Community Connect listings and collections, demo mode provides a clearly labelled `DEMO GPS — SIMULATED LOCATION` route preview so the 3D Mapbox pickup tracking experience can be demonstrated without a second live GPS device. All demo data and simulated coordinates are strictly isolated from real registered workspaces.

---

## Screenshots

> Add your actual application screenshots to `docs/screenshots/` and update the links below before final portfolio submission.

| Screen | Preview |
|---|---|
| **Restaurant Dashboard** | `docs/screenshots/restaurant-dashboard.png` *(placeholder)* |
| **Inventory & Batches** | `docs/screenshots/inventory-batches.png` *(placeholder)* |
| **Community Connect** | `docs/screenshots/community-connect.png` *(placeholder)* |
| **NGO Portal** | `docs/screenshots/ngo-portal.png` *(placeholder)* |
| **Collection Tracking Map (Mapbox)** | `docs/screenshots/collection-tracking-map.png` *(placeholder)* |
| **Business Performance & BI Dashboard** | `docs/screenshots/business-reporting-bi.png` *(placeholder)* |

---

## Future Scope

The following items are proposed future enhancements and are **not** currently implemented:
- Direct live POS integrations (architecture-ready adapter specification exists in `backend/src/services/posAdapter.ts`, with no live external POS credentials connected).
- Historical daily inventory valuation snapshots to support multi-month inventory valuation trend lines.
- Automated email/SMS/push notifications via configured SMTP/messaging providers.
- Multi-currency and tax-localization support beyond INR (`₹`).
- Cloud deployment scripts, CI/CD pipelines, and containerization (`Docker` / `docker-compose`).

---

## Project Information & License

- **GitHub Repository:** [https://github.com/vdeepika292007-gif/FreshLoop](https://github.com/vdeepika292007-gif/FreshLoop)
- **License:** No `LICENSE` file is currently included in the repository root (`package.json` specifies `"license": "UNLICENSED"`). Add an explicit license file before publishing or distributing externally.
