#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run the frontend and backend test suites
# inside isolated, reproducible Docker containers with no host bind mounts

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# tear down the temporary Postgres and backend test containers when the script exits
cleanup() {

    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # This line removes the trap handler so calling cleanup doesn't
    # trigger itself again on exit.
    trap - EXIT INT TERM

    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # `-v` deletes the temporary Postgres volume and `--remove-orphans`
    # clears any leftover containers so every test run starts clean.
    docker compose -f "$ROOT_DIR/docker-compose.test.yml" down -v --remove-orphans
}

# IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
# `trap` acts like an event listener: when this script exits (EXIT) or
# receives ctrl+c (INT) / termination (TERM), it always runs cleanup.
trap cleanup EXIT INT TERM

# IMPORTANT_NOTE(shenukp1) Dec 27, 2026:
# `--target test` stops after the `test` stage instead of building Nginx.
# `--no-cache-filter test` keeps `npm ci` cached in the `deps` stage,
# while still forcing `npm test` to actually run every time we call this script.
# `--progress=plain` prints the vitest output directly to the terminal.
echo "Running frontend tests in Docker..."
docker build \
    --target test \
    --no-cache-filter test \
    --progress=plain \
    "$ROOT_DIR/frontend"

# IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
# `--build` rebuilds the self-contained `backend.Tests/Dockerfile` image
# (no host bind mounts), `--abort-on-container-exit` stops Postgres once
# the tests finish, and `--exit-code-from backend-tests` passes the xUnit
# exit code back so CI fails if any test fails.
echo "Running backend integration tests in Docker..."
docker compose -f "$ROOT_DIR/docker-compose.test.yml" up \
    --build \
    --abort-on-container-exit \
    --exit-code-from backend-tests
