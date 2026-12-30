#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run frontend and backend test suites inside
# isolated, reproducible Docker containers with no host bind mounts.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cleanup() {
    trap - EXIT INT TERM
    docker compose -f "$ROOT_DIR/docker-compose.test.yml" down -v --remove-orphans
}
trap cleanup EXIT INT TERM

# `--target test` runs only the frontend `test` stage; `--no-cache-filter test`
# keeps `npm ci` cached in `deps` while re-running `npm test` every invocation.
echo "Running frontend tests in Docker..."
docker build \
    --target test \
    --no-cache-filter test \
    --progress=plain \
    "$ROOT_DIR/frontend"

# Builds the self-contained backend.Tests image and runs xUnit against a fresh Postgres 16 container.
echo "Running backend integration tests in Docker..."
docker compose -f "$ROOT_DIR/docker-compose.test.yml" up \
    --build \
    --abort-on-container-exit \
    --exit-code-from backend-tests
