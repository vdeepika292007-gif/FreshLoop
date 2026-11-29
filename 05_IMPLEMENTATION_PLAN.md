# FreshLoop — Implementation Plan

## Delivery rule
Implement all phases in sequence without stopping for routine user review or approval. After each phase: run the relevant tests, fix failures, update `PROJECT_PROGRESS.md`, and continue. Do not repeatedly recreate the project or rewrite completed working modules. Inspect the existing code first and preserve working functionality. Pause only for a genuine blocker requiring user input or an external credential/service that cannot be safely supplied by the agent.

## Phase 0 — Repository and development foundation
- Inspect existing files and preserve useful work.
- Create/confirm the monorepo structure.
- Configure TypeScript, linting, formatting, environment validation, and scripts.
- Create frontend, Node API, and Flask service skeletons with health checks.
- Add `.env.example`, README setup steps, and `PROJECT_PROGRESS.md`.
- Verify all three services start and communicate as designed.

## Phase 1 — Authentication and organizations
- Implement signup, login, logout, session handling, and account recovery foundation.
- Implement organization creation, membership, invitations, and roles.
- Add route protection and server-side authorization.
- Test organization isolation and unauthorized access.

## Phase 2 — Ingredient catalogue
- Implement ingredient CRUD/archive, search, filters, and pagination.
- Add reusable frontend forms, tables, empty/loading/error states.
- Test validation, role permissions, and organization scoping.

## Phase 3 — Inventory batches and movement ledger
- Implement receiving stock and batch management.
- Implement usage and adjustment movements with audit history.
- Enforce quantity/unit rules and concurrency-safe balance updates.
- Test duplicate requests, invalid movements, and stock integrity.

## Phase 4 — Waste logging and recorded-date review
- Implement waste-event capture and history.
- Implement reminders from operator-entered date fields and organization-configured review windows.
- Ensure no AI-generated or modified food dates and no food-safety verdicts.
- Test filters, totals, and alert behavior.

## Phase 5 — Dashboard, reports, and exports
- Implement database-backed dashboard metrics.
- Add date-range filters, chart/table views, and CSV exports.
- Validate all totals against source records and test organization boundaries.

## Phase 6 — Flask learning and AI integration
- Build Flask app factory, blueprints, schemas, error handling, logging, and pytest coverage.
- Begin with deterministic descriptive analytics.
- Integrate Node-to-Flask private requests with timeout, authentication, payload minimization, and response validation.
- Add advisory insights with evidence, data window, limitations, and model version.
- Add pandas/NumPy where they materially help; introduce scikit-learn only with adequate data and evaluation.
- Test malformed requests, service outage, timeouts, and misleading/insufficient-data cases.

## Phase 7 — UX polish, security, and reliability
- Complete responsive behavior and accessibility review.
- Review every button, route, form, table, chart, and status state.
- Perform security review of auth, cookies, CSRF, rate limits, validation, authorization, logs, and secrets.
- Add integration and end-to-end tests.
- Fix critical and high-priority issues before release.

## Phase 8 — Final verification and handover
- Run all test suites and production builds.
- Verify clean setup using documented Windows Command Prompt steps.
- Confirm data persistence after refresh and restart.
- Verify organization isolation and role permissions.
- Create a final manual acceptance checklist and honest known-limitations section.
- Update README and `PROJECT_PROGRESS.md` with actual completed work, commands run, test outcomes, and any remaining blockers.
- Deliver a concise final report. Do not claim completion for unimplemented or unverified features.

## Progress log format
Keep `PROJECT_PROGRESS.md` current with:
- Current phase and status.
- Completed files/modules.
- Commands actually run.
- Test names and actual results.
- Known issues/blockers.
- Next planned task.
