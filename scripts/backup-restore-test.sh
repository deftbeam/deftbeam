#!/bin/sh
# The `restore-test` service in docker-compose.yml (docs/deployment.md, "Backups"): restores the
# newest dump into a throwaway database inside its own container, prints each table's row count
# and fails when the restore errors or every table is empty. A backup that was never restored
# can't be trusted. It takes the copy `offsite fetch` downloaded when there is one (so the bucket
# and the encryption key are tested too), otherwise the newest dump on the server. The server's
# database isn't touched. On success it calls RESTORE_PING_URL, when set.
set -eu

file=$(ls /backups/from-offsite/*.dump 2>/dev/null | sort | tail -n 1 || true)
[ -n "$file" ] || file=$(ls /backups/*.dump 2>/dev/null | sort | tail -n 1 || true)
[ -n "$file" ] || { echo "restore-test: no dump in BACKUP_DIR" >&2; exit 1; }
echo "restore-test: restoring $file"

data=$(mktemp -d)
# The Alpine image has no locales, which initdb and the server warn about on every run: their
# output goes to a log, shown only when they fail.
log="$data.log"
initdb -D "$data" -U check --auth=trust --no-locale --encoding=UTF8 >"$log" 2>&1 ||
  { cat "$log" >&2; exit 1; }
pg_ctl -D "$data" -l "$log" -o "-c listen_addresses='' -k $data" -w start >/dev/null ||
  { cat "$log" >&2; exit 1; }
trap 'pg_ctl -D "$data" -m immediate stop >/dev/null 2>&1 || true' EXIT
export PGHOST="$data" PGUSER=check
createdb restored
pg_restore -d restored --no-owner --no-privileges --exit-on-error "$file"

counts=$(psql -d restored -Atq -F ' ' <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', table_schema || '.' || table_name, table_schema, table_name)
FROM information_schema.tables
WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY 1
\gexec
SQL
)
printf '%s\n' "$counts"
total=$(printf '%s\n' "$counts" | awk '{ sum += $2 } END { print sum + 0 }')
[ "$total" -gt 0 ] || { echo "restore-test: every table is empty" >&2; exit 1; }
echo "restore-test: restored $(printf '%s\n' "$counts" | wc -l) tables, $total rows"

[ -z "${RESTORE_PING_URL:-}" ] || wget -q -T 10 -O /dev/null "$RESTORE_PING_URL" ||
  echo "restore-test: could not reach RESTORE_PING_URL" >&2
