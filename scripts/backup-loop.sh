#!/bin/sh
# Runs inside the `backup` compose service: dump the database and uploads every BACKUP_INTERVAL_HOURS,
# keep the newest BACKUP_KEEP backups in /backups, and (when BACKUP_S3_BUCKET is set) copy each one off the host
# to an S3-compatible bucket. Remote retention is the bucket's lifecycle rule, not this script.
set -eu
INTERVAL=$(( ${BACKUP_INTERVAL_HOURS:-24} * 3600 ))
KEEP=${BACKUP_KEEP:-14}
export PGPASSWORD="${DB_PASSWORD:-dodem}"

OFFSITE=false
if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  if [ -z "${AWS_ACCESS_KEY_ID:-}" ] || [ -z "${AWS_SECRET_ACCESS_KEY:-}" ]; then
    echo "BACKUP_S3_BUCKET is set but BACKUP_S3_ACCESS_KEY/BACKUP_S3_SECRET_KEY are not: off-host copy disabled" >&2
  else
    apk add --no-cache aws-cli >/dev/null && OFFSITE=true
    export AWS_DEFAULT_REGION="${BACKUP_S3_REGION:-us-east-1}"
  fi
fi

upload() {  # $1 = backup directory
  ep=""; [ -n "${BACKUP_S3_ENDPOINT:-}" ] && ep="--endpoint-url $BACKUP_S3_ENDPOINT"
  name=$(basename "$1"); tmp="/tmp/dodem-$name.tar.gz"
  tar -czf "$tmp" -C /backups "$name"
  # shellcheck disable=SC2086
  if aws $ep s3 cp "$tmp" "s3://$BACKUP_S3_BUCKET/${BACKUP_S3_PREFIX:-dodem}/$name.tar.gz" --only-show-errors; then
    echo "$(date -Iseconds) off-host copy ok: s3://$BACKUP_S3_BUCKET/${BACKUP_S3_PREFIX:-dodem}/$name.tar.gz"
  else
    echo "$(date -Iseconds) OFF-HOST COPY FAILED for $name (local backup kept)" >&2
  fi
  rm -f "$tmp"
}

while true; do
  ts=$(date +%Y%m%d-%H%M%S); dir="/backups/$ts"; mkdir -p "$dir"
  if pg_dump -h postgres -U dodem -d dodem --format=custom -f "$dir/dodem.dump"; then
    [ -d /uploads ] && tar -czf "$dir/uploads.tar.gz" -C /uploads . 2>/dev/null || true
    echo "$(date -Iseconds) backup ok: $dir ($(du -sh "$dir" | cut -f1))"
    [ "$OFFSITE" = true ] && upload "$dir"
  else
    echo "$(date -Iseconds) BACKUP FAILED" >&2; rm -rf "$dir"
  fi
  ls -1dt /backups/*/ 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -rf
  sleep "$INTERVAL"
done
