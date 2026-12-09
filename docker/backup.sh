#!/bin/sh
# Writes a compressed pg_dump to /backups every day at $BACKUP_AT (container
# time, HH:MM) and deletes dumps older than $BACKUP_KEEP_DAYS days.
# Run once by hand: docker compose exec backup sh /usr/local/bin/backup.sh --now
set -eu

dump() {
  file="/backups/ladlewise-$(date +%Y%m%d-%H%M%S).sql.gz"
  pg_dump --no-owner | gzip > "$file.tmp" && mv "$file.tmp" "$file"
  echo "[backup] wrote $file"
  find /backups -name 'ladlewise-*.sql.gz' -mtime +"$BACKUP_KEEP_DAYS" -delete
}

if [ "${1:-}" = "--now" ]; then
  dump
  exit 0
fi

while true; do
  now=$(date +%s)
  next=$(date -d "$(date +%Y-%m-%d) $BACKUP_AT" +%s 2>/dev/null || date -D "%Y-%m-%d %H:%M" -d "$(date +%Y-%m-%d) $BACKUP_AT" +%s)
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
  dump || echo "[backup] dump failed" >&2
done
