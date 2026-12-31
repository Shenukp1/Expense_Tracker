# Dedicated Transactions page with per-month modal on Budget Tracker cards

We moved the global searchable Transaction ledger (`TransactionSearchPanel`) onto its own `/transactions` route so `/budgets` stays focused strictly on Budget Tracker cards, while keeping per-month inspection and quick entry inside each card's `AddMonthlyTransactions` modal and hosting global `+ → Add Transaction` inside `AppShell` without changing routes. This clears clutter from `/budgets` while preserving one-tap monthly rollover checks and zero-friction logging.

## Considered Options

- **Make Budget Tracker cards read-only links to `/transactions`:** Adds page navigation friction when inspecting or logging against a specific month's rollover.
- **Keep global search embedded on `/budgets`:** Crowds the budgets screen and blurs the boundary between planning budgets and searching past transactions.

## Consequences

- `AppShell` coordinates `refreshTrackers()` and a shared `transactionsVersion` counter so mutations from `/budgets`, `/transactions`, or the global quick-add modal keep rollover totals and search results synchronized.
- Budget Tracker cards remain clickable across the full surface and display a `View` button beside `Edit` (revealing on desktop hover/focus and staying visible on touch devices) to signal interactivity.
