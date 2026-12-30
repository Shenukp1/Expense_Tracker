#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run PostgreSQL, the backend, and the frontend locally.
# Run `nix develop` first if you are using Nix.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PGDATA="$ROOT_DIR/.pgdata"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${POSTGRES_DB:-budget_tracker}"
PGUSER="${POSTGRES_USER:-$(whoami)}"
STARTED_PG=0
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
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

trap cleanup EXIT INT TERM

for cmd in initdb pg_ctl pg_isready psql createdb; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "Missing '$cmd'. Enter 'nix develop' first or install PostgreSQL client/server tools." >&2
        exit 1
    fi
done

if [[ ! -f "$PGDATA/PG_VERSION" ]]; then
    echo "Initializing local PostgreSQL cluster in $PGDATA..."
    initdb -D "$PGDATA" -U "$PGUSER" --auth=trust --encoding=UTF8 --locale=C
fi

mkdir -p "$PGDATA/run"

if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
    echo "Starting PostgreSQL on 127.0.0.1:$PGPORT..."
    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # Put the unix socket inside `.pgdata/run` so non-root Nix Postgres
    # doesn't fail trying to write to `/run/postgresql`.
    pg_ctl -D "$PGDATA" -l "$PGDATA/postgres.log" -o "-k $PGDATA/run -p $PGPORT -h 127.0.0.1" start
    STARTED_PG=1
fi

for _ in $(seq 1 20); do
    if pg_isready -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

if ! psql -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$PGDATABASE'" | grep -q 1; then
    echo "Creating database '$PGDATABASE'..."
    createdb -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER" "$PGDATABASE"
fi

export DATABASE_URL="Host=127.0.0.1;Port=$PGPORT;Database=$PGDATABASE;Username=$PGUSER"
export INVITE_CODE="${INVITE_CODE:-dev-invite}"
# Local dev runs over plain HTTP, so disable HTTPS-only session cookies.
export COOKIE_SECURE=false

echo "Starting backend (http://localhost:8080/api/health)..."
(cd "$ROOT_DIR/backend" && dotnet run) &
BACKEND_PID=$!

echo "Starting frontend (http://localhost:5173)..."
(cd "$ROOT_DIR/frontend" && npm install && npm run dev) &
FRONTEND_PID=$!

wait
