-- The purpose of this file is to create the initial 11-table PostgreSQL schema for the budget tracker.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) NOT NULL,
    password_hash TEXT NOT NULL,
    currency_code CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code IN ('USD', 'CAD')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_users_username_lower ON users (LOWER(username));

CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_categories_user_name_lower ON categories (user_id, LOWER(name));

CREATE TABLE monthly_budget_trackers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_year SMALLINT NOT NULL,
    start_month SMALLINT NOT NULL CHECK (start_month BETWEEN 1 AND 12),
    end_year SMALLINT NOT NULL,
    end_month SMALLINT NOT NULL CHECK (end_month BETWEEN 1 AND 12),
    carry_over_from_previous BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tracker_range CHECK (
        end_year > start_year OR (end_year = start_year AND end_month >= start_month)
    ),
    CONSTRAINT uq_monthly_budget_trackers_id_user UNIQUE (id, user_id)
);

CREATE TABLE month_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tracker_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year SMALLINT NOT NULL,
    month SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
    budget_amount NUMERIC(12, 2) NOT NULL CHECK (budget_amount > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    -- Composite `(tracker_id, user_id)` prevents attaching a month to another user's tracker,
    -- and `UNIQUE (user_id, year, month)` guarantees tracker ranges never overlap per user.
    CONSTRAINT fk_month_allocations_tracker_user
        FOREIGN KEY (tracker_id, user_id)
        REFERENCES monthly_budget_trackers(id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT uq_month_allocations_user_year_month UNIQUE (user_id, year, month),
    CONSTRAINT uq_month_allocations_id_user UNIQUE (id, user_id)
);

CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    month_allocation_id UUID NOT NULL,
    category_id UUID NULL REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    type VARCHAR(10) NOT NULL CHECK (type IN ('expense', 'deposit')),
    occurred_on DATE NOT NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    -- Composite `(month_allocation_id, user_id)` enforces tenant isolation at the DB level,
    -- and `ON DELETE RESTRICT` blocks deleting a tracker or month while transactions exist.
    CONSTRAINT fk_transactions_month_allocation_user
        FOREIGN KEY (month_allocation_id, user_id)
        REFERENCES month_allocations(id, user_id)
        ON DELETE RESTRICT
);
CREATE INDEX idx_transactions_month ON transactions (month_allocation_id);
CREATE INDEX idx_transactions_user_date ON transactions (user_id, occurred_on);
CREATE INDEX idx_transactions_user_category ON transactions (user_id, category_id);

CREATE TABLE income_streams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    cadence VARCHAR(15) NOT NULL CHECK (cadence IN ('weekly', 'biweekly', 'monthly', 'annual', 'one_time')),
    start_date DATE NOT NULL,
    end_date DATE NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_income_stream_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE savings_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
    target_date DATE NULL,
    notes TEXT NULL,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE recurring_commitments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id UUID NULL REFERENCES categories(id) ON DELETE SET NULL,
    savings_goal_id UUID NULL REFERENCES savings_goals(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    commitment_type VARCHAR(15) NOT NULL DEFAULT 'bill' CHECK (commitment_type IN ('bill', 'savings')),
    cadence VARCHAR(15) NOT NULL CHECK (cadence IN ('weekly', 'biweekly', 'monthly', 'annual')),
    start_date DATE NOT NULL,
    end_date DATE NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_recurring_dates CHECK (end_date IS NULL OR end_date >= start_date),
    -- Only savings commitments may link to a savings goal.
    CONSTRAINT chk_recurring_goal_type CHECK (
        (commitment_type = 'bill' AND savings_goal_id IS NULL) OR commitment_type = 'savings'
    )
);

CREATE TABLE recurring_occurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recurring_commitment_id UUID NOT NULL REFERENCES recurring_commitments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    due_date DATE NOT NULL,
    amount_due NUMERIC(12, 2) NOT NULL CHECK (amount_due > 0),
    status VARCHAR(10) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'skipped')),
    paid_at TIMESTAMPTZ NULL,
    transaction_id UUID NULL UNIQUE REFERENCES transactions(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_recurring_occ_commitment_due UNIQUE (recurring_commitment_id, due_date)
);
CREATE INDEX idx_recurring_occ_user_due ON recurring_occurrences (user_id, due_date);

CREATE TABLE savings_contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    savings_goal_id UUID NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Unique nullable FK ensures each paid occurrence logs at most one savings entry.
    recurring_occurrence_id UUID NULL UNIQUE REFERENCES recurring_occurrences(id) ON DELETE SET NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    type VARCHAR(15) NOT NULL DEFAULT 'deposit' CHECK (type IN ('deposit', 'withdrawal')),
    contributed_on DATE NOT NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_savings_contrib_goal ON savings_contributions (savings_goal_id);
