#!/bin/sh
# Container entrypoint for the app: apply database migrations and seed the
# UI strings, then start the server. If migrating fails the container exits
# without serving traffic, and Compose restarts it.
# Set MIGRATE_ON_START=0 to skip and run `node dist/migrate.mjs` by hand.
set -e

if [ "${MIGRATE_ON_START:-1}" != "0" ]; then
  node dist/migrate.mjs
fi

exec node server.js
