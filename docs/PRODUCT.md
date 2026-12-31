# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Invite-only household members managing personal and shared monthly budgets from phones and desktop browsers over a private Tailscale HTTPS network.

## Product Purpose

Budget Tracker helps users plan spending across non-overlapping monthly horizons, record expenses and deposits with dynamic signed rollover (carrying both surpluses and deficits forward), search past transactions, and — in upcoming phases — track recurring commitments, income streams, savings goals, and cash-flow summaries.

## Positioning

A self-hosted homelab Progressive Web App backed by PostgreSQL with invite-gated cookie auth, strict per-user database isolation, and dynamic signed rollover across ordered budget allocations (including across gap months) without third-party bank syncing or cloud accounts.

## Operating Context

- Served from Docker Compose behind Nginx so the React SPA and .NET 8 API share one Tailscale HTTPS origin.
- Installed and used on mobile phones (touch-first, safe-area insets, bottom navigation dock, offline awareness banner) and desktop browsers.
- Display-only currency formatting supporting `USD` and `CAD` with no FX conversion.

## Capabilities

- **Phase 1 (shipped):** Invite-gated registration, login, logout, log-out-all-devices, user-scoped categories CRUD, password-reset CLI, and routed 4-tab app shell.
- **Phase 2 (current branch `0.3.0`):** Monthly budget trackers (`/budgets`) with non-overlapping month enforcement, dynamic signed rollover (`carryOverFromPrevious`), per-month transactions modal (category, date defaulting to today, notes), shrinking/deletion guardrails, decreasing remaining-budget bars, card hover-reveal `View` affordance, and a dedicated `/transactions` ledger page with keyword/category/type/date search.
- **Planned (Phases 3–5):** Income streams, recurring commitments with arrears and optional budget posting, two-way savings goals, cash-flow overview, spending analytics, CSV import/export, and account settings controls.

## Constraints

- **Zero margins:** Layouts use padding and flex/grid gap exclusively (no CSS `margin*` or Tailwind margin/space utilities).
- **Strict per-user isolation:** Every query scopes by authenticated session `user_id` and composite `(id, user_id)` foreign keys.
- **No overlapping budget months:** Each user has at most one `month_allocations` row per calendar month (`409` conflict server-side and inline guard client-side).
- **Deletion & shrink guardrails:** Months containing transactions cannot be removed or deleted until transactions are moved or deleted.
- **Month indexing:** Postgres stores months `1–12`; API payloads expose `monthKey` (`YYYY-MM`) alongside 0-indexed `month` (`0–11`).
- **Local-only homelab deployment:** Offline banner prompts users to reconnect to Tailscale to sync changes.

## Terminology

Canonical domain definitions live in `GLOSSARY.md` (**Budget Tracker**, **Month Allocation**, **Rollover**, **Transaction**, **Category**). Key derived measures:

- **Effective Budget:** Base month budget plus `rolloverIn` (signed surplus or deficit carried from prior months).
- **Remaining Budget:** `effectiveBudget - expenses + deposits`, visualized as a decreasing bar (`100%` → `0%`) with an over-budget warning track when negative.
