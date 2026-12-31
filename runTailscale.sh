#!/usr/bin/env bash
set -euo pipefail

# The purpose of this script is to run (or shut down) the app in Docker
# behind an isolated Tailscale sidecar container.
# TODO(shenukp1) Dec 30, 2026: Eventually, I could make a script that simply downloads everything that is needed. I am thinking docker
# but I need to look into this
# TODO(shenukp1) 30, Dec, 2026: Automate this setup and cleanup process directly in runTailscale.sh,
# prompting the user for any required info (such as POSTGRES_PASSWORD, INVITE_CODE, TS_HOSTNAME, and TS_AUTHKEY).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$ROOT_DIR/docker-compose.tailscale.yml"
ENV_FILE="$ROOT_DIR/.env"

print_usage() {
    echo "Usage: ./runTailscale.sh [--shutdown]"
    echo "  No flags validates .env, starts the stack with the Tailscale sidecar, and prints its HTTPS URL."
    echo "  --shutdown stops the containers while preserving saved volumes."
}

read_env_value() {
    local key="$1"
    local raw_line
    local value

    # NOTE(shenukp1) 30, Dec, 2026: Parse `.env` as plain text instead of `source`-ing it
    # so characters like `$`, backticks, or spaces in passwords never execute as shell code.
    raw_line="$(awk -v k="$key" '
        {
            line = $0
            sub(/\r$/, "", line)
            sub(/^[[:space:]]+/, "", line)
            if (index(line, k "=") == 1) {
                last = line
            }
        }
        END {
            if (last != "") {
                print last
            }
        }
    ' "$ENV_FILE")"

    value="${raw_line#"${key}="}"

    # NOTE(shenukp1) 30, Dec, 2026: Strip one matching pair of outer quotes (`#` removes the prefix, `%` the suffix).
    # The length >= 2 guard matters because `*` matches zero characters — without it, a lone `"` would match `\"*\"`.
    # Example: `"my-key"` -> `my-key`, `'my-key'` -> `my-key`, `"` -> `"`, `"abc'` -> `"abc'`.
    if [[ "$value" == \"*\" && ${#value} -ge 2 ]]; then
        value="${value#\"}"
        value="${value%\"}"
    elif [[ "$value" == \'*\' && ${#value} -ge 2 ]]; then
        value="${value#\'}"
        value="${value%\'}"
    fi

    printf '%s\n' "$value"
}

has_tailscale_state_volume() {
    local project_name
    project_name="$(docker compose -f "$COMPOSE_FILE" config | awk '/^name:/ { print $2; exit }')"
    [[ -n "$project_name" ]] && docker volume inspect "${project_name}_ts-state" >/dev/null 2>&1
}

validate_startup_env() {
    local ts_authkey
    local cookie_secure

    if [[ ! -f "$ENV_FILE" ]]; then
        echo "Missing .env file at $ENV_FILE" >&2
        echo "Run 'cp .env.example .env', fill in your values, and re-run ./runTailscale.sh." >&2
        exit 1
    fi

    # IMPORTANT(shenukp1) 30, Dec, 2026: Only require TS_AUTHKEY before `${project_name}_ts-state`
    # exists. With TS_AUTH_ONCE=true, the sidecar reuses its saved login state on later restarts,
    # so removing or expiring the key afterward will not break startups.
    if ! has_tailscale_state_volume; then
        ts_authkey="$(read_env_value "TS_AUTHKEY")"
        if [[ -z "$ts_authkey" || "$ts_authkey" == "change-me" ]]; then
            echo "TS_AUTHKEY is required in .env before the first Tailscale sidecar startup." >&2
            echo "Create an untagged, non-ephemeral auth key in Tailscale Admin Console -> Settings -> Keys," >&2
            echo "set TS_AUTHKEY in .env, and re-run ./runTailscale.sh." >&2
            exit 1
        fi
    fi

    cookie_secure="$(read_env_value "COOKIE_SECURE")"
    if [[ "${cookie_secure,,}" == "false" ]]; then
        echo "Warning: COOKIE_SECURE=false in .env disables the Secure flag on session cookies." >&2
        echo "Set COOKIE_SECURE=true when serving over Tailscale HTTPS." >&2
    fi
}

print_tailscale_url() {
    local dns_name=""
    local attempt

    for ((attempt = 1; attempt <= 20; attempt++)); do
        dns_name="$(docker compose -f "$COMPOSE_FILE" exec -T tailscale \
            tailscale status --peers=false --json 2>/dev/null \
            | sed -En 's/.*"DNSName":[[:space:]]*"([^"]*\.ts\.net)\.?".*/\1/p' \
            | head -n 1 || true)"

        if [[ -n "$dns_name" ]]; then
            echo "App available at: https://${dns_name}"
            return 0
        fi

        if ((attempt < 20)); then
            sleep 1
        fi
    done

    echo "Tailscale is still starting up. Check progress with:"
    echo "  docker compose -f docker-compose.tailscale.yml logs tailscale"
}

shutdown_stack() {
    # IMPORTANT(shenukp1) 30, Dec, 2026: Omit `-v` so `pgdata` (database data) and
    # `ts-state` (the sidecar's Tailscale node identity and HTTPS certs) survive restarts.
    echo "Stopping app and Tailscale sidecar containers in Docker..."
    docker compose -f "$COMPOSE_FILE" down
}

main() {
    local shutdown=false

    if [[ $# -gt 1 ]]; then
        print_usage >&2
        exit 1
    fi

    if [[ $# -eq 1 ]]; then
        case "$1" in
            --shutdown) shutdown=true ;;
            -h|--help)  print_usage; exit 0 ;;
            *)
                echo "Unknown flag: $1" >&2
                print_usage >&2
                exit 1
                ;;
        esac
    fi

    if [[ "$shutdown" == true ]]; then
        shutdown_stack
        return 0
    fi

    validate_startup_env

    # IMPORTANT_NOTE(shenukp1) Dec 29, 2026:
    # Nginx proxies `/api/` to `backend` internally while sharing the `tailscale`
    # container's network namespace, so the sidecar only exposes HTTPS port 443
    # and never publishes host port 80 or uses host `tailscale serve`.
    echo "Starting database, backend, frontend, and Tailscale sidecar in Docker..."
    docker compose -f "$COMPOSE_FILE" up -d --build
    print_tailscale_url
}

main "$@"
