#!/usr/bin/env bash
# Restore a backup. Usage:
#   scripts/restore.sh backups/<timestamp>                       a local backup directory (host script or `backup` service volume copy)
#   scripts/restore.sh s3://bucket/dodem/<timestamp>.tar.gz      an off-host copy made by the backup service (needs the aws CLI; set
#                                                                AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY and, if not AWS, BACKUP_S3_ENDPOINT)
# WARNING: replaces the current database contents.
set -euo pipefail
src="${1:?usage: restore.sh backups/<timestamp> | s3://bucket/path/<timestamp>.tar.gz}"
if [[ "$src" == s3://* ]]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  ep=(); [ -n "${BACKUP_S3_ENDPOINT:-}" ] && ep=(--endpoint-url "$BACKUP_S3_ENDPOINT")
  aws "${ep[@]}" s3 cp "$src" "$tmp/backup.tar.gz" --only-show-errors
  tar -xzf "$tmp/backup.tar.gz" -C "$tmp"
  dir=$(find "$tmp" -mindepth 1 -maxdepth 1 -type d | head -n1)
else
  dir="$src"
fi
[ -f "$dir/dodem.dump" ] || { echo "no dodem.dump in $dir" >&2; exit 1; }
read -r -p "This will overwrite the current database. Type 'yes' to continue: " a; [ "$a" = yes ] || exit 1
docker compose exec -T postgres pg_restore -U dodem -d dodem --clean --if-exists --no-owner < "$dir/dodem.dump"
if [ -d "$dir/uploads" ]; then docker compose cp "$dir/uploads/." backend:/data/uploads
elif [ -f "$dir/uploads.tar.gz" ]; then
  docker compose cp "$dir/uploads.tar.gz" backend:/tmp/uploads.tar.gz
  docker compose exec -T backend sh -c 'tar -xzf /tmp/uploads.tar.gz -C /data/uploads && rm /tmp/uploads.tar.gz'
fi
echo "Restore complete. Restart the backend: docker compose restart backend"
