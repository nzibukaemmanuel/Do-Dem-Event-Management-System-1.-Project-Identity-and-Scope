#!/usr/bin/env bash
# Starts the stack for browser tests against a throw-away database (dodem_e2e), recreated and re-seeded on every run.
# The normal `dodem` database is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.e2e.yml"

docker compose stop backend >/dev/null 2>&1 || true
docker compose up -d --wait postgres redis
docker compose exec -T postgres psql -U dodem -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS dodem_e2e WITH (FORCE)" -c "CREATE DATABASE dodem_e2e"
$COMPOSE up -d --build backend frontend

for i in $(seq 1 90); do
  curl -fs http://localhost/api/public/events >/dev/null 2>&1 && { echo "e2e stack ready"; exit 0; }
  sleep 3
done
echo "e2e stack did not become ready" >&2; exit 1
