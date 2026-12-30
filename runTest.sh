#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run the frontend and backend test suites
# inside isolated, reproducible Docker containers with no host bind mounts

# NOTE(shenukp1) 30, Dec, 2026: If we add test suites with a different architecture later
# (e.g. E2E or load tests), move each suite into a `scripts/` folder and have `runTest.sh`
# choose which script to run (still running all of them when no flag is passed).

# TODO(shenukp1) 30, Dec, 2026: Consider switching this runner to Python — shell scripts
# get hard to read as flag parsing and orchestration grow.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

print_usage() {
    echo "Usage: ./runTest.sh [--frontend] [--backend]"
    echo "  No flags runs all test suites."
}

# tear down the temporary Postgres and backend test containers when the script exits
cleanup_backend() {

    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # This line removes the trap handler so calling cleanup_backend doesn't
    # trigger itself again on exit.
    trap - EXIT INT TERM

    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # `-v` deletes the temporary Postgres volume and `--remove-orphans`
    # clears any leftover containers so every test run starts clean.
    docker compose -f "$ROOT_DIR/docker-compose.test.yml" down -v --remove-orphans
}

run_frontend_tests() {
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
}

run_backend_tests() {
    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # `trap` acts like an event listener: when this script exits (EXIT) or
    # receives ctrl+c (INT) / termination (TERM), it always runs cleanup_backend.
    trap cleanup_backend EXIT INT TERM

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
}

main() {
    local run_frontend=false
    local run_backend=false

    for arg in "$@"; do
        case "$arg" in
            --frontend) run_frontend=true ;;
            --backend)  run_backend=true ;;
            -h|--help)  print_usage; exit 0 ;;
            *)
                echo "Unknown flag: $arg" >&2
                print_usage >&2
                exit 1
                ;;
        esac
    done

    if [[ "$run_frontend" == false && "$run_backend" == false ]]; then
        run_frontend=true
        run_backend=true
    fi

    if [[ "$run_frontend" == true ]]; then
        run_frontend_tests
    fi

    if [[ "$run_backend" == true ]]; then
        run_backend_tests
    fi
}

main "$@"
