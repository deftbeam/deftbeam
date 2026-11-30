#!/bin/sh
# The `offsite` service in docker-compose.yml (docs/deployment.md, "Backups"). Every hour it
# checks that the backup service wrote a dump in the last 26 hours, copies new dumps, encrypted,
# to an S3-compatible bucket on another provider (Backblaze B2, Cloudflare R2), and reports the
# outcome to BACKUP_PING_URL. A dump on the server alone is lost with the server; a failed dump
# alone only logs a line, so the ping is what tells a person.
#
# The bucket's key needs only to list, read and write: a key that can't delete (or a bucket lock)
# means someone who breaks into the server can't remove the copies too. The bucket's own lifecycle
# rule expires old ones. Files are never changed or deleted from here (--immutable, copy not sync).
#
#   offsite          the hourly loop
#   offsite fetch    download the newest copy into /backups/from-offsite/, for the restore test
set -u

if [ -n "${OFFSITE_BUCKET_PATH:-}" ]; then
  for name in OFFSITE_S3_ENDPOINT OFFSITE_S3_ACCESS_KEY_ID OFFSITE_S3_SECRET_ACCESS_KEY OFFSITE_PASSWORD; do
    eval "value=\${$name:-}"
    [ -n "$value" ] || { echo "offsite: OFFSITE_BUCKET_PATH is set, so set $name too" >&2; exit 1; }
  done
  # rclone reads remotes from RCLONE_CONFIG_<NAME>_<OPTION>: no config file to keep on the server.
  export RCLONE_CONFIG_STORAGE_TYPE=s3
  export RCLONE_CONFIG_STORAGE_PROVIDER="${OFFSITE_S3_PROVIDER:-Other}"
  export RCLONE_CONFIG_STORAGE_ENDPOINT="$OFFSITE_S3_ENDPOINT"
  export RCLONE_CONFIG_STORAGE_REGION="${OFFSITE_S3_REGION:-auto}"
  export RCLONE_CONFIG_STORAGE_ACCESS_KEY_ID="$OFFSITE_S3_ACCESS_KEY_ID"
  export RCLONE_CONFIG_STORAGE_SECRET_ACCESS_KEY="$OFFSITE_S3_SECRET_ACCESS_KEY"
  # The key may not create buckets, and checking would need that right.
  export RCLONE_CONFIG_STORAGE_NO_CHECK_BUCKET=true
  export RCLONE_CONFIG_OFFSITE_TYPE=crypt
  export RCLONE_CONFIG_OFFSITE_REMOTE="storage:$OFFSITE_BUCKET_PATH"
  # Contents are encrypted; names stay readable so the newest copy can be picked without a key.
  export RCLONE_CONFIG_OFFSITE_FILENAME_ENCRYPTION=off
  export RCLONE_CONFIG_OFFSITE_DIRECTORY_NAME_ENCRYPTION=false
  RCLONE_CONFIG_OFFSITE_PASSWORD="$(rclone obscure "$OFFSITE_PASSWORD")" || exit 1
  export RCLONE_CONFIG_OFFSITE_PASSWORD
  remote=yes
else
  remote=
fi

if [ "${1:-}" = fetch ]; then
  [ -n "$remote" ] || { echo "offsite: set OFFSITE_BUCKET_PATH to fetch a copy" >&2; exit 1; }
  newest=$(rclone lsf offsite: --files-only --include '*.dump' | sort | tail -n 1)
  [ -n "$newest" ] || { echo "offsite: the bucket holds no dump" >&2; exit 1; }
  rclone copyto "offsite:$newest" "/backups/from-offsite/$newest" || exit 1
  echo "offsite: fetched $newest into from-offsite/"
  exit 0
fi

ping() {
  [ -z "${BACKUP_PING_URL:-}" ] || wget -q -T 10 -O /dev/null "$BACKUP_PING_URL$1" ||
    echo "offsite: could not reach BACKUP_PING_URL" >&2
}

[ -n "$remote" ] || echo "offsite: OFFSITE_BUCKET_PATH isn't set: dumps stay on this server only" >&2
# The backup service writes its first dump as it starts; don't report it missing before then.
sleep "${OFFSITE_FIRST_DELAY:-300}"
while true; do
  if ! find /backups -maxdepth 1 -name '*.dump' -mmin -1560 | grep -q .; then
    echo "offsite: no dump from the last 26 hours; check the backup service's log" >&2
    ping /fail
  elif [ -z "$remote" ]; then
    ping ""
  elif rclone copy /backups offsite: --max-depth 1 --include '*.dump' --immutable; then
    echo "offsite: copies up to date"
    ping ""
  else
    echo "offsite: copying to the bucket failed" >&2
    ping /fail
  fi
  sleep 3600
done
