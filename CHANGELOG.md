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

### Fixed
- Fixed `runLocalDevelopment.sh` failing to start Postgres in long worktree paths by disabling the unix socket and connecting over TCP only.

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
- Pinned `pbakaus/impeccable` (`0.1.57` engine + `skill-v4.13.22`) and Linux Chromium in Nix (`nix/impeccable.nix`, `flake.nix`, `nix/cs-ts-env.nix`), plus `docs/PRODUCT.md` and `docs/DESIGN.md`.
- Dedicated `/transactions` ledger page (`TransactionsPage`) with header `+ Add Transaction` button, empty state guiding users to create a budget tracker, and shared `AppShell` transaction sync.
- Domain `GLOSSARY.md` and ADRs (`docs/adr/0001-bottom-dock-navigation-and-overview-header.md`, `docs/adr/0002-transactions-page-and-tracker-modal-boundary.md`).
- Shared Warm Obsidian `Select`, `DatePicker`, `MonthYearPicker`, and `Checkbox` controls with portaled desktop popovers, `< 640px` mobile bottom sheets, keyboard navigation, and capture-phase `Escape` handling.
- Isolated Tailscale Docker sidecar config (`docker-compose.tailscale.yml`, `tailscale/serve.json`) serving HTTPS on port `443` without publishing host ports.

### Changed
- Connected `AppShell`, `StartPage`, `TransactionsPage`, and `MonthlyBudgetsSection` to the backend API using the authenticated user's `currencyCode` formatting.
- Redesigned the active frontend into the Warm Obsidian dark theme with self-hosted `Sora` and `JetBrains Mono` fonts, explicit `Over budget` badges, and accessible modal/dialog transitions while preserving all existing behavior.
- Moved transaction search off `/budgets` onto `/transactions`, restored and polished the Warm Obsidian centered `+` bottom dock (`Budgets`, `Transactions`, `+`, `Recurring`, `Savings`) with concentric pill padding, balanced mobile safe-area padding, a unified Quick Add popover, and `Overview` in the top header, opened global `+ → Add Transaction` in place, moved `+ Add Budget Tracker` into the `Monthly Budgets.` header, added a hover-reveal `View` button beside `Edit` on tracker cards, and kept `[person] [username] [currency]` visible in the header account chip on all screen sizes.
- Updated `runTailscale.sh`, `.env.example`, and `README.md` to run and document the isolated Tailscale sidecar setup.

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
- Updated `runTest.sh` with `--frontend`/`--backend` flags (running all suites by default) and split `.github/workflows/test.yml` into parallel Frontend and Backend test jobs.
- Updated `.gitignore` to ignore `.pgdata/` and per-project build/dependency folders.
- Updated `README.md` with `.env` / `INVITE_CODE` setup and password reset instructions.
- Updated backend C# code and tests to follow Google C# Style Guide typing and naming rules, and documented them in AGENTS.md.
- Moved the Month selector directly below the Budget Tracker selector at the top of AddTransactionModal.
- Sorted monthly budget tracker cards and the quick-add tracker selector chronologically by month.

### Fixed
- Blocked overlapping budget months with inline errors when creating or editing trackers in the frontend.
- Changed budget progress bars to decrease as money is spent, showing remaining budget percentage and over-budget warning state.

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
