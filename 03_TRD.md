# FreshLoop — Technical Requirements Document (TRD)

## 1. System topology
- Frontend dev server: `http://localhost:5173`
- Main API: `http://localhost:4000/api`
- Internal Flask service: `http://127.0.0.1:5001` (bind to loopback for local development)
- MongoDB: configurable URI, local instance initially.
- Only the Node API is exposed to the browser.

## 2. Repository structure
Use a maintainable monorepo:
```text
freshloop/
  frontend/
    src/
      app/ components/ features/ hooks/ lib/ pages/ routes/ styles/
  backend/
    src/
      config/ middleware/ modules/ routes/ services/ utils/ validators/
    tests/
  ai-service/
    app/
      routes/ schemas/ services/
    tests/
    requirements.txt
  docs/
  .env.example
  README.md
  PROJECT_PROGRESS.md
```
Adapt to an existing repository if one already exists; inspect before changing or replacing files.

## 3. Frontend requirements
- React + TypeScript + Vite + Tailwind.
- React Router for routes.
- TanStack Query for server state and cache invalidation.
- React Hook Form + Zod for form handling and schemas.
- Reusable design system: buttons, inputs, selects, dialogs, cards, badges, tables, pagination, skeletons, alerts, toasts, and empty states.
- Feature-based modules; avoid a giant component or one file containing all business logic.
- API client centralizes base URL, credentials, error normalization, and typed responses.
- Route guards improve navigation UX but are not a substitute for backend authorization.

## 4. Node/Express API
- Node.js + Express + TypeScript.
- Modular route/controller/service/repository/validator layers.
- Version routes under `/api/v1`.
- Validate body, params, and query strings at API boundaries.
- Central error handler with safe client messages and structured server logs.
- Authentication middleware establishes a trusted user identity.
- Authorization middleware checks organization membership and role for each resource.
- Apply rate limits to authentication and sensitive endpoints.
- Configure CORS for the exact frontend origin; use secure cookie settings appropriate to deployment.
- Add request IDs and health/readiness endpoints.
- Do not trust organization IDs supplied by the browser without checking membership and ownership.

### Suggested API groups
- `/auth`: signup, login, logout, session/current user, recovery.
- `/organizations`: create, read, update, invite, member roles.
- `/ingredients`: list, create, update, archive.
- `/batches`: list, receive/create, detail.
- `/stock-movements`: list and create supported movement types.
- `/waste-events`: list, create, detail.
- `/alerts`: recorded-date review reminders and preferences.
- `/dashboard`: aggregated metrics.
- `/reports`: filtered summaries and CSV export.
- `/insights`: request and retrieve advisory AI summaries.
- `/health`: liveness/readiness.

## 5. MongoDB data model
Use consistent naming and timestamps. Every organization-owned document must contain `organizationId`.

Suggested collections:
- `users`: normalized email, passwordHash, profile fields, timestamps.
- `organizations`: name, timezone, settings, createdBy, timestamps.
- `memberships`: organizationId, userId, role, status, unique membership index.
- `invitations`: organizationId, normalized email, role, tokenHash, expiry, status.
- `ingredients`: organizationId, name, category, baseUnit, optional supplier/storage notes, archivedAt.
- `inventoryBatches`: organizationId, ingredientId, receivedQuantity, currentQuantity (or derived balance), unit, receivedAt, operatorEnteredDateFields, location, status.
- `stockMovements`: organizationId, batchId, ingredientId, type, quantity, unit, actorId, occurredAt, reason, reference.
- `wasteEvents`: organizationId, batchId, ingredientId, quantity, unit, reason, notes, recordedAt, actorId.
- `auditEvents`: organizationId, actorId, action, entityType, entityId, timestamp, safe metadata.
- `insightRuns`: organizationId, requestedBy, inputWindow, result, limitations, modelVersion, createdAt.

Use compound indexes beginning with `organizationId` for common query patterns. Add unique indexes for normalized user email and membership pairs. Define deletion/archive behavior so historical references remain valid. Use transactions where supported for stock balance and movement consistency; otherwise implement and test an atomic, concurrency-safe strategy.

## 6. Inventory integrity
- The movement ledger is the source of traceability.
- All stock-changing operations must be validated server-side.
- Prevent duplicate submissions with idempotency keys where appropriate.
- Validate quantity > 0 and unit compatibility.
- Ensure a movement cannot affect a batch from another organization.
- Keep corrections auditable.
- Define one canonical rule for computing available quantity and test it against concurrent updates.

## 7. Flask AI service
- Python + Flask app factory and blueprints.
- Internal-only endpoints, schema validation, bounded request size, timeouts, and structured errors.
- No public browser access and no direct MongoDB connection in MVP.
- Node sends only the minimum validated, aggregated feature payload needed.
- Protect internal calls with a secret stored only in backend environment variables; use network restrictions in deployment.
- Return typed JSON with `summary`, `evidence`, `dataWindow`, `limitations`, and `modelVersion`.
- Node validates the response before storing or displaying it.
- Begin with deterministic descriptive analytics; introduce pandas/NumPy for analysis and scikit-learn only when data volume and evaluation justify it.
- Do not train on one organization's data for another organization without explicit, appropriate consent and a documented privacy design.

## 8. Security and privacy
- Hash passwords with Argon2id or bcrypt using a maintained library.
- Prefer secure, HttpOnly, SameSite cookies for browser sessions; use CSRF protection when cookie-authenticated state-changing requests require it.
- Never store secrets in source control or frontend environment variables.
- Validate and normalize all inputs; escape user-generated content on display.
- Restrict file uploads if introduced; uploads are not required for MVP.
- Add authorization tests for every organization-owned resource.
- Avoid logging passwords, cookies, tokens, or unnecessary personal data.

## 9. Testing strategy
- Frontend: unit/component tests for forms, tables, loading/error/empty states, and role-aware navigation.
- Backend: unit and integration tests for validation, authentication, role permissions, organization isolation, stock integrity, waste totals, and exports.
- Flask: pytest for schemas, deterministic analytics, malformed inputs, timeouts, and error responses.
- End-to-end: signup/login, organization setup, receive stock, record use, record waste, dashboard/report verification, and cross-organization denial.
- Add seed data for local demo, clearly separated from production data.

## 10. Configuration and run instructions
- Provide `.env.example` with names and safe placeholders only.
- Validate required environment variables at startup with actionable messages.
- Document setup and run commands for Windows Command Prompt.
- Provide separate commands to start frontend, Node API, and Flask service.
- Include database connection checks and health endpoints.
- Never invent credentials or silently fall back to an in-memory database.
