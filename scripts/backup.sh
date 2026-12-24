#!/usr/bin/env bash
# Dump the Do-Dem database and uploaded files into ./backups/<timestamp>/.
# Usage: scripts/backup.sh        (run from the repo root, stack must be up)
set -euo pipefail
ts=$(date +%Y%m%d-%H%M%S); dir="backups/$ts"; mkdir -p "$dir"
docker compose exec -T postgres pg_dump -U dodem -d dodem --format=custom > "$dir/dodem.dump"
docker compose cp backend:/data/uploads "$dir/uploads" 2>/dev/null || echo "no uploads to copy"
# keep the 14 most recent backups
ls -1dt backups/*/ | tail -n +15 | xargs -r rm -rf
echo "Backup written to $dir"
