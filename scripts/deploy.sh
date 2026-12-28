#!/usr/bin/env bash
# Runs in GitHub Actions. Migrates one environment's database, then deploys to
# its Vercel project. "--prod" means that project's own live URL: staging and
# production are separate Vercel projects.
set -euo pipefail
: "${VERCEL_TOKEN:?}" "${VERCEL_ORG_ID:?}" "${VERCEL_PROJECT_ID:?}" "${DATABASE_URL:?}" "${APP_URL:?}" "${APP_VERSION:?}"
vercel() { npx --yes vercel@69 "$@" --token="$VERCEL_TOKEN"; }

vercel pull --yes --environment=production
# The build needs no database. Unsetting the URL makes sure it can't touch one.
env -u DATABASE_URL npx --yes vercel@69 build --prod --token="$VERCEL_TOKEN"
npm run db:migrate
url=$(vercel deploy --prebuilt --prod)
echo "Deployed $url"

export EXPECT_VERSION="$APP_VERSION"
if ! node scripts/check-live.mjs; then
  # After a rollback, Vercel stops giving new deployments the live URL until one
  # is promoted.
  echo "Not live yet, so promoting it."
  vercel promote "$url" --yes
  node scripts/check-live.mjs
fi
