# FreshLoop — Current State Audit (Phase 0)

**Audit Date:** 2026-12-12  
**Inspected Directory:** `E:\FreshLoop`  
**Git Branch:** `main` (HEAD at `6d5d98d` — *"Update FreshLoop features and improvements"*)  
**Backup Created:** `backup/pre-audit-2026-12-12` (commit `a4f2c82`, created via temporary index without altering `main` or discarding uncommitted work)

---

## 1. Git & Working-Tree Status

- `main` is at `6d5d98d`, **but** the local workspace contains extensive uncommitted work (modified tracked files + untracked Phase 0–5, Community Connect, NGO Portal, and UI restyle files).
- **Protection Strategy:** All tracked and untracked non-ignored files were snapshotted to `backup/pre-audit-2026-12-12` (`a4f2c82`). No uncommitted work was discarded or reset, and nothing was pushed to GitHub.

---

## 2. Discovered Architecture

| Layer | Stack | Entry Point & Structure |
|---|---|---|
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query | `frontend/src/app/App.tsx` — 28 pages total (public landing/auth, 19 restaurant `/app/*` routes, 8 NGO `/ngo/*` routes, shared `CollectionTrackingPage`). |
| **Main Backend** | Node.js, Express, TypeScript, MongoDB, Mongoose, Zod, JWT, Helmet | `backend/src/app.ts` — 25 domain modules under `backend/src/modules/`, `etag` disabled, `Cache-Control: no-store`, global + sensitive rate limiters. |
| **AI Service** | Python 3.11, Flask | `ai-service/app/__init__.py` — internal-only (`X-Internal-Service-Key`), blueprints: `/health`, `/api/v1/insights`, `/api/v1/ocr`. |

---

## 3. Features Actually Found in Local Code

### Fully Implemented & Verified by Tests
1. **Security & Isolation (`backend/src/config/env.ts`, `middleware/auth.ts`, `config/permissions.ts`, `utils/orgScope.ts`)**
   - Production secret validation fails startup if `JWT_SECRET`, `COOKIE_SECRET`, or `AI_SERVICE_SECRET` are missing, `< 32` chars, or default/placeholder values.
   - `/api/v1/auth/demo-login` is gated by `ENABLE_DEMO` (defaults to `false` in production).
   - HttpOnly cookie authentication (`freshloop_token`) with no `localStorage` JWTs.
   - `requireOrgType(['restaurant', 'hotel'])` in `backend/src/app.ts` blocks NGOs at the router level from all 20 restaurant-only API prefixes (`/ingredients`, `/batches`, `/stock-movements`, `/waste-events`, `/alerts`, `/dashboard`, `/reports`, `/insights`, `/branches`, `/suppliers`, `/recipes`, `/purchases`, `/receiving`, `/spot-counts`, `/day-closes`, `/sales`, `/intelligence`, `/surplus`, `/sustainability`, `/safety`).
   - `StockMovement` idempotency (`idempotencyKey`, `refType`, `refId`).
2. **Core Restaurant Operations (`backend/src/modules/*`)**
   - Ingredients, Batches (FEFO + expiry/best-before/review dates), Stock Movements, Purchases (`Draft -> Confirming -> Confirmed/Void`), Receiving Checks, Blind Spot-Counts, Day Close, Waste Events, Suppliers & Credit Ledger, Secure Document Storage (`DocumentModel`, magic-byte check, SHA-256, org-scoped download).
3. **Intelligence, Safety & Sustainability**
   - Leak Radar + Today's 3 Moves + Price-Spike Warning + Prep Planner + Sales Import + Bill Snap OCR (`ai-service/app/routes/ocr.py` with manual fallback).
   - Cold-Room Guard, Hold-Clock, Frying-Oil Tracker, Compliance Binder, Batch Traceability, What-If Simulator.
   - Surplus Router & Sustainability utility logs.
4. **Community Connect & NGO Portal (`backend/src/modules/community/`, `frontend/src/pages/ngo/`)**
   - Shared `CommunityListing` & `CommunityRequest` models, atomic quantity reservation on restaurant approval, duplicate-request & over-allocation guards, verified-NGO checks, persistent `CommunityNotification`, `CommunityDistribution`, and 8 NGO portal pages.
   - `GET /api/v1/community/restaurant/overview` builds `liveTrackerCards` for all non-terminal published listings (including 0-request listings) with an 11-stage progress tracker (`CommunityConnectPage.tsx`) and live location-sharing endpoints (`CollectionTrackingPage.tsx`).

---

## 4. Live Food Collection Tracker Investigation

- **Current Code Status:** `community.routes.ts` (lines 148–251) and `CommunityConnectPage.tsx` (lines 305–380) **do** include `liveTrackerCards` for published listings even when `requestsCount === 0`.
- **Root Cause Risk Found in Demo Data (`backend/src/utils/seedDemoData.ts`):**
  1. `seedDemoData.ts` only creates **1** active listing (`availableUntil = now + 18h`) and skips re-seeding whenever `existingListings > 0`.
  2. When a user logs in more than 18 hours after initial seeding, `GET /restaurant/overview` (lines 108–111) runs `updateMany({ availableUntil: { $lt: now } }, { $set: { status: 'expired' } })`, expiring that single active demo listing and leaving the tracker empty!
  3. The 4 linked multi-scenario demo listings requested (e.g., *Vegetable Pulao* 30 portions Waiting for NGO, *Sample Hotel Rice & Dal Meals* 40 portions awaiting approval, *Paneer Meal Boxes* 20 portions scheduled, *Sample Cafe Breakfast Packs* 25 portions completed) are not yet seeded with auto-refreshing relative timestamps.

---

## 5. Gaps, Security Notes & UX Improvements Needed

1. **Blind Spot-Count Partial Reveal (`backend/src/modules/spot-counts/spotCount.routes.ts`):**
   - **RESOLVED in Phase 1:** Added `submitted` status (`draft -> submitted -> confirmed`) and `POST /api/v1/spot-counts/:id/submit`. `expectedQty` and `varianceQty` now remain strictly hidden for all items throughout `draft`.
2. **Demo Listing Expiry (`backend/src/utils/seedDemoData.ts`):**
   - **RESOLVED in Phase 1:** `ensureDemoNgoWorkspace` now runs on every demo login/reset and idempotently refreshes the active `[Sample]` listing timestamps without duplicating records or touching real organisations.
3. **Navigation Complexity & Terminology (`Sidebar.tsx`, `NgoSidebar.tsx`):** *(Pending Phase 2)*
   - `Sidebar.tsx` uses 7 non-collapsible groups with technical names (`Spot-Count`, `Day Close`, `Receiving Check`, `Intelligence Center`) rather than the requested 9 collapsible plain-English groups (`Home`, `Stock`, `Purchasing`, `Daily Operations`, `Food Recovery`, `Insights`, `Safety`, `Reports`, `Administration`), breadcrumbs, global notification bell, contextual `+ New` menu, and quick search.
   - `NgoSidebar.tsx` has 8 top-level links instead of a streamlined 6-item nav (`Home`, `Food Nearby`, `Requests`, `Pickups`, `History`, `Profile`) + notification bell.
4. **Dashboard Hierarchy (`DashboardPage.tsx`):** *(Pending Phase 3)*
   - Needs an action-oriented **Needs Attention** queue (~5 items), **Today's 3 Priorities** in plain English, **Quick Actions**, and a **First-Time Setup Checklist** for newly created organisations.
5. **Guided Day Close & Waste/Leftovers (`dayClose.routes.ts`, `DayClosePage.tsx`):** *(Pending Phase 4)*
   - Day Close currently uses free-text fields (`importantLeftovers`, `majorWasteEvents`) rather than explicit `"Happened / Nothing to report / Not recorded"` states and structured leftover routing (`Reuse tomorrow`, `Offer to an NGO` -> draft surplus listing, `Staff meal`, `Discard`).

---

## 6. Verified Test & Build Results (Executed 2026-12-12)

| Suite | Command | Result | Notes |
|---|---|---|---|
| **Backend Vitest** | `npm --prefix backend test` (`BypassSandbox: true` for local MongoDB) | **15 files, 76 / 76 passed** | 0 failed, 0 skipped |
| **Frontend Vitest** | `npm --prefix frontend test` | **1 file, 7 / 7 passed** | 0 failed, 0 skipped |
| **AI Service Pytest** | `pytest ai-service/tests` | **11 / 11 passed** | 0 failed, 0 skipped |
| **Backend Build** | `npm --prefix backend run build` (`tsc`) | **Passed (exit 0)** | Clean |
| **Frontend Build** | `npm --prefix frontend run build` (`tsc -b && vite build`) | **Passed (exit 0)** | Clean |

---

## 7. Recommended Implementation Order

1. **Phase 1 — Architecture & Critical Fixes:** Fix blind-count partial reveal in `spotCount.routes.ts`, ensure demo community timestamps auto-anchor so the Live Food Collection Tracker never goes stale, and verify all listing/request/reservation invariants.
2. **Phase 2 — Navigation & Design System:** Consolidate `Sidebar.tsx` into 9 collapsible plain-English groups, add breadcrumbs, notification bell, `+ New` action, and streamline `NgoSidebar.tsx`.
3. **Phase 3 — Dashboard Transformation:** Add Needs Attention, plain-English Today's 3 Priorities, Quick Actions, and First-Time Setup Checklist.
4. **Phase 4 — Guided Daily Workflows:** Upgrade Guided Spot-Count (5-step flow + tolerance/recount) and Guided Day Close (explicit unknown/nothing-to-report states + leftover routing to surplus draft).
5. **Phase 5 — Community Connect & NGO Portal Polish:** Refine listing-centric tracker tabs (`Active`, `Completed`, `Expired / Cancelled`) and NGO portal clarity.
6. **Phase 6 — Linked Demo Experience:** Seed all 4 connected demo scenarios + declined/expired/cancelled/unverified NGO examples with relative timestamps and verification script.
7. **Phase 7 — Location Tracking Research & Implementation:** Compare map/routing providers & costs for user approval before any paid service.
8. **Phase 8 — Final QA:** Full regression run across all suites, builds, and end-to-end workflows.
