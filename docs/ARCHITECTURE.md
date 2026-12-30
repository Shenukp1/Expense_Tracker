# Architecture

Budget Tracker is a private homelab Progressive Web App (PWA) served over Tailscale.

## Stack

- **Backend**: C# .NET 8 Minimal API, Dapper, Npgsql, DbUp (embedded SQL migrations)
- **Database**: PostgreSQL 16
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, `react-router-dom`, Recharts, Workbox PWA
- **Deployment**: Docker Compose behind `frontend/nginx.conf`, which serves the SPA and proxies `/api/` to `http://backend:8080` so the app and API share one Tailscale HTTPS origin.

## Database Schema (ERD)

All 11 tables use `uuid` primary keys. Explicit `ON DELETE` rules and composite keys are summarized underneath the diagram.

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ categories : "owns"
    users ||--o{ monthly_budget_trackers : "owns"
    users ||--o{ month_allocations : "owns"
    users ||--o{ transactions : "owns"
    users ||--o{ income_streams : "owns"
    users ||--o{ savings_goals : "owns"
    users ||--o{ recurring_commitments : "owns"
    users ||--o{ recurring_occurrences : "owns"
    users ||--o{ savings_contributions : "owns"

    monthly_budget_trackers ||--o{ month_allocations : "contains"
    month_allocations ||--o{ transactions : "bounds"
    categories o|--o{ transactions : "tags"
    categories o|--o{ recurring_commitments : "tags"
    savings_goals o|--o{ recurring_commitments : "funded by"
    savings_goals ||--o{ savings_contributions : "tracks"
    recurring_commitments ||--o{ recurring_occurrences : "generates"
    transactions o|--o| recurring_occurrences : "records"
    recurring_occurrences o|--o| savings_contributions : "records"

    users {
        uuid id PK
        varchar username "max 50, unique lower(username)"
        text password_hash
        char currency_code "len 3, USD|CAD, default USD"
        timestamptz created_at
        timestamptz updated_at
    }

    sessions {
        uuid id PK
        uuid user_id FK "CASCADE"
        char token_hash UK "len 64, SHA-256 hex"
        timestamptz expires_at
        timestamptz created_at
        timestamptz last_seen_at
    }

    categories {
        uuid id PK
        uuid user_id FK "CASCADE"
        varchar name "max 60, unique per user lower"
        timestamptz created_at
    }

    monthly_budget_trackers {
        uuid id PK
        uuid user_id FK "CASCADE"
        smallint start_year
        smallint start_month "1..12"
        smallint end_year
        smallint end_month "1..12"
        boolean carry_over_from_previous "default true"
        timestamptz created_at
        timestamptz updated_at
    }

    month_allocations {
        uuid id PK
        uuid tracker_id FK "composite with user_id, CASCADE"
        uuid user_id FK "CASCADE"
        smallint year
        smallint month "1..12"
        numeric budget_amount "numeric(12,2) > 0"
        timestamptz created_at
        timestamptz updated_at
    }

    transactions {
        uuid id PK
        uuid user_id FK "CASCADE"
        uuid month_allocation_id FK "composite with user_id, RESTRICT"
        uuid category_id FK "nullable, SET NULL"
        varchar name "max 100"
        numeric amount "numeric(12,2) > 0"
        varchar type "expense|deposit"
        date occurred_on
        text notes "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    income_streams {
        uuid id PK
        uuid user_id FK "CASCADE"
        varchar name "max 100"
        numeric amount "numeric(12,2) > 0"
        varchar cadence "weekly|biweekly|monthly|annual|one_time"
        date start_date
        date end_date "nullable"
        boolean is_active
        text notes "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    savings_goals {
        uuid id PK
        uuid user_id FK "CASCADE"
        varchar name "max 100"
        numeric target_amount "numeric(12,2) > 0"
        date target_date "nullable"
        text notes "nullable"
        boolean is_archived
        timestamptz created_at
        timestamptz updated_at
    }

    recurring_commitments {
        uuid id PK
        uuid user_id FK "CASCADE"
        uuid category_id FK "nullable, SET NULL"
        uuid savings_goal_id FK "nullable, SET NULL"
        varchar name "max 100"
        numeric amount "numeric(12,2) > 0"
        varchar commitment_type "bill|savings"
        varchar cadence "weekly|biweekly|monthly|annual"
        date start_date
        date end_date "nullable"
        boolean is_active
        text notes "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    recurring_occurrences {
        uuid id PK
        uuid recurring_commitment_id FK "CASCADE"
        uuid user_id FK "CASCADE"
        date due_date
        numeric amount_due "numeric(12,2) > 0"
        varchar status "unpaid|paid|skipped"
        timestamptz paid_at "nullable"
        uuid transaction_id FK, UK "nullable, SET NULL"
        timestamptz created_at
        timestamptz updated_at
    }

    savings_contributions {
        uuid id PK
        uuid savings_goal_id FK "CASCADE"
        uuid user_id FK "CASCADE"
        uuid recurring_occurrence_id FK, UK "nullable, SET NULL"
        numeric amount "numeric(12,2) > 0"
        varchar type "deposit|withdrawal"
        date contributed_on
        text notes "nullable"
        timestamptz created_at
    }
```

### Key Constraints & Composite Keys

| Table | Constraints |
| --- | --- |
| `users` | Unique `LOWER(username)`; `currency_code IN ('USD', 'CAD')` |
| `sessions` | `UNIQUE (token_hash)`; `FK (user_id) -> users(id) ON DELETE CASCADE` |
| `categories` | Unique `(user_id, LOWER(name))`; `FK (user_id) -> users(id) ON DELETE CASCADE` |
| `monthly_budget_trackers` | `UNIQUE (id, user_id)`; `chk_tracker_range` ensures `(end_year, end_month) >= (start_year, start_month)` |
| `month_allocations` | `UNIQUE (user_id, year, month)`; `UNIQUE (id, user_id)`; composite `FK (tracker_id, user_id) -> monthly_budget_trackers(id, user_id) ON DELETE CASCADE` |
| `transactions` | Composite `FK (month_allocation_id, user_id) -> month_allocations(id, user_id) ON DELETE RESTRICT`; `FK (category_id) -> categories(id) ON DELETE SET NULL`; `amount > 0`; `type IN ('expense', 'deposit')` |
| `income_streams` | `amount > 0`; `cadence IN ('weekly', 'biweekly', 'monthly', 'annual', 'one_time')` |
| `savings_goals` | `target_amount > 0` |
| `recurring_commitments` | `amount > 0`; `commitment_type IN ('bill', 'savings')`; `cadence IN ('weekly', 'biweekly', 'monthly', 'annual')`; `chk_recurring_goal_type` requires `savings_goal_id IS NULL OR commitment_type = 'savings'`; nullable FKs `SET NULL` |
| `recurring_occurrences` | `UNIQUE (recurring_commitment_id, due_date)`; `UNIQUE (transaction_id)` (nullable, `SET NULL`); `amount_due > 0`; `status IN ('unpaid', 'paid', 'skipped')` |
| `savings_contributions` | `UNIQUE (recurring_occurrence_id)` (nullable, `SET NULL`); `amount > 0`; `type IN ('deposit', 'withdrawal')` |

## Domain Invariants

- **Strict user isolation**: every user-owned query scopes by `user_id` resolved from the authenticated session (never client input). Composite `(id, user_id)` FKs enforce ownership at the database level too.
- **No overlapping budget months**: `UNIQUE (user_id, year, month)` on `month_allocations` guarantees each user has at most one allocation per calendar month.
- **Dynamic signed rollover**: monthly carry-over (both surplus and deficit) is computed dynamically across ordered allocations when `carry_over_from_previous` is `true`, including across missing gap months.
- **Lazy recurring occurrences & snapshots**: `recurring_occurrences` are materialized on demand and store an `amount_due` snapshot so later schedule edits do not rewrite past dues.
- **Arrears & retroactive edits**: occurrences move between `unpaid`, `paid`, and `skipped`; consecutive `unpaid` occurrences accumulate dynamically (`2x`, `3x`, ...) and update cleanly when older occurrences are edited retroactively.
- **Optional post-to-budget toggle**: paying a recurring occurrence can optionally create a linked budget `transactions` row (`recurring_occurrences.transaction_id`).
- **Two-way savings goals**: goals accept manual `deposit`/`withdrawal` entries and linked recurring savings occurrences (`savings_contributions.recurring_occurrence_id`).
- **Deletion guardrails**: `ON DELETE RESTRICT` prevents deleting a `month_allocation` that still has `transactions`; deleting a `category` sets references to `NULL`; recurring commitments are archived via `is_active = false` to preserve history.
- **Display-only currency**: switching `USD` / `CAD` changes formatting only — no FX conversion is applied to stored amounts.
- **Month numbering**: the database stores calendar months as `1..12`; API responses expose `monthKey` (`YYYY-MM`) alongside 0-indexed `month` (`0..11`).

## API Map (Phases 1–5)

| Area | Base Path | Phase |
| --- | --- | --- |
| Health check | `/api/health` | 1 |
| Auth & sessions | `/api/auth/*` | 1 |
| Account settings (password, currency) | `/api/account/*` | 1 |
| Categories CRUD | `/api/categories` | 1 |
| Monthly budget trackers & allocations | `/api/trackers` | 2 |
| Budget transactions | `/api/transactions` | 2 |
| Income streams | `/api/income-streams` | 3 |
| Recurring commitments & occurrences | `/api/recurring` | 3–4 |
| Savings goals & contributions | `/api/savings-goals` | 4 |
| Cash-flow dashboard | `/api/dashboard/cashflow` | 5 |
| Spending analytics | `/api/analytics/spending` | 5 |
| CSV import / export | `/api/csv/*` | 5 |
