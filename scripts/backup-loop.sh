#!/bin/sh
# Runs inside the `backup` compose service: dump the database and uploads every BACKUP_INTERVAL_HOURS,
# keeping the newest BACKUP_KEEP backups in /backups.
set -eu
INTERVAL=$(( ${BACKUP_INTERVAL_HOURS:-24} * 3600 ))
KEEP=${BACKUP_KEEP:-14}
export PGPASSWORD="${DB_PASSWORD:-dodem}"
while true; do
  ts=$(date +%Y%m%d-%H%M%S); dir="/backups/$ts"; mkdir -p "$dir"
  if pg_dump -h postgres -U dodem -d dodem --format=custom -f "$dir/dodem.dump"; then
    [ -d /uploads ] && tar -czf "$dir/uploads.tar.gz" -C /uploads . 2>/dev/null || true
    echo "$(date -Iseconds) backup ok: $dir ($(du -sh "$dir" | cut -f1))"
  else
    echo "$(date -Iseconds) BACKUP FAILED" >&2; rm -rf "$dir"
  fi
  ls -1dt /backups/*/ 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -rf
  sleep "$INTERVAL"
done
