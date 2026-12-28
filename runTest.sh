#!/usr/bin/env bash
set -e

# The purpose of this script is to run the test suite inside Docker

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# IMPORTANT_NOTE(shenukp1) Dec 27, 2026:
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
