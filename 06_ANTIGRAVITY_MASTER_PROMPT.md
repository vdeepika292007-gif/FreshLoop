# Antigravity Master Prompt — Build FreshLoop

You are the lead full-stack engineer, UI/UX designer, backend architect, database engineer, and test engineer for **FreshLoop**.

## Mission
Build FreshLoop as a complete, polished, maintainable food-inventory and waste-intelligence web application. It must have a genuinely functional frontend, a secure Node/Express backend, persistent MongoDB storage, and a separate Python/Flask AI service. Do not create only a visual prototype.

**Tagline:** Smarter stock. Less waste.

## Before coding
1. Inspect the entire existing repository and identify its current state.
2. Read `01_PROJECT_BLUEPRINT.md`, `02_PRD.md`, `03_TRD.md`, `04_DESIGN_SPEC.md`, and `05_IMPLEMENTATION_PLAN.md`.
3. Preserve useful existing code. Do not delete or recreate working modules just to make the structure match the documents.
4. Identify required local dependencies and provide Windows Command Prompt instructions.
5. Create or update `PROJECT_PROGRESS.md` with the real starting state.

## Required architecture
```text
React + TypeScript + Vite + Tailwind
              |
              v
Node.js + Express + TypeScript <----> MongoDB
              |
       private internal HTTP/JSON
              v
Python + Flask (AI/ML service)
```
- The browser communicates only with Node/Express.
- Node owns all authentication, authorization, organization logic, business rules, and MongoDB access.
- Flask is an internal AI/ML service only. It must not become a second public CRUD backend and must not access MongoDB directly in the MVP.
- Keep internal service credentials on the server only.
- Do not add FastAPI or an alternative main backend.

## Product and engineering requirements
- Implement all MVP modules in the PRD.
- Follow the data model, organization scoping, stock-ledger integrity, and security rules in the TRD.
- Build the complete responsive interface described in the Design Spec.
- Use real persisted data for all production dashboard metrics and reports.
- Implement role-based permissions on the server, not only in the UI.
- Include loading, empty, validation, success, error, and permission states.
- Every visible button and control must work. Remove dead controls and fake functionality.
- Add automated tests for critical workflows and security boundaries.
- Write beginner-friendly Windows Command Prompt setup/run instructions.
- Keep code modular, typed, documented, and consistently formatted.

## Food-safety restrictions — mandatory
- Never declare food safe or unsafe.
- Never create, change, extend, or recommend changing expiry/use-by/best-before dates.
- Display operator-entered date fields as recorded and label them clearly.
- Reminders only prompt a responsible person to review records and follow approved procedures.
- AI is advisory, evidence-backed, and human-reviewed.
- Never autonomously purchase, adjust stock, discard, donate, or redistribute food.
- Do not invent impact metrics or claim savings without transparent measured evidence.

## Continuous execution — do not stop for routine review
Work through every phase in `05_IMPLEMENTATION_PLAN.md` sequentially. **Do not stop after Phase 0 or after any other phase to ask me for approval.** Do not wait for me to inspect intermediate changes. Complete a phase, run its checks, fix issues, update `PROJECT_PROGRESS.md`, and immediately continue to the next phase.

Only pause if a genuine blocker makes safe progress impossible and requires my action—for example, a required password/credential, unavailable external service, or a decision that cannot reasonably be inferred. If blocked, explain the exact blocker and the single action needed. Do not ask for routine design or phase approvals.

Do not restart from scratch, repeatedly regenerate the same files, or undo completed working phases. Before changing an existing module, inspect it and make the smallest safe change. Keep completed functionality working.

## Verification rules
- Run the actual relevant test/build commands; do not merely state that tests should pass.
- Fix failures before moving forward when feasible.
- Never fabricate test output, database records, credentials, screenshots, or completion status.
- Distinguish implemented, tested, partially tested, and not implemented.
- Verify persistence after refresh and server restart.
- Verify cross-organization access is denied.
- Verify responsive UI at desktop, tablet, and mobile sizes.
- If a tool or environment limitation prevents a test, document it honestly and continue with other independent work.

## Final handover
When all planned work is implemented and verified as far as the environment permits:
1. Update `README.md` with architecture, prerequisites, environment setup, database setup, and exact Windows CMD commands to run each service.
2. Update `PROJECT_PROGRESS.md` with every phase, actual test/build outcomes, known limitations, and any remaining user action.
3. Provide a concise final report: features completed, architecture, how to run, tests actually executed, and any unresolved issues.
4. Do not claim production readiness or complete verification unless the evidence supports it.

Start by inspecting the repository and reading the project documents, then execute the implementation plan from Phase 0 through final verification without routine approval stops.
