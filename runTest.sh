#!/usr/bin/env bash
set -euo pipefail

# Run frontend and backend test suites inside Docker

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cleanup() {
    trap - EXIT INT TERM
    docker compose -f "$ROOT_DIR/docker-compose.test.yml" down -v --remove-orphans
}
trap cleanup EXIT INT TERM

# `--target test` stops after the `test` stage instead of building Nginx.
# `--no-cache-filter test` keeps `npm install` cached in the `deps` stage,
# while still forcing `npm test` to actually run every time we call this script.
# `--progress=plain` prints the vitest output directly to the terminal.
echo "Running frontend tests in Docker..."
docker build \
    --target test \
    --no-cache-filter test \
    --progress=plain \
    "$ROOT_DIR/frontend"

echo "Running backend integration tests in Docker..."
docker compose -f "$ROOT_DIR/docker-compose.test.yml" up \
    --build \
    --abort-on-container-exit \
    --exit-code-from backend-tests
