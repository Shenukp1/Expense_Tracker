#!/usr/bin/env bash
# The purpose of this script is to create gzipped PostgreSQL backups and restore backups inside Docker Compose.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"
COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"

if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
fi

POSTGRES_USER="${POSTGRES_USER:-budget}"
POSTGRES_DB="${POSTGRES_DB:-budget_tracker}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"

usage() {
    echo "Usage: $(basename "$0") [--restore <file.sql|file.sql.gz>]"
}

if [[ $# -eq 0 ]]; then
    mkdir -p "$BACKUP_DIR"
    OUT_FILE="$BACKUP_DIR/budget-$(date +%Y%m%d-%H%M%S).sql.gz"
    trap 'rm -f "$OUT_FILE"' ERR

    # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    # Always pass -T to docker compose exec so stdout/stdin are not wrapped in a TTY when piping pg_dump/psql.
    docker compose -f "$COMPOSE_FILE" exec -T postgres \
        pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges \
        | gzip > "$OUT_FILE"

    echo "Backup written to $OUT_FILE"
    exit 0
fi

if [[ $# -eq 2 && "$1" == "--restore" ]]; then
    BACKUP_FILE="$2"
    if [[ ! -f "$BACKUP_FILE" || ! -s "$BACKUP_FILE" ]]; then
        echo "Backup file not found or empty: $BACKUP_FILE" >&2
        exit 1
    fi

    if [[ "$BACKUP_FILE" == *.gz ]]; then
        gzip -dc "$BACKUP_FILE" | docker compose -f "$COMPOSE_FILE" exec -T postgres \
            psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
    else
        docker compose -f "$COMPOSE_FILE" exec -T postgres \
            psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$BACKUP_FILE"
    fi

    echo "Database restored from $BACKUP_FILE"
    exit 0
fi

if [[ $# -eq 1 && ( "$1" == "-h" || "$1" == "--help" ) ]]; then
    usage
    exit 0
fi

usage >&2
exit 1
