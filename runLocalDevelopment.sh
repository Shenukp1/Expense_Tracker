#!/usr/bin/env bash
set -e

# The purpose of this script is to run both the backend and frontend locally
# Run `nix develop` first if you are using nix

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# stop both servers when we hit ctrl+c or exit
cleanup() {

    # IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
    # This line is used to remove the trap handler.
    # Without this line, the cleanup function would be called again
    # when the script tries to kill the backend and frontend processes,
    # which could lead to an infinite loop.
    trap - EXIT INT TERM
    echo ""
    echo "Stopping backend and frontend..."
    kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}

# IMPORTANT_NOTE(shenukp1) Dec 25, 2026:
# traps is essentailly an event listener, and
# when the script exits(EXIT), receives an interrupt(INT) or
# termination signal(TERM), it will run the cleanup function
trap cleanup EXIT INT TERM

# start the C# backend API
# available at http://localhost:8080/api/budget
echo "Starting backend (http://localhost:8080/api/budget)..."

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
