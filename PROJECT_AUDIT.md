# FreshLoop — Implementation Audit (`PROJECT_AUDIT.md`)

**Audit Date:** 2026-12-09  
**Scope:** Independent full-stack inspection of `frontend/`, `backend/`, `ai-service/`, MongoDB models, security posture, demo data, and automated test suites.

---

## 1. Verified Baseline Test & Build Results

All existing automated tests and production builds were executed directly against the repository:

| Suite | Command | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|
| **Backend (`vitest`)** | `npm --prefix backend test` | **53** | 0 | 0 | 9 test files; requires MongoDB reachable on `127.0.0.1:27017` |
| **Frontend (`vitest`)** | `npm --prefix frontend test` | **3** | 0 | 0 | 1 test file (`components.test.tsx`) |
| **AI Service (`pytest`)** | `pytest ai-service/tests` | **9** | 0 | 0 | 2 test files (`test_health.py`, `test_analytics.py`) |
| **Backend Build (`tsc`)** | `npm --prefix backend run build` | Clean | 0 | 0 | Exit code 0 |
| **Frontend Build (`vite build`)** | `npm --prefix frontend run build` | Clean | 0 | 0 | Exit code 0 |
| **Total Automated Tests** | All 3 Services | **65 / 65** | **0** | **0** | Verified independently |

---

## 2. Architecture & Existing Implementation Status

### Preserved Stack
- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide React.
- **Backend:** Node.js, Express, TypeScript, MongoDB/Mongoose, Zod, JWT, bcryptjs, Helmet, CORS, Cookie Parser, Express Rate Limit, Axios.
- **AI Service:** Python Flask (`ai-service/`) with `/health`, `/insights/generate`, `/insights/ask`, `/insights/forecast` (internal-only, called by Node backend).

### What Is Fully Implemented
- Auth (`/signup`, `/login`, `/logout`, `/me`, `/profile`, `/recover`) and multi-org memberships (`Owner`, `Admin`, `Manager`, `Staff`, `Viewer`).
- Ingredients catalogue (categories, base units, `minStockLevel`, `defaultUnitCost`, CSV import, soft archive).
- Inventory batches (`receive`, `use`, `adjust`, `transfer`), append-only `StockMovement` ledger, atomic `$gte` deductions.
- Waste events with cost estimation and date/low-stock/consumption-spike alerts.
- Branches, Suppliers, Recipes (ingredient mapping without costing), Audit Events, Reports & CSV/print exports, Dashboard aggregations.
- Demo workspace (`Green Valley Bistro [Sample Kitchen]`) with deterministic `seedHelper.ts` and `seedDemoData.ts`.

### Gaps, Security Issues & Inconsistencies Found
1. **Production Secret Defaults (`backend/src/config/env.ts`):** `JWT_SECRET`, `COOKIE_SECRET`, and `AI_SERVICE_SECRET` have hardcoded development defaults and do not fail fast in `NODE_ENV=production`.
2. **Demo Login Gating & Naming (`backend/src/modules/auth/auth.routes.ts`, `seedDemoData.ts`):** `/auth/demo-login` is not gated by `ENABLE_DEMO`, returns `"Entered The Green Fork Café demo workspace"` (naming inconsistency with `Green Valley Bistro [Sample Kitchen]`), and demo org defaults to `USD` / `America/New_York` instead of `INR` / `Asia/Kolkata`.
3. **Global Rate Limiting (`backend/src/app.ts`):** `express-rate-limit` is only applied to auth routes (`authLimiter`), not globally to `/api/v1` or AI/upload/report routes.
4. **Browser Token Handling (`frontend/src/lib/api.ts`, `AuthContext.tsx`):** Frontend stores `freshloop_token` in `localStorage` and sends `Authorization: Bearer ...` instead of relying solely on HttpOnly cookies.
5. **Currency & Locale Defaults:** `Organization.model.ts` defaults to `USD` / `UTC`, `DashboardPage.tsx` and `ReportsPage.tsx` format with `en-US` / `USD` fallback, and `SettingsPage.tsx` lacks `Asia/Kolkata` as default.
6. **Roles & Permissions (`Membership.model.ts`, `auth.ts`):** Missing `receiving` and `compliance` roles, no centralized permissions map, and `/auth/me` does not return a `permissions` map.
7. **Idempotency (`StockMovement.model.ts`):** Missing `idempotencyKey`, `refType`, and `refId` with org-scoped uniqueness constraints.
8. **Error Format (`errorHandler.ts`):** Returns `error: string` instead of `{ success: false, error: { code, message, details?, requestId } }`.
9. **Missing Commercial Modules (Phases 2–5):**
   - **Phase 2 (Daily Operations):** Document storage (`Documents`), `Purchases` (Draft → Confirming → Confirmed/Void), `Receiving Checks`, `Spot-Count`, `Day Close`, enhanced Waste categories/photos, expiry vs best-before vs review date types.
   - **Phase 3 (Intelligence):** Sales import & lines, Supplier Scorecard, Supplier Credit Ledger, Price-Spike Early Warning, Bill Snap OCR, Leak Radar, Today's 3 Moves, Prep Planner, Leftover-to-Tomorrow loop.
   - **Phase 4 (Surplus & Sustainability):** Leftovers, Surplus Router, Community Partner records, Handover workflow, Utility logs, Sustainability dashboard.
   - **Phase 5 (Safety & Advanced):** Cold-Room Guard, Hold-Clock, Frying-Oil Tracker, Compliance Binder, Batch & Recall-Lite, What-If Simulator.
