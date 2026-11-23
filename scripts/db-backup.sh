#!/bin/sh
# The `backup` service in docker-compose.yml: a dump of the database now and every 24 hours after,
# into /backups (BACKUP_DIR on the server), deleting dumps older than BACKUP_DAYS days. pg_dump
# reads the connection from PGHOST, PGUSER, PGPASSWORD and PGDATABASE. A dump is written under a
# temporary name and renamed when complete, so a file named *.dump is always a whole one. Restore:
# pg_restore --clean --if-exists -d <database> <file> (docs/deployment.md, "Backups").
set -u

while true; do
  file="/backups/$(date -u +%Y-%m-%dT%H%MZ).dump"
  if pg_dump --format=custom --file="$file.partial"; then
    mv "$file.partial" "$file"
    echo "backup: wrote $file"
  else
    rm -f "$file.partial"
    # Logged, not fatal: the next attempt is in 24 hours, and the container keeps running.
    echo "backup: pg_dump failed" >&2
  fi
  find /backups -name '*.dump' -mtime +"${BACKUP_DAYS:-14}" -delete
  sleep 86400
done
