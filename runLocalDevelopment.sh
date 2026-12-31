#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run PostgreSQL, the backend, and the frontend locally
# Run `nix develop` first if you are using nix

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PGDATA="$ROOT_DIR/.pgdata"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${POSTGRES_DB:-budget_tracker}"
PGUSER="${POSTGRES_USER:-$(whoami)}"
STARTED_PG=0
BACKEND_PID=""
FRONTEND_PID=""

# stop PostgreSQL, backend, and frontend when we hit ctrl+c or exit
cleanup() {

    # IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
    # This line is used to remove the trap handler.
    # Without this line, the cleanup function would be called again
    # when the script tries to kill the backend and frontend processes,
    # which could lead to an infinite loop.
    trap - EXIT INT TERM
    echo ""
    echo "Stopping local services..."
    if [[ -n "$BACKEND_PID" || -n "$FRONTEND_PID" ]]; then
        kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
        wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
    fi
    if [[ "$STARTED_PG" -eq 1 ]]; then
        pg_ctl -D "$PGDATA" stop -m fast >/dev/null 2>&1 || true
    fi
}

# IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
# traps is essentially an event listener, and
# when the script exits(EXIT), receives an interrupt(INT) or
# termination signal(TERM), it will run the cleanup function
trap cleanup EXIT INT TERM

# make sure PostgreSQL binaries are available before starting
for cmd in initdb pg_ctl pg_isready psql createdb; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "Missing '$cmd'. Enter 'nix develop' first or install PostgreSQL client/server tools." >&2
        exit 1
    fi
done

# initialize a local PostgreSQL data directory on first run
if [[ ! -f "$PGDATA/PG_VERSION" ]]; then
    echo "Initializing local PostgreSQL cluster in $PGDATA..."
    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # `--auth=trust` is used strictly for local 127.0.0.1 development so you
    # don't need to manage a local dev DB password inside `.pgdata/`.
    initdb -D "$PGDATA" -U "$PGUSER" --auth=trust --encoding=UTF8 --locale=C
fi

# start the local PostgreSQL server if it isn't already running
if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
    echo "Starting PostgreSQL on 127.0.0.1:$PGPORT..."
    # IMPORTANT_NOTE(shenukp1) Dec 31, 2026:
    # Disable the unix socket (`-k ''`) and use TCP 127.0.0.1 only. Non-root Nix Postgres
    # can't write to `/run/postgresql`, and long worktree paths exceed the 107-byte socket limit.
    pg_ctl -D "$PGDATA" -l "$PGDATA/postgres.log" -o "-k '' -p $PGPORT -h 127.0.0.1" start
    STARTED_PG=1
fi

# wait until PostgreSQL is accepting connections
for _ in $(seq 1 20); do
    if pg_isready -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

# create the app database if it doesn't exist yet
if ! psql -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$PGDATABASE'" | grep -q 1; then
    echo "Creating database '$PGDATABASE'..."
    createdb -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" "$PGDATABASE"
fi

export DATABASE_URL="Host=127.0.0.1;Port=$PGPORT;Database=$PGDATABASE;Username=$PGUSER"
export INVITE_CODE="${INVITE_CODE:-dev-invite}"

# IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
# Local dev runs over plain HTTP instead of Tailscale HTTPS,
# so we disable HTTPS-only cookies (`COOKIE_SECURE=false`) locally.
export COOKIE_SECURE=false

# start the C# backend API
# available at http://localhost:8080/api/health
echo "Starting backend (http://localhost:8080/api/health)..."

# IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
# `$!` gets the process id of the last command
# so we can place it into BACKEND_PID variable
(cd "$ROOT_DIR/backend" && dotnet run) &
BACKEND_PID=$!

# install deps and start the React frontend
# available at http://localhost:5173
echo "Starting frontend (http://localhost:5173)..."
(cd "$ROOT_DIR/frontend" && npm install && npm run dev) &
FRONTEND_PID=$!

# IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
# keep running until both exit or we hit ctrl+c
# since we want to kill the frontend and backend processes
# via this script.
wait
