#!/usr/bin/env bash
# Restore a backup made by scripts/backup.sh.  Usage: scripts/restore.sh backups/<timestamp>
# WARNING: replaces the current database contents.
set -euo pipefail
dir="${1:?usage: restore.sh backups/<timestamp>}"
read -r -p "This will overwrite the current database. Type 'yes' to continue: " a; [ "$a" = yes ] || exit 1
docker compose exec -T postgres pg_restore -U dodem -d dodem --clean --if-exists --no-owner < "$dir/dodem.dump"
[ -d "$dir/uploads" ] && docker compose cp "$dir/uploads/." backend:/data/uploads
echo "Restore complete. Restart the backend: docker compose restart backend"
