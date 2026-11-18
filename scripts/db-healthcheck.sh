#!/bin/sh
# docker-compose.yml's health check for the db service. Healthy means the app's login works: the
# user and password from the settings file, over the network as the app connects.
#
# Postgres reads POSTGRES_PASSWORD only when it creates its volume, so a password set or changed
# in the settings file afterwards would be refused. When the login fails, this sets the role's
# password to the settings file's (over the container's own socket, which needs none), and the
# next check passes: the settings file always decides.
pg_isready -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" || exit 1

address="$(hostname -i | cut -d ' ' -f 1)"
if PGPASSWORD="$POSTGRES_PASSWORD" psql -h "$address" -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -tAc 'select 1' > /dev/null 2>&1; then
  exit 0
fi

echo 'ALTER ROLE :"role" PASSWORD :'"'password'" |
  psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -v role="$POSTGRES_USER" -v password="$POSTGRES_PASSWORD"
exit 1
