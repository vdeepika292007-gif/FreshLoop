# FreshLoop — Phase 10 Implementation Report
## Inventory UX, Navigation, Community Connect Live Tracking & Monthly Business Intelligence

**Date:** 2026-12-12  
**Branch:** `main`  
**Base Checkpoint:** `8569fe9`  

---

## 1. Features Implemented
- **Smart Inventory & Batch Search:** Case-insensitive search across ingredient names, partial ingredient names, batch numbers, and delivery lot references, scoped strictly to the active organisation.
- **Inventory & Batch Clarity:** Added plain-English tooltips and inline explanations for **Depleted** vs **Archived**, a 4-term workflow helper (`Add Ingredient`, `Receive Stock Batch`, `Inventory`, `Count Stock`), and a prominent `+ Add Ingredient` action + `Min Stock Level` column on the Ingredients page while preserving Receive Stock Batch.
- **Stock Movements & Stock Alerts Clarity:** Added a plain-English header explanation, all 5 movement type cards (`Receive`, `Use`, `Waste`, `Adjust`, `Transfer`), and a clear distinction + cross-links between historical Stock Movements and operational Stock Alerts.
- **Navigation Discoverability:** Upgraded `NavGroup` with larger clickable headers, visible expand/collapse chevrons, item counts, active-group highlighting, and indented expanded rails; upgraded `Navbar` quick-jump search with `Ctrl+K` shortcut and mobile search toggle.
- **Swiggy-Like Live Collection Experience:** Replaced the 11 separate tracker boxes with a responsive connected `CollectionTimeline` component, added a provider-independent `RoutingProvider` abstraction (`none` default or configurable `osrm` via `ROUTING_PROVIDER` + `OSRM_BASE_URL`), approaching indicators, honest `Route/ETA unavailable` fallback, handover/partial-collection breakdown, and 10-second live polling.
- **Duplicate NGO Food Request Fix:** Enriched `GET /api/v1/community/ngo/available` with `activeRequest` for the current NGO, replaced the duplicate request button with `View Request` linking directly to the collection/pickup details, and added an in-flight `(listingId, ngoOrgId)` lock guard on `POST /api/v1/community/ngo/requests`.
- **Monthly Business Performance & Financial Intelligence:** Added `/app/reports/monthly`, `OperatingExpense` model, non-double-counting monthly aggregation (`SalesRecord` with `DayClose` fallback, confirmed `Purchase` totals, `OperatingExpense`, waste memo, active inventory valuation, community recovery impact, month-over-month charts, explainable recommendations), and a downloadable PDF report (`GET /api/v1/reports/monthly/pdf`).

---

## 2. Files Created & Modified

### Created
- [backend/src/modules/community/routingProvider.ts](file:///e:/FreshLoop/backend/src/modules/community/routingProvider.ts)
- [backend/src/modules/reports/OperatingExpense.model.ts](file:///e:/FreshLoop/backend/src/modules/reports/OperatingExpense.model.ts)
- [backend/src/modules/reports/pdfBuilder.ts](file:///e:/FreshLoop/backend/src/modules/reports/pdfBuilder.ts)
- [backend/src/modules/reports/monthlyReportService.ts](file:///e:/FreshLoop/backend/src/modules/reports/monthlyReportService.ts)
- [backend/tests/phase10_improvements.test.ts](file:///e:/FreshLoop/backend/tests/phase10_improvements.test.ts)
- [frontend/src/components/community/CollectionTimeline.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionTimeline.tsx)
- [frontend/src/pages/MonthlyPerformancePage.tsx](file:///e:/FreshLoop/frontend/src/pages/MonthlyPerformancePage.tsx)
- [frontend/src/test/phase10.test.tsx](file:///e:/FreshLoop/frontend/src/test/phase10.test.tsx)
- [PHASE_10_IMPLEMENTATION_REPORT.md](file:///e:/FreshLoop/PHASE_10_IMPLEMENTATION_REPORT.md)

### Modified
- [backend/src/modules/batches/batch.routes.ts](file:///e:/FreshLoop/backend/src/modules/batches/batch.routes.ts)
- [backend/src/modules/community/community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts)
- [backend/src/modules/reports/reports.routes.ts](file:///e:/FreshLoop/backend/src/modules/reports/reports.routes.ts)
- [frontend/src/app/App.tsx](file:///e:/FreshLoop/frontend/src/app/App.tsx)
- [frontend/src/lib/navigation.ts](file:///e:/FreshLoop/frontend/src/lib/navigation.ts)
- [frontend/src/components/layout/NavGroup.tsx](file:///e:/FreshLoop/frontend/src/components/layout/NavGroup.tsx)
- [frontend/src/components/layout/Navbar.tsx](file:///e:/FreshLoop/frontend/src/components/layout/Navbar.tsx)
- [frontend/src/components/community/CollectionMap.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionMap.tsx)
- [frontend/src/pages/BatchesPage.tsx](file:///e:/FreshLoop/frontend/src/pages/BatchesPage.tsx)
- [frontend/src/pages/IngredientsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/IngredientsPage.tsx)
- [frontend/src/pages/StockMovementsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/StockMovementsPage.tsx)
- [frontend/src/pages/AlertsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/AlertsPage.tsx)
- [frontend/src/pages/CommunityConnectPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CommunityConnectPage.tsx)
- [frontend/src/pages/CollectionTrackingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CollectionTrackingPage.tsx)
- [frontend/src/pages/ngo/NgoAvailablePage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoAvailablePage.tsx)
- [PROJECT_PROGRESS.md](file:///e:/FreshLoop/PROJECT_PROGRESS.md)

---

## 3. Backend Changes
- `GET /api/v1/batches` now resolves matching `Ingredient` IDs in the same organisation so `search` matches ingredient names, partial names, batch numbers, and delivery references.
- `GET /api/v1/community/ngo/available` attaches `activeRequest` for active NGO requests on each listing.
- `POST /api/v1/community/ngo/requests` uses an in-flight `(listingId, ngoOrgId)` lock guard alongside the existing `findOne` active-status check.
- `GET /api/v1/community/collections/:id` attaches `routeInfo` from `getRouteEstimate`.
- Added `GET /api/v1/reports/monthly`, `POST /api/v1/reports/monthly/expenses`, `DELETE /api/v1/reports/monthly/expenses/:id`, and `GET /api/v1/reports/monthly/pdf` with `reports:view` / `reports:export` / manager+ role guards.

## 4. Frontend Changes
- Added connected 11-stage `CollectionTimeline` across `CommunityConnectPage` and `CollectionTrackingPage`.
- Updated `CollectionMap` with approaching status, `routeInfo` ETA/fallback display, and clearer sharing-state badges.
- Updated `NgoAvailablePage` to display active request status and `View Request` link instead of a duplicate request form.
- Added `MonthlyPerformancePage` with month/branch selectors, KPI cards, month-over-month chart, supplier spend table, operating expense entry modal, waste/inventory/recovery panels, explainable insights, and PDF download.

## 5. Database / Schema Changes
- Added `OperatingExpense` collection (`organizationId`, `branchId`, `month` `YYYY-MM`, `category`, `description`, `amount`, `recordedBy`) indexed by `{ organizationId: 1, month: 1, branchId: 1 }`. No destructive migrations were performed; existing demo data was preserved untouched.

## 6. Routing Provider Configuration & Limitations
- Configured via `ROUTING_PROVIDER` (`none` by default) and `OSRM_BASE_URL`.
- **Limitation:** No public demo routing endpoint is hardcoded, and live traffic is not included (`trafficAware: false`). When `ROUTING_PROVIDER=none`, the UI honestly displays `"Route/ETA unavailable"` alongside straight-line Haversine distance.

## 7. Location Privacy & Security Behavior
- Only the NGO participant can start or stop browser geolocation sharing (`POST /v1/community/ngo/requests/:id/location` and `/location/stop`).
- Location visibility is restricted to the restaurant and NGO participants of that collection (`GET /v1/community/collections/:id`).
- Stale (>10m) and expired (>30m) sessions, 5s server throttling, null-island/low-accuracy rejection, and automatic stop on completion/cancellation remain enforced.

## 8. Financial Calculation Methodology
- **Revenue:** Sums `SalesRecord.revenue` per date (`Asia/Kolkata`) and falls back to `DayClose.salesTotal` only on dates without itemized sales records.
- **Expenses:** Sums confirmed `Purchase.total` + logged `OperatingExpense.amount`. Recorded `WasteEvent.estimatedCost` is displayed as an operational loss indicator and is **never** double-counted as a second expense.
- **Operating Result:** Labeled **Estimated Operating Result** (`Revenue - Total Recorded Expenses`), with explicit `missingInformation` notices when revenue, purchases, or operating expenses are absent or the month is still in progress.

## 9. PDF Report Details
- Generated server-side via zero-dependency `pdfBuilder.ts` (`%PDF-1.4`) at `GET /api/v1/reports/monthly/pdf` (requires `reports:export`).
- Includes organisation name, branch name, reporting month, IST generation timestamp, executive financial overview, supplier breakdown, waste & inventory valuation, community food recovery impact, explainable recommendations, and accounting/data-quality disclaimers.

## 10. Verified Test & Production Build Results
| Suite / Check | Command | Result |
|---|---|---|
| **Backend Tests** | `npm --prefix backend test` | **92 / 92 passed** (18 files, +3 new tests in `phase10_improvements.test.ts`) |
| **Frontend Tests** | `npm --prefix frontend test` | **29 / 29 passed** (7 files, +3 new tests in `phase10.test.tsx`) |
| **AI Service Tests** | `pytest ai-service/tests` | **11 / 11 passed** (3 files) |
| **Backend Build** | `npm --prefix backend run build` | **Clean** (`tsc`, exit code `0`) |
| **Frontend Build** | `npm --prefix frontend run build` | **Clean** (`tsc -b && vite build`, exit code `0`) |

## 11. Known Limitations
- Automated headless browser screenshots were not captured in this environment (`DevToolsActivePort` inactive).
- Road routing & ETA require configuring a self-hosted/approved `OSRM_BASE_URL` with `ROUTING_PROVIDER=osrm`; otherwise straight-line distance is shown with an explicit unavailable notice.

## 12. Manual Testing Instructions
1. Open `http://localhost:5173/login` and sign in as **Green Valley Bistro — Restaurant Owner**.
2. Test **Inventory & Batches**: search `Rice`, `Cor`, or a batch code; hover/click `Depleted` and `Archived` status pills.
3. Test **Ingredients** & **Stock Movements**: verify `+ Add Ingredient`, `Min Stock Level`, and the 5 movement type cards.
4. Test **Reports -> Monthly Performance**: select the current month, add an operating expense, review month-over-month charts/insights, and click **Download PDF Report**.
5. Switch to **Hope Community Kitchen** (`ngo_verified`): open **Food Nearby**, verify existing active requests show **View Request** instead of a duplicate form, and open **Live Tracking** to inspect the connected 11-stage timeline and map.
