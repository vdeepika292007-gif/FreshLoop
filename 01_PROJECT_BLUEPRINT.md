# FreshLoop — Project Blueprint

## 1. Product vision
**FreshLoop** is an intelligent food-inventory and waste-intelligence platform for restaurants, supermarkets, hostels, college canteens, and other food-service operators.

It helps teams understand what food they have, where it is stored, what is approaching its recorded date, what is being wasted, and what operational patterns may be improved. It combines a polished business dashboard, reliable inventory workflows, traceable records, and carefully bounded AI-assisted insights.

**Product principle:** make food operations more visible and better informed; keep important food-handling decisions with responsible people.

## 2. Users and roles
- **Platform administrator:** manages platform-level configuration and support access.
- **Organization owner/admin:** manages one organization, members, roles, and settings.
- **Manager:** manages ingredients, batches, stock movements, waste records, and reports.
- **Staff:** performs permitted day-to-day inventory and waste-recording tasks.
- **Viewer:** read-only access to permitted dashboards and reports.

An organization must never be able to access another organization's records.

## 3. Core product modules
1. Public landing page and authentication.
2. Organization onboarding and member/role management.
3. Ingredient catalogue with units, categories, suppliers (optional), and storage notes.
4. Inventory batches with quantity, location, received date, and operator-entered date fields.
5. Append-only stock movement history: receive, use, adjust, transfer (if supported), and waste.
6. Waste-event recording with reason, quantity, unit, date, and optional notes.
7. Recorded-date alerts and review queues.
8. Dashboard, filters, trends, and downloadable reports.
9. Advisory AI insights based on permitted, validated operational data.
10. Audit trail, settings, and operational safeguards.

## 4. Architecture
```text
React + TypeScript + Vite + Tailwind
              |
              v
Node.js + Express + TypeScript  <---->  MongoDB
       Main application API
              |
       private internal HTTP/JSON
              v
          Python + Flask
          AI/ML service
              |
      pandas / NumPy / scikit-learn
```

### Ownership boundaries
- **React:** presentation, navigation, forms, charts, client-side validation for usability.
- **Node/Express:** the only public application API; authentication, authorization, business rules, validation, audit events, reporting, and all MongoDB access.
- **MongoDB:** persistent application data with indexes, validation, and organization-scoped queries.
- **Flask:** internal AI/ML endpoints only. It does not handle user login, public CRUD, or direct MongoDB access in the MVP.
- **Browser:** must never call Flask directly or receive its internal service token.

## 5. Technology choices
- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide icons.
- Main backend: Node.js, Express, TypeScript, Zod, structured logging, secure cookie/session approach or carefully implemented JWT strategy.
- Database: MongoDB with Mongoose or the official MongoDB driver; choose one and use it consistently.
- AI service: Python, Flask, Pydantic or equivalent schema validation, pytest; pandas/NumPy for data preparation; scikit-learn only when enough suitable data exists.
- Tests: Vitest/React Testing Library, Supertest, pytest, and end-to-end browser tests.
- Tooling: ESLint, Prettier, environment validation, Git, `.env.example`.

## 6. Non-negotiable food-safety boundaries
- Never use AI to declare food safe or unsafe.
- Never generate, alter, extend, or recommend changing expiry, use-by, best-before, or other date labels.
- Dates are entered or confirmed by responsible operators and shown as recorded.
- Alerts are reminders to review records and follow the organization's approved procedures; they are not safety certification.
- AI outputs are advisory, explain their basis, show uncertainty/limitations, and require human review.
- No automatic purchasing, disposal, donation, redistribution, or stock changes.
- Do not claim money, food, or emissions saved unless supported by transparent, measured calculations and clearly stated assumptions.

## 7. Delivery standard
Build in phases, but **do not stop for routine user approval between phases**. Complete each phase, run its checks, fix failures, update `PROJECT_PROGRESS.md`, and proceed automatically. Stop only when a genuinely required user action or external dependency prevents safe progress (for example, missing credentials or an unavailable database), and explain exactly what is needed. Never claim a test passed unless it was actually run.

## 8. Definition of done
- The app starts using documented Windows Command Prompt steps.
- Authentication, role permissions, and organization isolation are tested.
- Main workflows persist correctly after refresh/restart.
- Forms have loading, empty, success, validation, and error states.
- Responsive UI works on desktop, tablet, and mobile.
- API and AI service failures are handled gracefully.
- Automated tests and a final manual acceptance checklist are documented.
- No fake metrics, placeholder buttons presented as working, or misleading AI claims.
