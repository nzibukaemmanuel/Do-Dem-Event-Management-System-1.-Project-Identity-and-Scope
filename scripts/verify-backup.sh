#!/usr/bin/env bash
# Proves a backup is restorable: restores the newest dump into a throwaway database and compares
# row counts of the key tables with the live database. Never touches the live data.
# Usage: scripts/verify-backup.sh [path/to/dodem.dump]   (default: newest in the `backups` volume)
set -euo pipefail
export MSYS_NO_PATHCONV=1   # Git Bash on Windows: do not rewrite container paths
mkdir -p backups; HOSTTMP=./backups/.verify.dump
trap 'rm -f "$HOSTTMP"' EXIT
PSQL=(docker compose exec -T postgres psql -U dodem -v ON_ERROR_STOP=1 -At)
if [ $# -ge 1 ]; then cp "$1" "$HOSTTMP"; docker compose cp "$HOSTTMP" postgres:/tmp/verify.dump
else
  newest=$(docker compose run --rm --no-deps -T --entrypoint sh backup -c 'ls -1dt /backups/*/ | head -1')
  [ -n "$newest" ] || { echo "no backups found"; exit 1; }
  docker compose run --rm --no-deps -T --entrypoint sh backup -c "cat ${newest}dodem.dump" > "$HOSTTMP"
  docker compose cp "$HOSTTMP" postgres:/tmp/verify.dump
fi
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS dodem_verify" -c "CREATE DATABASE dodem_verify"
docker compose exec -T postgres pg_restore -U dodem -d dodem_verify --no-owner /tmp/verify.dump
fail=0
for t in users events ticket_types bookings booking_items payments tickets check_ins invoices financial_transactions; do
  live=$("${PSQL[@]}" -d dodem -c "SELECT count(*) FROM $t")
  rest=$("${PSQL[@]}" -d dodem_verify -c "SELECT count(*) FROM $t")
  # the live database may have grown since the backup, so the restored copy must never have MORE rows
  if [ "$rest" -le "$live" ] && [ "$rest" -gt 0 -o "$live" -eq 0 ]; then printf "ok   %-14s live=%s restored=%s\n" "$t" "$live" "$rest"
  else printf "FAIL %-14s live=%s restored=%s\n" "$t" "$live" "$rest"; fail=1; fi
done
"${PSQL[@]}" -d postgres -c "DROP DATABASE dodem_verify"
docker compose exec -T postgres rm -f /tmp/verify.dump
[ $fail -eq 0 ] && echo "Backup verified: restorable." || { echo "Backup verification FAILED"; exit 1; }
