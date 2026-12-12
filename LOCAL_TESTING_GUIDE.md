# FreshLoop — Local Run & Manual Testing Guide

**Project:** FreshLoop — Food Operations Intelligence & Sustainability Platform  
**Status:** Phases 0–9 Complete (Local Manual Testing in Progress)  
**Verified On:** 2026-12-12

---

## 1. Verified Local Service URLs & Live Health

All four components are running and verified healthy locally:

| Service | URL | Verified Status |
|---|---|---|
| **Frontend (React + Vite)** | `http://localhost:5173` | HTTP `200` |
| **Backend API (Node + Express)** | `http://127.0.0.1:4000/api/health` | `healthy` (`database: "connected"`) |
| **AI Service (Python + Flask)** | `http://127.0.0.1:5001/health` | `healthy` (`geminiConfigured: true`) |
| **Database (MongoDB)** | `mongodb://127.0.0.1:27017/freshloop` | Connected via Backend |

> Note: The browser only communicates with the Backend (`4000`) via the Frontend (`5173`). The Flask AI service (`5001`) is internal only.

---

## 2. Startup Commands (Windows)

### Option A — Single Command (Recommended)
From `E:\FreshLoop`:
```cmd
node start-freshloop.mjs
```
Or double-click [start-all.bat](file:///e:/FreshLoop/start-all.bat).

### Option B — Start Each Service Separately
```cmd
:: Terminal 1: Backend (port 4000)
npm --prefix backend run dev

:: Terminal 2: Frontend (port 5173)
npm --prefix frontend run dev

:: Terminal 3: AI Service (port 5001)
python ai-service/run.py
```

---

## 3. Environment Configuration

- Refer to [.env.example](file:///e:/FreshLoop/.env.example) for required variables (`NODE_ENV`, `PORT`, `FRONTEND_URL`, `MONGODB_URI`, `JWT_SECRET`, `COOKIE_SECRET`, `ENABLE_DEMO`, `AI_SERVICE_URL`, `AI_SERVICE_SECRET`, `UPLOAD_DIR`).
- Never commit `.env` or expose secrets/API keys.
- In production (`NODE_ENV=production`), `JWT_SECRET`, `COOKIE_SECRET`, and `AI_SERVICE_SECRET` must be unique 32+ character secrets and `ENABLE_DEMO` defaults to `false`.

---

## 4. Demo Accounts & Personas (Safe Switching)

Open **`http://localhost:5173/login`** and use the **Choose Demo Account** dropdown (no passwords needed when `ENABLE_DEMO=true`). To switch personas, click the **Sign out** icon in the top-right corner of the navbar and select another persona on `/login`.

| Persona | Organisation | Role / Verification |
|---|---|---|
| `restaurant_owner` | Green Valley Bistro [Sample Kitchen] | `owner` (`verified`) — Full restaurant access + 2 branches |
| `restaurant_staff` | Green Valley Bistro [Sample Kitchen] | `staff` (`verified`) — Kitchen role (no purchasing/financial totals) |
| `hotel_manager` | Royal Orchid Heritage Hotel [Sample Hotel] | `manager` (`verified`) — Hotel banquet operations & incoming NGO request |
| `cafe_owner` | Filter Kaapi & Bakehouse [Sample Cafe] | `owner` (`verified`) — Cafe inventory & completed recovery history |
| `ngo_verified` | Hope Community Kitchen [Sample NGO] | `owner` (`verified`) — Full NGO discovery, requests, pickups & distributions |
| `ngo_pending` | Neighbourhood Food Support Centre [Sample NGO] | `owner` (`pending_verification`) — Can browse only; requests blocked (`403`) |

---

## 5. Manual Testing Walkthrough

### A. Restaurant Portal (`restaurant_owner` — Green Valley Bistro)
1. **Dashboard (`/app/dashboard`):**
   - Check greeting, Asia/Kolkata date, **Branch Selector** (`All Branches` vs `Indiranagar Main` / `Koramangala Express`), **Needs Attention**, **Today’s 3 Priorities**, **6 Quick Actions**, **4 Performance KPIs**, and collapsible **More Insights**.
2. **Inventory & Batches (`/app/batches`, `/app/ingredients`, `/app/stock-movements`, `/app/alerts`):**
   - Inspect FEFO batch list, expiry/review date badges, low-stock alerts, and append-only stock movement ledger.
3. **Purchasing & Receiving (`/app/purchases`, `/app/receiving`, `/app/suppliers`):**
   - Create a purchase draft or test Bill Snap OCR; verify **Pending Deliveries to Verify** on `/app/receiving` and walk through the 3-step **Guided Delivery Check**.
4. **Count Stock (`/app/spot-counts`):**
   - Start a blind count, enter partial quantities and click **Save Draft** — confirm **Expected** stays `"Hidden (Blind)"` until you click **Submit for Review**, then confirm adjustments.
5. **Waste & Leftovers (`/app/waste`):**
   - Open **Log Food Waste**, walk through the 3-step modal (`Select Item -> Quantity & Reason -> Review & Confirm`).
6. **Close the Day (`/app/day-close`):**
   - Walk through the 4-step **Guided Day Close**, test `"Nothing to report"` / `"Not recorded"` toggles, save a draft, and submit.
7. **Intelligence & Predictions (`/app/intelligence`, `/app/prep-planner`, `/app/insights`):**
   - Inspect **Today's 3 Priorities**, **Where Money Leaks**, **Stock & Purchasing**, **Waste Prediction** (confidence + limitations), **Surplus Suggestions**, and **Supplier Prices**.
8. **Community Connect (`/app/community`):**
   - Inspect the **Live Food Collection Tracker** (including *Vegetable Pulao & Dal Tadka [Sample]* waiting for NGO, *Paneer Meal Boxes [Sample]* scheduled, *Tandoori Roti & Sabzi Packs [Sample]* en route) and the **Impact & Verification** tab.
9. **Reports & Safety (`/app/reports`, `/app/safety`):**
   - Export CSV reports and inspect Fridge Temps, Hold Timers, Frying Oil, Compliance Binder, and Trace a Batch.

### B. NGO Portal (`ngo_verified` — Hope Community Kitchen)
1. **Home (`/ngo/dashboard`):** Check Available Near You, New Notifications, Pending/Approved, and Active Collections.
2. **Food Nearby (`/ngo/available`):** Filter by category/min quantity; click **Accept / Request This Food** to test the 2-step Request modal.
3. **Notifications (Bell or `/ngo/notifications`):** Click **Open →** links and **Mark Read**.
4. **Requests (`/ngo/requests`) & Pickups (`/ngo/pickups`):** Open **Live Tracking & Pickup** (`/ngo/collections/:id`) to test stage updates, browser location sharing (or manual stage fallback), and handover confirmation.
5. **History (`/ngo/history`):** Switch between **Collections** and **Distribution Records** tabs and log a distribution.
6. **Profile (`/ngo/profile`):** Review verified NGO profile, service areas, and operating hours.

### C. Demo Personas Check
- Sign in as `restaurant_staff` and confirm financial `₹` waste totals and `Purchasing`/`Administration` sidebar groups are hidden.
- Sign in as `hotel_manager` (`Royal Orchid Heritage Hotel`) to review Hope Community Kitchen's pending 20-portion request.
- Sign in as `ngo_pending` (`Neighbourhood Food Support Centre`) and confirm the verification banner appears and **Accept / Request This Food** is disabled.

### D. Complete Two-Sided Food Recovery Workflow
1. As `restaurant_owner`, open `/app/community` → **Publish Surplus Food** (3-step modal, check operator review) → publish 20 portions.
2. Sign out → sign in as `ngo_verified` → open `/ngo/available` → request 10 portions.
3. Sign out → sign in as `restaurant_owner` → approve 10 portions and schedule pickup on `/app/community`.
4. Sign out → sign in as `ngo_verified` → open `/ngo/pickups` → **Live Tracking & Pickup** → advance stage (`en_route` → `arrived`) and confirm receipt.
5. Sign out → sign in as `restaurant_owner` → confirm handover on `/app/community/collections/:id`.
6. Sign out → sign in as `ngo_verified` → open `/ngo/history?tab=distributions` → log distribution of collected quantity.

---

## 6. Known Limitations
- Automated headless browser screenshots were not captured because Chrome remote debugging (`DevToolsActivePort`) is unavailable on this host.
- Straight-line Haversine distance is shown in-app; road routing/traffic ETA uses external OpenStreetMap links.
- `TemperatureLog` / `HoldTimer` safety alerts are organisation-wide rather than branch-scoped.
