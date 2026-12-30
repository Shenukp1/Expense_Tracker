# Changelog

All notable changes to this project are documented here.
Versioning follows [Semantic Versioning 2.0.0](https://semver.org/).

## Versioning & Changelog Rules

- **MAJOR** (`1.0.0 -> 2.0.0`): breaking API, schema, or behavior change (e.g., removing an endpoint or changing response shapes).
- **MINOR** (`0.1.0 -> 0.2.0`): backwards-compatible new feature (e.g., adding authentication or recurring bills).
- **PATCH** (`0.2.0 -> 0.2.1`): backwards-compatible bug fix or docs/chore update (e.g., fixing rollover rounding).

Rules for entries:
- Write 1 short, plain-English bullet per change.
- Group under `Added`, `Changed`, `Fixed`, or `Removed` — omit unused groups.
- Log work under `## [Unreleased]`; move entries to `## [X.Y.Z] - YYYY-MM-DD` on release.

## [Unreleased]

## [0.6.0] - 2026-12-30

### Added
- Cash-flow overview API (`/api/dashboard/cashflow`) and spending analytics API (`/api/analytics/spending`) with recurring arrears and dynamic signed rollover.
- RFC 4180 CSV service and endpoints (`/api/csv/export`, `/api/csv/preview`, `/api/csv/import`) with formula-injection protection, bank CSV column mapping, and atomic transactional import.
- Overview dashboard page with month switcher, cash-flow summary cards, and responsive Recharts monthly trend and category breakdown charts.
- Settings page with live USD/CAD display currency toggle, category CRUD manager, CSV import/export modal, password change form, and session sign-out actions.
- PostgreSQL backup and restore script (`scripts/backup-db.sh`) with README instructions and unit/integration/Vitest test coverage.
- Subtle `Import / Export CSV` button in the Budgets page header (`StartPage`) that opens `CsvImportExportModal` and refreshes trackers after import.

## [0.5.0] - 2026-12-30

### Added
- Savings goals and contributions API (`/api/savings-goals`) with computed `currentSaved`, clamped `percentComplete`, linked recurring commitment metadata, and strict user isolation.
- Transactional `UpsertOccurrenceContributionAsync` and `DeleteOccurrenceContributionAsync` helpers on `SavingsRepository` for recurring savings integration.
- PostgreSQL integration tests (`SavingsIntegrationTests`) covering goal CRUD, deposit/withdrawal math, helper idempotency, FK nulling on goal delete, and cross-user isolation.
- Savings page (`SavingsPage`), goal and entry modals (`SavingsGoalModal`, `SavingsContributionModal`), API client, TypeScript types, and Vitest tests.
- Wired recurring savings occurrence status transitions to auto-log/remove savings contributions and added a `Savings Goal` selector to `RecurringCommitmentModal`.

## [0.4.0] - 2026-12-30

### Added
- Income streams CRUD API (`/api/income-streams`) with `?month=YYYY-MM` monthly projections across `weekly`, `biweekly`, `monthly`, `annual`, and `one_time` cadences.
- Recurring commitments API (`/api/recurring`) with lazy `recurring_occurrences` materialization, `amount_due` snapshots, dynamic `unpaid`/`paid`/`skipped` arrears multipliers, archiving, and transactional optional `postToBudget` transaction posting.
- Pure `CadenceCalculator` and `ArrearsCalculator` services with unit and PostgreSQL integration tests.
- `RecurringPage` with month switcher, income stream manager, recurring commitment tracker, `2x`/`3x` arrears pills, expandable prior unpaid months, post-to-budget toggle, archive confirmation, and quick-add `?new=1` wiring.

## [0.3.0] - 2026-12-30

### Added
- Dynamic signed rollover calculator (`RolloverCalculator`) carrying surpluses and deficits chronologically across months and gap months when `carryOverFromPrevious` is enabled.
- Tracker and transaction CRUD APIs (`/api/trackers`, `/api/transactions`) with PostgreSQL overlap conflict messages (`409`), deletion/shrink guardrails (`409`), and keyword/category/type/date search filters.
- Unit and PostgreSQL integration tests for rollover calculation, overlap conflicts, guardrails, transaction search, and cross-user isolation.
- Frontend API clients (`trackers.ts`, `categories.ts`), `carryOverFromPrevious` controls, inline tracker deletion confirmation, transaction date/category/notes fields, rollover badges, and `TransactionSearchPanel`.

### Changed
- Connected `AppShell`, `StartPage`, and `MonthlyBudgetsSection` to the backend API using the authenticated user's `currencyCode` formatting.

## [0.2.0] - 2026-12-30

### Added
- PostgreSQL 16 schema baseline (`001_init.sql`) with all 11 tables and embedded DbUp startup migrations.
- Invite-gated auth and account API (`/api/health`, `/api/auth/*`, `/api/account/password`, `/api/account/currency`) with SHA-256 hashed session cookies and user isolation.
- User-scoped categories CRUD API (`/api/categories`) seeded with 8 starter categories on registration.
- Admin CLI command (`reset-password <username> <new-password>`) that updates the password hash and revokes all user sessions.
- Pure-Nix local PostgreSQL lifecycle in `runLocalDevelopment.sh`, `postgresql` in `nix/cs-ts-env.nix`, `postgres:16-alpine` in `docker-compose.yml`, and `.env.example`.
- Backend xUnit + PostgreSQL integration tests (`backend.Tests`), `docker-compose.test.yml`, and frontend Vitest suites.
- Frontend auth flow (`LoginPage`, `RegisterPage`, `AuthContext`), `AppShell` with auth guard and offline banner, 4-tab + quick-add `BottomDock`, placeholder routes, and `react-router-dom` routing.
- Code comment conventions in AGENTS.md (file-purpose headers and IMPORTANT_NOTE callouts).

### Changed
- Updated `runTest.sh` and `.github/workflows/test.yml` to run both frontend and backend Docker test suites.
- Updated `.gitignore` to ignore `.pgdata/` and per-project build/dependency folders.
- Updated `README.md` with `.env` / `INVITE_CODE` setup and password reset instructions.

### Removed
- Removed hardcoded `/api/budget` stub endpoint.

## [0.1.0] - 2026-12-30

### Added
- `docs/ARCHITECTURE.md` with stack overview, 11-table Mermaid ERD, domain invariants, and Phase 1–5 API map.
- `CHANGELOG.md` using Semantic Versioning 2.0.0 and concise changelog rules.
- `AGENTS.md` changelog requirement for PRs and feature changes.

### Changed
- `README.md` links to `CHANGELOG.md` and `docs/ARCHITECTURE.md` instead of duplicating version bullets.

## [0.0.1]

### Added
- Initial boilerplate with C# .NET 8 Minimal API backend and CORS support.
- React 18 TypeScript PWA with Vite, Tailwind CSS, and Workbox service worker.
- Nix flake development shell (`nix develop`) and local/Tailscale scripts.
- Multi-stage Dockerfiles and Docker Compose orchestration.
