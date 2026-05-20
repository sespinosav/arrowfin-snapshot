#!/bin/sh
set -e

echo "[entrypoint] syncing Prisma schema to database…"
# For the assessment we use `db push`. In production we would commit migration
# files and run `prisma migrate deploy`. See README "What I'd do in production".
npx prisma db push --skip-generate --accept-data-loss

echo "[entrypoint] seeding dataset (skipped if already present; RESEED=1 to force)…"
node dist/infrastructure/persistence/seed.js || echo "[entrypoint] seed step reported a non-fatal error; continuing"

echo "[entrypoint] starting API…"
exec "$@"
