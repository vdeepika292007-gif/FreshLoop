# FreshLoop — Product Requirements Document (PRD)

## 1. Problem
Food-service teams often track stock and waste using scattered spreadsheets, paper logs, or disconnected tools. This makes it difficult to maintain a shared view of inventory batches, trace stock changes, identify recurring waste patterns, and review important recorded dates.

## 2. Product goal
Provide a dependable, easy-to-use platform that centralizes food inventory and waste records, then turns those records into understandable operational summaries and cautious advisory insights.

## 3. Target organizations
- Restaurants, cafés, and catering teams.
- Supermarkets and small grocery operators.
- Hostels, colleges, and institutional canteens.
- Other small and medium food-service operations.

## 4. MVP requirements

### 4.1 Accounts and organizations
- Sign up, sign in, sign out, and account recovery flow.
- Create or join an organization through a controlled invitation flow.
- Support owner/admin, manager, staff, and viewer permissions.
- Enforce organization isolation on every protected API request.
- Provide profile and organization settings.

### 4.2 Ingredient catalogue
- Create, view, edit, archive, and search ingredients.
- Store name, category, base unit, optional supplier, and optional storage notes.
- Prevent invalid units and malformed values.
- Archived ingredients remain available in historical records.

### 4.3 Inventory batches
- Record each received batch separately.
- Store ingredient, quantity, unit, received date, location, operator-entered date fields, and notes.
- Show available quantity and batch history.
- Record stock changes through a movement ledger rather than silently overwriting history.
- Prevent negative stock unless an explicitly documented adjustment workflow allows it.

### 4.4 Stock movement ledger
- Record receiving, usage, adjustment, and waste movements.
- Store actor, timestamp, quantity, unit, reason/reference, and related batch.
- Corrections should create traceable compensating entries; do not erase audit history.

### 4.5 Waste logging
- Record ingredient/batch, quantity, unit, date/time, reason category, and optional notes.
- Support filters by date, category, ingredient, and location.
- Show waste summaries using clearly labelled quantities and periods.

### 4.6 Recorded-date review
- Display operator-entered dates exactly as stored, with clear labels.
- Provide configurable reminder windows based on organization policy.
- Make clear that reminders are prompts to review records and follow approved procedures, not food-safety determinations.
- Do not calculate or suggest new expiry/use-by/best-before dates.

### 4.7 Dashboard and reports
- Show real totals derived from database records: current recorded stock, recent movements, waste totals, and review reminders.
- Provide date-range and category filters.
- Include understandable charts with labels, units, and time periods.
- Allow CSV export of authorized records.
- Clearly distinguish zero from unavailable or not-yet-loaded data.

### 4.8 Advisory insights
- Offer summaries such as frequently recorded waste categories, recurring high-waste ingredients, and changes across selected periods.
- Explain the data window and evidence behind each insight.
- Show limitations when data is sparse or incomplete.
- Never present an AI guess as a verified fact or operational instruction.

## 5. UX requirements
- Premium, modern, calm business-product design.
- Clear sidebar navigation on desktop and accessible mobile navigation.
- Consistent typography, spacing, color tokens, icons, tables, forms, and charts.
- Useful empty states that guide first-time setup.
- Search, sorting, filtering, pagination, and confirmation for destructive actions.
- Accessible labels, keyboard navigation, visible focus states, and sufficient contrast.
- Every visible control must work or be clearly marked as unavailable in the MVP.

## 6. Quality requirements
- Security: password hashing, secure sessions/cookies, input validation, rate limiting, safe error messages, and least-privilege authorization.
- Reliability: database indexes, consistent stock calculations, transaction/atomicity strategy where needed, and graceful error handling.
- Performance: pagination and server-side filtering for large lists; avoid loading entire collections into the browser.
- Maintainability: modular code, shared types/contracts where practical, clear README, and progress log.
- Privacy: collect only necessary data; do not log passwords, tokens, or sensitive session material.

## 7. Out of scope for MVP
- Automatic food-safety decisions.
- Automatic expiry-date prediction or date modification.
- Automatic purchase orders or disposal/redistribution actions.
- Public marketplace or recipient matching.
- Payment processing, accounting integrations, IoT sensors, and multi-branch enterprise workflows unless added after MVP validation.

## 8. Acceptance criteria
A user with the correct role can sign in, create an organization, add ingredients, receive stock into batches, record usage and waste, review recorded-date reminders, and view accurate dashboard/report data. A second organization cannot access the first organization's data. Records persist after refresh and server restart. Automated tests cover the critical workflows and permission boundaries.
