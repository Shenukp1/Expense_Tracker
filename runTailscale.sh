#!/usr/bin/env bash
set -e

# The purpose of this script is to run (or shut down) the app in Docker over Tailscale
# TODO(shenukp1) Dec 30, 2026: Eventually, I could make a script that simply downloads everything that is needed. I am thinking docker
# but I need to look into this

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shut down containers and clear Tailscale Serve when `--shutdown` is passed
if [ $# -eq 1 ] && [ "$1" = "--shutdown" ]; then
    echo "Stopping frontend and backend in Docker..."
    docker compose -f "$ROOT_DIR/docker-compose.yml" down

    echo "Resetting Tailscale Serve..."
    tailscale serve reset
    exit 0
elif [ $# -gt 0 ]; then
    echo "Usage: $0 [--shutdown]"
    exit 1
fi

# build and start both the frontend and backend containers in the background
echo "Starting frontend and backend in Docker..."
docker compose -f "$ROOT_DIR/docker-compose.yml" up -d --build

# IMPORTANT_NOTE(shenukp1) Dec 29, 2026:
# Nginx proxies `/api/` to the backend container internally, so we only need
# to expose port 80 over Tailscale to serve both the PWA and the API over HTTPS.
echo "Exposing app over Tailscale (HTTPS -> port 80)..."
tailscale serve --bg 80
