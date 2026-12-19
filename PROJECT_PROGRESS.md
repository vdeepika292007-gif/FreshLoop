# FreshLoop — Project Implementation Progress

**Product:** FreshLoop — Food Operations Intelligence & Sustainability Platform  
**Status:** Phases 0–5 Implemented & Verified  
**Last Updated:** 2026-12-09  

---

## Completed Phases Summary

### Phase 0 — Security & Foundation Hardening
- **Production Secret Validation:** `backend/src/config/env.ts` rejects missing, short (`< 32` chars), or default/placeholder `JWT_SECRET`, `COOKIE_SECRET`, and `AI_SERVICE_SECRET` when `NODE_ENV=production`.
- **Demo Gating & Naming:** `/api/v1/auth/demo-login` is gated by `ENABLE_DEMO` (defaults to `false` in production) and uses consistent `Green Valley Bistro [Sample Kitchen]` naming with `INR` / `Asia/Kolkata`.
- **Rate Limiting:** `backend/src/middleware/rateLimiters.ts` applies `globalApiLimiter` to `/api/v1`, plus `authLimiter`, `aiLimiter`, `uploadLimiter`, and `reportLimiter`.
- **HttpOnly Cookie Auth:** Removed `localStorage` JWT storage from `frontend/src/lib/api.ts` and `AuthContext.tsx`; browser sessions authenticate via HttpOnly cookies.
- **Permissions & Roles:** Added `receiving` and `compliance` roles and `backend/src/config/permissions.ts` (`getPermissionsForRole`, `requirePermission`), returned in `/auth/me`.
- **Idempotency & Org Scoping:** Added `idempotencyKey`, `refType`, `refId`, and `'return'` movement type on `StockMovement.model.ts` with org-scoped uniqueness and `backend/src/utils/orgScope.ts`.
- **INR Formatting & Recipe Mapping:** Added `frontend/src/lib/format.ts` (`en-IN` INR formatting, `Asia/Kolkata` dates) and removed `estimatedServingCost` from `recipe.routes.ts` (preserving operational ingredient mappings only).

### Phase 1 — Premium UI & Role Foundation
- Extended `frontend/src/components/ui/` with `Select`, `Textarea`, `Modal`, `ConfirmDialog`, `Tabs`, `EmptyState`, `Skeleton`, `PermissionGate`, `StatCard`, and `Toast`.
- Updated `Sidebar.tsx` with grouped, permission-gated navigation (`Overview`, `Operate`, `Reduce Loss`, `Impact`, `Safety`, `Administration`).
- Added a task-oriented Kitchen Shift Home screen for `staff` on `DashboardPage.tsx`.

### Phase 2 — Daily Operations
- **Secure Document Storage:** `backend/src/modules/documents/` (`StorageProvider`, `LocalDiskStorageProvider`, magic-byte verification, SHA-256 hashing, authenticated org-scoped downloads).
- **Purchasing:** `backend/src/modules/purchases/` (`Draft -> Confirming -> Confirmed / Void` state machine, duplicate invoice detection, idempotent batch & movement creation) + `PurchasesPage.tsx`.
- **Receiving Checks:** `backend/src/modules/receiving/` (billed vs received quantity comparison, damaged/quality tracking, resolution statuses) + `ReceivingPage.tsx`.
- **Blind Spot-Count:** `backend/src/modules/spot-counts/` (hides `expectedQty` until physical counts are entered, idempotent `adjust` movements) + `SpotCountPage.tsx`.
- **Day Close:** `backend/src/modules/day-closes/` (1 record per org/branch/date, draft/submitted, prior-day comparison) + `DayClosePage.tsx`.
- **Waste & Expiry Types:** Extended `WasteEvent.model.ts` (`Expiry`, `Plate Leftovers`, `Damaged Delivery`, `photoDocumentId`) and `Batch.model.ts` (`Expiry Date`, `Internal Review Date`).

### Phase 3 — Intelligence & Differentiation
- **Leak Radar & Price-Spike Early Warning:** `backend/src/modules/intelligence/leakRadarService.ts` (median-based price-spike detection with `>= 3` receipts guard, confirmed vs estimated findings, evidence links, neutral non-accusatory language guard, deterministic Node fallback).
- **Today's 3 Moves:** `Recommendation.model.ts` + `movesService.ts` (up to 3 evidence-backed actions, no filler, `open` / `done` / `snoozed` / `dismissed` persistence).
- **Prep Planner:** `prepPlannerService.ts` (same-weekday baselines, festival multiplier, Day Close leftover notes, honest insufficient-data guard).
- **Sales Import, Supplier Scorecard & Credit Ledger:** `backend/src/modules/sales/`, `supplier.routes.ts` (`/scorecards`, `/credits`).
- **Bill Snap OCR:** `ai-service/app/routes/ocr.py` (`/api/v1/ocr/invoice`) + `POST /api/v1/purchases/bill-snap` with graceful fallback to manual entry.
- **UI:** `IntelligencePage.tsx`, `PrepPlannerPage.tsx`, `SuppliersPage.tsx`.

### Phase 4 — Surplus & Sustainability
- **Surplus Router, Partners & Leftovers:** `backend/src/modules/surplus/` (valid state machine `listed -> under_review -> offered -> collected -> closed`, sample community partners, leftovers log) + `SurplusPage.tsx`.
- **Sustainability & Utility Logs:** `backend/src/modules/sustainability/` (electricity, water, LPG, per-cover metrics, no fabricated carbon claims) + `SustainabilityPage.tsx`.

### Phase 5 — Safety & Advanced Operations
- **Cold-Room Guard, Hold-Clock, Frying-Oil Tracker, Compliance Binder, Batch Traceability & What-If Simulator:** `backend/src/modules/safety/` + `SafetyPage.tsx`.
- **Demo Workspace (`Green Valley Bistro [Sample Kitchen]`):** Updated `seedHelper.ts` and `seedDemoData.ts` with INR, `Asia/Kolkata`, 5 role demo accounts, and all 10 planted operational scenarios.

### Community Connect & Multi-Organisation Experience + Live Collection Tracking
- **Two Main Product Pillars:** Redesigned [DashboardPage.tsx](file:///e:/FreshLoop/frontend/src/pages/DashboardPage.tsx) and [Sidebar.tsx](file:///e:/FreshLoop/frontend/src/components/layout/Sidebar.tsx) around **Smart Stock & Inventory** and **Community Connect**, with supporting features grouped cleanly.
- **Collection Operations Centre:** Redesigned [CommunityConnectPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CommunityConnectPage.tsx) with 6 summary cards, **Live Community Collections** cards, and 9-state listing filters.
- **Live Collection Tracking & Privacy-Conscious Location Sharing:** Extended [CommunityRequest.model.ts](file:///e:/FreshLoop/backend/src/modules/community/CommunityRequest.model.ts) and [community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts) with 11+ tracking stages, explicit browser geolocation sharing (`CollectionMap.tsx` + `CollectionTrackingPage.tsx`), Haversine distance, manual stage-update fallback, and automatic stop-sharing on completion/cancellation (stores latest location only).
- **NGO Portal:** Updated [NgoDashboardPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoDashboardPage.tsx), [NgoPickupsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoPickupsPage.tsx), and [NgoHistoryPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoHistoryPage.tsx) with active collection tracking links.

---

## Verified Automated Test & Build Results

| Suite | Command | Passed | Failed | Skipped |
|---|---|---|---|---|
| **Backend Integration & Unit** | `npm --prefix backend test` | **76** | 0 | 0 |
| **Frontend Component Tests** | `npm --prefix frontend test` | **7** | 0 | 0 |
| **Python Flask AI Service** | `pytest ai-service/tests` | **11** | 0 | 0 |
| **Production Build** | `npm run build` (`tsc` + `vite build`) | **Clean** | 0 | 0 |
| **Total Automated Tests** | All 3 Services | **94 / 94** | **0** | **0** |

---

## 2026-12-12 — Phase 0: Audit & Backup Completed
- **Backup:** Created zero-touch Git backup branch `backup/pre-audit-2026-12-12` (`a4f2c82`) preserving all uncommitted local work.
- **Audit:** Created [FRESHLOOP_CURRENT_STATE_AUDIT.md](file:///e:/FreshLoop/FRESHLOOP_CURRENT_STATE_AUDIT.md) with verified inventory, tracker root-cause analysis (demo `availableUntil` expiry & single-listing seed), blind-count partial-reveal finding, and navigation/workflow gaps.
- **Verification:** Re-ran all suites on 2026-12-12: Backend **76/76**, Frontend **7/7**, AI Service **11/11**, `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 1: Critical Bug Fixes, Data Integrity & Architecture Verification Completed
- **Blind Spot-Count Partial Reveal Fixed ([SpotCount.model.ts](file:///e:/FreshLoop/backend/src/modules/spot-counts/SpotCount.model.ts), [spotCount.routes.ts](file:///e:/FreshLoop/backend/src/modules/spot-counts/spotCount.routes.ts), [SpotCountPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SpotCountPage.tsx)):** Added `submitted` status (`draft -> submitted -> confirmed`), `POST /api/v1/spot-counts/:id/submit`, and updated `sanitizeSpotCountForResponse` so `expectedQty` and `varianceQty` stay hidden for ALL items (counted & uncounted) throughout the entire `draft` state until explicitly submitted for review.
- **Demo Listing Expiry Lifecycle Fixed ([seedDemoData.ts](file:///e:/FreshLoop/backend/src/utils/seedDemoData.ts)):** Ensured `ensureGreenValleyDemoWorkspace` always invokes `ensureDemoNgoWorkspace`, and added an idempotent demo-only refresh that re-anchors `Vegetable Pulao & Dal Tadka [Sample]` timestamps when `< 2h` remain (or auto-expired), without creating duplicates or touching real organisations.
- **Community Connect Integrity Guards ([community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts)):** Added `availableUntil: { $gte: now }` to atomic approval reservation (`PATCH /requests/:id/respond`) to block approvals on expired listings, and expanded duplicate active-request check to `ACTIVE_COLLECTION_STATUSES`.
- **Verification (2026-12-12):** Backend **78/78** (+2 new regression tests in `community_connect.test.ts` + expanded blind-count test in `operations_phase2.test.ts`), Frontend **7/7**, AI Service **11/11**, `backend` & `frontend` builds clean (exit code `0`).

## 2026-12-12 — Phase 2: Navigation Simplification & Premium Design System Completed
- **9 Plain-English Collapsible Restaurant Groups ([navigation.ts](file:///e:/FreshLoop/frontend/src/lib/navigation.ts), [Sidebar.tsx](file:///e:/FreshLoop/frontend/src/components/layout/Sidebar.tsx), [NavGroup.tsx](file:///e:/FreshLoop/frontend/src/components/layout/NavGroup.tsx), [NavItem.tsx](file:///e:/FreshLoop/frontend/src/components/layout/NavItem.tsx)):** Organised restaurant navigation into `Home`, `Stock`, `Purchasing`, `Daily Operations`, `Food Recovery`, `Insights`, `Safety`, `Reports`, and `Administration` with plain-English labels (`Count Stock`, `Close the Day`, `Check a Delivery`, `Where Money Leaks`, `Safety Today`) and automatic active-group expansion.
- **Streamlined 6-Item NGO Portal Sidebar ([NgoSidebar.tsx](file:///e:/FreshLoop/frontend/src/components/layout/NgoSidebar.tsx), [NgoHistoryPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoHistoryPage.tsx)):** Consolidated NGO navigation into `Home`, `Food Nearby`, `Requests`, `Pickups`, `History` (with `Collections` and `Distribution Records` tabs), and `Profile`, while preserving `/ngo/notifications` and `/ngo/distributions`.
- **Global Search, Contextual `+ New`, Notification Bell & Breadcrumbs ([Navbar.tsx](file:///e:/FreshLoop/frontend/src/components/layout/Navbar.tsx), [Breadcrumb.tsx](file:///e:/FreshLoop/frontend/src/components/ui/Breadcrumb.tsx), [PageHeader.tsx](file:///e:/FreshLoop/frontend/src/components/ui/PageHeader.tsx), [AppLayout.tsx](file:///e:/FreshLoop/frontend/src/components/layout/AppLayout.tsx), [NgoLayout.tsx](file:///e:/FreshLoop/frontend/src/components/layout/NgoLayout.tsx)):** Added role-aware page/action quick jump, `+ New` quick actions, real alert + community notification bell for both Restaurant and NGO portals, and automatic breadcrumbs on deeper pages.
- **Verification (2026-12-12):** Frontend **13/13** (2 files, +6 new tests in `navigation.test.tsx`), Backend **78/78** (15 files), `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 3: Action-Oriented Dashboard Transformation Completed
- **Branch-Aware & Action-Oriented Metrics API ([dashboard.routes.ts](file:///e:/FreshLoop/backend/src/modules/dashboard/dashboard.routes.ts)):** Extended `GET /api/v1/dashboard/metrics` with optional `?branchId=...` scoping (validating org ownership), real `needsAttention` urgency queue, 4 defined KPIs (`weeklyWasteCost` with prior-7d comparison only when data exists, `portionsRecovered`, `stockAlerts`, `daysClosedThisMonth`), and real-data `setupChecklist`.
- **Action-Oriented Dashboard UI ([DashboardPage.tsx](file:///e:/FreshLoop/frontend/src/pages/DashboardPage.tsx)):** Added personalised greeting, Asia/Kolkata date, branch selector (clears stale data on switch), Day Close status badge, Getting Started Checklist for incomplete setups, 6 role-filtered Quick Actions, Needs Attention (top 5 + View All), Today’s 3 Priorities (`/v1/intelligence/moves`), 4 Performance KPIs (hiding financial ₹ totals from staff without `reports:view`/`purchasing:view`), and collapsible More Insights & Trends.
- **Verification (2026-12-12):** Backend **79/79** (15 files, +1 test in `dashboard_reports.test.ts`), Frontend **17/17** (3 files, +4 tests in `dashboard.test.tsx`), `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 4: Guided Daily Workflows & Operational Experience Completed
- **Shared Workflow Primitives ([WorkflowStepper.tsx](file:///e:/FreshLoop/frontend/src/components/ui/WorkflowStepper.tsx)):** Reusable step indicator for multi-step guided operations.
- **Receiving Stock ([receiving.routes.ts](file:///e:/FreshLoop/backend/src/modules/receiving/receiving.routes.ts), [ReceivingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ReceivingPage.tsx)):** Added backend duplicate-receiving guard per `purchaseId` (`409 Conflict`), Pending Deliveries queue, and a 3-step guided verification flow (`Select Delivery -> Verify Quantities -> Review & Confirm`).
- **Blind Spot-Count ([SpotCountPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SpotCountPage.tsx)):** Integrated `PageHeader` and `WorkflowStepper` (`Enter Physical Counts -> Review Variances -> Confirmed`) with live counted progress while preserving strict `draft` blind-count enforcement.
- **Food Waste Recording ([WasteEventsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/WasteEventsPage.tsx)):** Upgraded to a 3-step guided modal (`Select Item -> Quantity & Reason -> Review & Confirm`) with role-gated cost preview and double-submit protection.
- **Day Close ([dayClose.routes.ts](file:///e:/FreshLoop/backend/src/modules/day-closes/dayClose.routes.ts), [DayClosePage.tsx](file:///e:/FreshLoop/frontend/src/pages/DayClosePage.tsx)):** Added backend duplicate-submission guard on already-`submitted` dates (`409 Conflict`), live operational snapshot, and a 4-step guided close (`Sales & Activity -> Leftovers & Waste -> Exceptions & Notes -> Review & Submit`) with explicit `"Nothing to report"` / `"Not recorded"` choices.
- **Community Connect Surplus Publishing ([CommunityConnectPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CommunityConnectPage.tsx)):** Upgraded the Publish Surplus Food modal to a 3-step guided flow (`Food & Quantity -> Timing & Pickup -> Safety Review & Publish`).
- **Verification (2026-12-12):** Backend **80/80** (15 files, +1 test + Day Close duplicate guard in `operations_phase2.test.ts`), Frontend **21/21** (4 files, +4 tests in `workflows.test.tsx`), `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 5: Community Connect & NGO Portal Transformation Completed
- **Impact Reporting & Over-Distribution Guards ([community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts)):**
  - Extended `GET /api/v1/community/restaurant/impact` to separate `totalPublishedQuantity`, `totalRequestedQuantity`, `totalApprovedQuantity`, `totalCollectedQuantity`, `totalDistributedQuantity`, `fullCollectionsCount`, `partialCollectionsCount`, and `collectionCompletionRatePct`.
  - Added over-distribution validation in `POST /api/v1/community/ngo/distributions` so total logged distribution per request cannot exceed `collectedQuantity`.
  - Added `NGO_VERIFICATION_UPDATED` audit logging in `PATCH /api/v1/community/admin/ngos/:ngoOrgId/verify`.
- **Restaurant & NGO Portal UX ([CommunityConnectPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CommunityConnectPage.tsx), [NgoAvailablePage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoAvailablePage.tsx), [NgoNotificationsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoNotificationsPage.tsx)):** Updated Restaurant Impact tab with published/approved/collected/distributed metrics, upgraded NGO Food Nearby with minimum-quantity filter and `WorkflowStepper` in the Request Food modal, and added clickable navigation targets on NGO notifications.
- **Verification (2026-12-12):** Backend **81/81** (15 files, +1 test in `community_connect.test.ts`), Frontend **24/24** (5 files, +3 tests in `community.test.tsx`), `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 6: Linked Demo Experience & Realistic Business Scenarios Completed
- **Multi-Organisation Demo Ecosystem ([seedDemoData.ts](file:///e:/FreshLoop/backend/src/utils/seedDemoData.ts)):**
  - **Green Valley Bistro [Sample Kitchen]** (`restaurant`, 2 branches `Indiranagar Main` & `Koramangala Express`, 20 Indian ingredients, 26+ batches, 5 role accounts).
  - **Royal Orchid Heritage Hotel [Sample Hotel]** (`hotel`, banquet/buffet inventory, batches, waste, Day Close).
  - **Filter Kaapi & Bakehouse [Sample Cafe]** (`restaurant`, cafe inventory, batches, waste).
  - **Hope Community Kitchen [Sample NGO]** & **Helping Hands Foundation [Sample NGO]** (`verified` NGOs) + **Neighbourhood Food Support Centre [Sample NGO]** (`pending_verification` NGO).
- **13 Linked Community Connect Scenarios:** Seeded real cross-org `CommunityListing`, `CommunityRequest`, `CommunityDistribution`, and `CommunityNotification` records covering 0-request published listing, incoming request awaiting approval, approved & scheduled pickup, `en_route` collection, partial collection + distribution, full collection + distribution, rejected request, expired listing, cancelled listing, and pending-NGO restriction (`403`).
- **Persona-Based Safe Demo Access ([auth.routes.ts](file:///e:/FreshLoop/backend/src/modules/auth/auth.routes.ts), [organization.routes.ts](file:///e:/FreshLoop/backend/src/modules/organizations/organization.routes.ts), [LoginPage.tsx](file:///e:/FreshLoop/frontend/src/pages/LoginPage.tsx)):** Extended `POST /api/v1/auth/demo-login` with `{ persona }` selector (`restaurant_owner`, `restaurant_staff`, `hotel_manager`, `cafe_owner`, `ngo_verified`, `ngo_pending`), gated by `ENABLE_DEMO`, with zero passwords in frontend code.
- **Verification (2026-12-12):** Backend **84/84** (16 files, +3 tests in `linked_demo_phase6.test.ts`), Frontend **24/24** (5 files), AI Service **11/11**, `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 7: Location Tracking Research, Architecture & Implementation Completed
- **Mapping Research & Zero-Cost Architecture ([LOCATION_TRACKING_ARCHITECTURE.md](file:///e:/FreshLoop/docs/LOCATION_TRACKING_ARCHITECTURE.md)):** Compared OpenStreetMap/Leaflet (public tile servers prohibited for production), Google Maps Platform (recurring per-request billing), Mapbox, and FreshLoop’s zero-dependency SVG vector plot + Haversine straight-line distance + OpenStreetMap deep-link (\$0/month, no API keys, no fabricated road routes or ETAs).
- **Backend Privacy, Staleness & Throttling ([community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts)):**
  - Enforced `community:view` / `ngo:browse` permissions on `GET /api/v1/community/collections/:id`.
  - Added auto-expiry for stale location sessions (>30 min -> `isLocationSharingActive: false`, `locationFreshness: 'expired'`) and >10 min `stale` freshness indicator.
  - Added null-island `(0, 0)` & `> 5000m` inaccuracy rejection, 5-second duplicate-update throttling (`throttled: true`), and consent start/stop audit events (`LOCATION_SHARING_STARTED`, `LOCATION_SHARING_STOPPED`) without storing coordinate history.
  - Fixed Mongoose subdocument mutation in `POST /ngo/requests/:id/location/stop`.
- **Frontend Map & Tracker UX ([CollectionMap.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionMap.tsx), [CollectionTrackingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CollectionTrackingPage.tsx)):** Explicitly labelled straight-line distance (`~X.X km straight-line`), added stale warning badge, NGO destination area display, coordinate validation, and 10-second client-side `watchPosition` throttling.
- **Verification (2026-12-12):** Backend **85/85** (16 files, +1 test in `community_connect.test.ts`), Frontend **25/25** (5 files, +1 test in `community.test.tsx`), `backend` & `frontend` production builds clean (exit code `0`).

## 2026-12-12 — Phase 8: Final Quality Assurance & End-to-End Validation Completed
- **QA Audit & Bug Fix ([community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts), [PHASE_8_QA_REPORT.md](file:///e:/FreshLoop/PHASE_8_QA_REPORT.md)):**
  - Hardened `PATCH /api/v1/community/listings/:id`: blocked cancelling `completed` listings (`400`) or listings with active in-transit NGO collections (`409`), cleanly cancelled open requests & stopped location sharing when cancelling pre-transit listings, and blocked re-publishing `completed`/`cancelled`/`expired` listings (`400`).
- **Full Regression & E2E Verification (2026-12-12):**
  - Backend Vitest: **88 / 88 passed** (17 files, +3 tests in [qa_phase8.test.ts](file:///e:/FreshLoop/backend/tests/qa_phase8.test.ts))
  - Frontend Vitest: **25 / 25 passed** (5 files)
  - AI Service Pytest: **11 / 11 passed**
  - Backend (`tsc`) & Frontend (`tsc -b && vite build`) production builds: **Clean (exit code 0)**
  - Live Health Probes: `http://127.0.0.1:4000/api/health` (MongoDB connected) & `http://127.0.0.1:5001/health` (`geminiConfigured: true`).
- **Status:** Phases 0–8 complete and verified. Ready for user review.

## 2026-12-12 — Phase 9: AI Intelligence, Predictive Analytics & Smart Recommendations Completed
- **Smart Operations Intelligence ([smartOpsService.ts](file:///e:/FreshLoop/backend/src/modules/intelligence/smartOpsService.ts), [intelligence.routes.ts](file:///e:/FreshLoop/backend/src/modules/intelligence/intelligence.routes.ts)):** Added `GET /api/v1/intelligence/smart-ops` (supports `?branchId=...`) providing low-stock & run-out predictions, FEFO expiry risks, neutral repeated-adjustment flags, cautious 7-day waste projections (`>= 4` events guard), purchase replenish/hold suggestions, and surplus recovery review candidates with explicit human-safety notices.
- **UI & Dashboard Alignment ([IntelligencePage.tsx](file:///e:/FreshLoop/frontend/src/pages/IntelligencePage.tsx), [DashboardPage.tsx](file:///e:/FreshLoop/frontend/src/pages/DashboardPage.tsx)):** Upgraded Intelligence Center with plain-English tabs (`Today's 3 Priorities`, `Where Money Leaks`, `Stock & Purchasing`, `Waste Prediction`, `Surplus Suggestions`, `Supplier Prices`), branch scope selector, confidence badges, and aligned Dashboard `Today's 3 Priorities` fields with `movesService`.
- **Report & Verification (2026-12-12):** Documented in [PHASE_9_AI_INTELLIGENCE_REPORT.md](file:///e:/FreshLoop/PHASE_9_AI_INTELLIGENCE_REPORT.md). Backend **89/89** (17 files), Frontend **26/26** (6 files), AI Service **11/11**, `backend` & `frontend` builds clean (exit code `0`).
- **Local Manual Testing Readiness (2026-12-12):** Phases 0–9 complete; all 4 local services (MongoDB, Backend `4000`, Frontend `5173`, Flask AI `5001`) and all 6 demo personas verified live. Created [LOCAL_TESTING_GUIDE.md](file:///e:/FreshLoop/LOCAL_TESTING_GUIDE.md).
- **Phase 10 — Inventory UX, Navigation, Live Tracking & Monthly Business Intelligence Completed (2026-12-12):**
  - **Inventory, Batches, Ingredients & Movements:** Added ingredient-name + partial batch/lot search (`batch.routes.ts`), `Depleted`/`Archived` explanations, `+ Add Ingredient` & `Min Stock Level` visibility, 4-term workflow guide, and plain-English Stock Movements + 5 movement type cards.
  - **Navigation Discoverability:** Improved `NavGroup` headers, chevrons, active-group highlighting, and `Ctrl+K` quick-jump search in `Navbar`.
  - **Community Connect Live Tracking & Duplicate Request Fix:** Added connected 11-stage `CollectionTimeline`, `RoutingProvider` abstraction (`routingProvider.ts`), `activeRequest` enrichment on `/ngo/available` with `View Request` UI, and concurrent duplicate-request lock guard.
  - **Monthly Business Performance & PDF Report:** Added `OperatingExpense` model, `monthlyReportService.ts` (no double-counting), `MonthlyPerformancePage.tsx`, and `GET /api/v1/reports/monthly/pdf`.
  - **Verification (2026-12-12):** Documented in [PHASE_10_IMPLEMENTATION_REPORT.md](file:///e:/FreshLoop/PHASE_10_IMPLEMENTATION_REPORT.md). Backend **92/92** (18 files), Frontend **29/29** (7 files), AI Service **11/11**, `backend` & `frontend` production builds clean (exit code `0`).
- **Phase 11 — Manual Testing Findings, Clickable Workflow Cards & Live GPS Collection Tracking Completed (2026-12-15):**
  - **Clickable Workflow Cards ([StockWorkflowCards.tsx](file:///e:/FreshLoop/frontend/src/components/inventory/StockWorkflowCards.tsx), [BatchesPage.tsx](file:///e:/FreshLoop/frontend/src/pages/BatchesPage.tsx), [IngredientsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/IngredientsPage.tsx)):** Converted the 4 static workflow cards (`Add Ingredient`, `Receive Stock Batch`, `Inventory`, `Count Stock`) into full-card accessible buttons with URL query-action support (`?action=add`, `?action=receive`) and debounced ingredient search/filter consistency.
  - **NGO Live GPS Sharing & Status Consistency ([community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts), [CollectionTrackingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CollectionTrackingPage.tsx), [CollectionMap.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionMap.tsx)):** Added `POST /api/v1/community/ngo/requests/:id/location/state` (`denied`/`unavailable`), restaurant notification on `LOCATION_SHARING_STARTED`, `Refresh GPS Now` control, and strict separation of `Stage:` vs `GPS:` status indicators.
  - **Verification (2026-12-15):** Documented in [PHASE_11_IMPLEMENTATION_REPORT.md](file:///e:/FreshLoop/PHASE_11_IMPLEMENTATION_REPORT.md). Backend **93/93** (19 files), Frontend **32/32** (8 files), AI Service **11/11**, `backend` & `frontend` production builds clean (exit code `0`).
- **Phase 11 Demo GPS Tracking Completed (2026-12-15):**
  - **Automatic Simulated Demo GPS ([demoTracking.ts](file:///e:/FreshLoop/backend/src/modules/community/demoTracking.ts), [community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts), [CollectionMap.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionMap.tsx), [CollectionTrackingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CollectionTrackingPage.tsx)):** Added read-only deterministic Indiranagar Bengaluru waypoint simulation for active sample/demo collections (`DEMO GPS — SIMULATED LOCATION`, moving NGO marker, illustrative route trail, simulated distance/ETA, arrival state, and `Restart Simulation`), while keeping real customer workspaces and real GPS records 100% isolated (`demoTracking: null`).
  - **Verification (2026-12-15):** Documented in [PHASE_11_DEMO_GPS_IMPLEMENTATION_REPORT.md](file:///e:/FreshLoop/PHASE_11_DEMO_GPS_IMPLEMENTATION_REPORT.md). Backend **93/93** (19 files), Frontend **33/33** (8 files), `backend` & `frontend` production builds clean (exit code `0`).
- **Consolidated Manual QA Investigation Completed (2026-12-16):**
  - Audited manual testing observations against actual code across Inventory, Suppliers, Monthly Performance PDF, Reports CSV, Waste & Leftovers, Prep Planner, Surplus Router, Community Connect, and NGO Portal.
  - Documented confirmed bugs (off-by-one `STAGE_INDEX` in `CollectionTrackingPage.tsx`, duplicate `auditTrail` stage pushes, missing `X-Organization-Id` in PDF/CSV downloads, `adjust` sign in Batch Detail modal), missing features, UI gaps, and P0→P1→P2 implementation plan in [CONSOLIDATED_MANUAL_QA_FINDINGS.md](file:///e:/FreshLoop/CONSOLIDATED_MANUAL_QA_FINDINGS.md). Stopped for user review before implementation.
