# FreshLoop — Consolidated Manual QA Findings, Root-Cause Investigation & Implementation Plan

**Date:** 2026-12-16  
**Branch:** `main` (`e6cef51`)  
**Scope:** Investigation of manual QA observations across Inventory, Suppliers, Monthly Performance & Reports, Waste & Leftovers, Prep Planner, Community Connect, Surplus Router, and NGO Portal. No application code or demo data was modified during this investigation.

---

## 1. Confirmed Bugs (Code-Verified Root Causes)

| Priority | Area | Confirmed Root Cause | Evidence |
| :--- | :--- | :--- | :--- |
| **P0** | **Collection Tracker Stage Highlighting & Handover Sync** | `STAGE_INDEX` in `CollectionTrackingPage.tsx` is shifted off-by-one relative to `COLLECTION_JOURNEY_STAGES` in `CollectionTimeline.tsx` (`requested: 2` instead of `3`, `arrived: 7` instead of `8`, `handover_in_progress: 8` instead of `9`, `collected: 9` instead of `10`). This causes `ARRIVED` to highlight Stage 8 (*NGO En Route*), `Handover in Progress` to highlight Stage 9 (*NGO Arrived*), and `collected` (after *Confirm Food Handover*) to leave Stage 10 (*Handover in Progress*) highlighted yellow. | [CollectionTrackingPage.tsx](file:///e:/FreshLoop/frontend/src/pages/CollectionTrackingPage.tsx#L29-L41), [CollectionTimeline.tsx](file:///e:/FreshLoop/frontend/src/components/community/CollectionTimeline.tsx#L3-L17) |
| **P0** | **Duplicate Timeline Events** | `PATCH /api/v1/community/ngo/requests/:id/stage` pushes to `requestDoc.auditTrail` unconditionally without checking whether `requestDoc.status === body.stage`, creating repeated `NGO PREPARING` or `ARRIVED` entries on repeated clicks. | [community.routes.ts](file:///e:/FreshLoop/backend/src/modules/community/community.routes.ts#L1631-L1638) |
| **P1** | **Monthly Performance PDF Download Fails (`Failed to generate PDF report`)** | `handleDownloadPdf` uses raw `fetch('/api/v1/reports/monthly/pdf?...')` without the required `X-Organization-Id` header, so `requireOrgMember` returns `400 Organization context header (X-Organization-Id) is required`. | [MonthlyPerformancePage.tsx](file:///e:/FreshLoop/frontend/src/pages/MonthlyPerformancePage.tsx#L97-L108) |
| **P2** | **ReportsPage Inventory CSV Export Missing Org Header** | `handleDownloadInventoryCSV` calls `window.open('/api/v1/reports/export/inventory.csv')`, which cannot send `X-Organization-Id` and fails `requireOrgMember` with `400`. | [ReportsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ReportsPage.tsx#L38-L40) |
| **P0** | **Batch Detail Ledger Sign for `adjust` Movements** | Batch detail modal renders `{m.type === 'receive' ? '+' : '-'}{m.quantity}`, displaying positive `adjust` (found-stock) movements with a `-` prefix instead of `+`. *(Note: `batch.routes.ts` records `quantity: data.receivedQuantity` on `receive`; the `crab` `12.01` vs `9.01` observation should be checked against that specific MongoDB batch document before concluding a backend receive-delta bug.)* | [BatchesPage.tsx](file:///e:/FreshLoop/frontend/src/pages/BatchesPage.tsx#L867-L869), [batch.routes.ts](file:///e:/FreshLoop/backend/src/modules/batches/batch.routes.ts#L124) |
| **P2** | **Quantity Input `0.01` Spinner Step** | `<Input type="number" step="any" min="0.01" ... />` causes Chromium's native spinner to increment by `0.01` instead of practical kitchen increments (`0.5` / `1`) while keeping decimal input. | [BatchesPage.tsx](file:///e:/FreshLoop/frontend/src/pages/BatchesPage.tsx#L610) |

---

## 2. Missing Features

1. **Prep Planner Full Planning Workflow (P1):** [PrepPlannerPage.tsx](file:///e:/FreshLoop/frontend/src/pages/PrepPlannerPage.tsx) currently renders read-only statistical baselines (`GET /v1/intelligence/prep-planner`). Missing: `PrepPlan` persistence model/endpoints, Add/Select Menu Items, Expected Customer Count input, Editable Suggested Quantities, and Save/View Plan per date/event.
2. **Supplier Address & Edit/Delete UI (P1):** `Supplier.model.ts` and `supplier.routes.ts` lack an `address` field; [SuppliersPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SuppliersPage.tsx) lacks Edit and Delete UI actions.
3. **Leftovers Direct Entry UI (P1):** [SurplusPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SurplusPage.tsx#L170-L190) `Leftovers Log` tab is read-only and has no `+ Record Leftover` modal.
4. **Surplus Router Detailed Food Safety Fields (P1):** [SurplusPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SurplusPage.tsx#L216-L251) `List Surplus Item` modal lacks food description, prep date/time, safe consumption deadline, storage conditions, veg/non-veg classification, allergens, packaging, pickup instructions, and quality notes.
5. **NGO Requests Contextual Actions & Cancellation Reason (P2):** [NgoRequestsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/ngo/NgoRequestsPage.tsx#L65-L76) only provides a bare `Cancel` button (no reason prompt, no `View Details / Track` link).

---

## 3. Existing Functionality That Only Needs Better UI / Wiring

- **Supplier Extra Fields & Update API:** `contactName`, `email`, `leadTimeDays`, `notes`, and `PATCH /api/v1/suppliers/:id` already exist in [supplier.routes.ts](file:///e:/FreshLoop/backend/src/modules/suppliers/supplier.routes.ts) — [SuppliersPage.tsx](file:///e:/FreshLoop/frontend/src/pages/SuppliersPage.tsx) only exposes `name`, `category`, `phone`.
- **Waste & Leftovers Entry & CSV:** `+ Log Food Waste` (3-step modal) and `Export CSV` already exist on [WasteEventsPage.tsx](file:///e:/FreshLoop/frontend/src/pages/WasteEventsPage.tsx#L153-L169); improve button prominence/discoverability and verify CSV output.
- **Reports Print & Structured Exports:** `window.print()` and `/export/inventory.csv` exist; add `fetch` + `X-Organization-Id` download handling, print stylesheet polish, and optional Waste/Purchases CSV exports.

---

## 4. Features Observed Working (Within Tested Scope)

- Add Ingredient, Receive Stock Batch creation, Use Stock deduction, Stock Adjustment, Stock Movements & Alerts page loading.
- Monthly Performance dashboard loading, branch filter, revenue/purchasing/expenses/recovery cards and charts.
- Reports & Exports summary analytics loading; Waste & Leftovers table loading.
- Community Connect dashboard, Demo GPS (`DEMO GPS — SIMULATED LOCATION`) movement & privacy separation, NGO Food Nearby, NGO request cancellation, NGO pickup stage actions, and NGO History & Distribution page loading.

---

## 5. Features Not Yet Verified (Pending Testing)

- Partial collection submission via NGO `Confirm Receipt` form (and whether remaining valid surplus re-opens safely).
- NGO `Record Distribution` form submission & persistence.
- `WasteEventsPage` CSV export output & `AlertsPage` detailed alert actions.
- `crab` (`9.01` vs `12.01`) batch document inspection in MongoDB.
- Remaining modules scheduled for next QA session: NGO Profile, Administration, Settings, Purchasing/Receiving, Day Close, Spot Count, Safety, and Branches.

---

## 6. Proposed Implementation Order (After Approval)

1. **P0 — Data Integrity & Collection Correctness:**
   - Fix `STAGE_INDEX` alignment & `collected` vs `completed` status clarity in `CollectionTrackingPage.tsx` and `CommunityConnectPage.tsx`.
   - Prevent duplicate consecutive stage entries in `PATCH /ngo/requests/:id/stage`.
   - Fix `BatchesPage.tsx` ledger sign for `adjust` movements and verify `crab` batch movement delta in DB.
2. **P1 — Core Workflow Usability:**
   - Fix `MonthlyPerformancePage.tsx` PDF download (`X-Organization-Id` header).
   - Add `address` + full Edit/Delete UI to `SuppliersPage.tsx` & `supplier.routes.ts`.
   - Build `PrepPlan` backend model/API + interactive planning workflow in `PrepPlannerPage.tsx`.
   - Add `+ Record Leftover` modal and detailed food-safety fields to `SurplusPage.tsx`.
3. **P2 — Reporting & Experience Polish:**
   - Fix `ReportsPage.tsx` CSV download (`X-Organization-Id`) + print layout polish.
   - Add `step` / quick-increment UX on quantity inputs while preserving arbitrary decimals.
   - Add `View Details / Track` + cancellation reason modal to `NgoRequestsPage.tsx`.
4. **Verification & Documentation:**
   - Add regression tests for all fixes, run Backend, Frontend & AI test suites + production builds, and verify restaurant/NGO synchronization + partial collection + distribution persistence.

---

## 7. Retained Guardrails & Scope Decisions (Confirmed 2026-12-16)

- **Prep Planner:** Requires a complete interactive planning workflow (add/select menu items, enter expected demand, adjust suggested quantities, generate estimates, and save/view plans).
- **Collection Tracker:** Must correctly synchronize all 11 stages, handover confirmation, and collection completion.
- **Partial Collection:** Must be supported through actual collected quantities with correct status and history — **do not** create a separate partial-collection action if the existing quantity-based workflow handles it correctly.
- **Waste & Leftovers:** Verify the existing `+ Log Food Waste` entry workflow and its discoverability before adding any duplicate feature.
- **GPS Distinction:** Preserve the explicit distinction between simulated Demo GPS (`DEMO GPS — SIMULATED LOCATION`) and real NGO-consented GPS.
- **Hold on Code Changes:** No P0/P1/P2 code edits or demo data modifications will be made until remaining manual testing is completed tomorrow.
