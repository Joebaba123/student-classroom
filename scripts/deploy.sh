#!/usr/bin/env bash
# Runs in GitHub Actions, after "vercel-project.mjs setup". Migrates one site's
# database, then deploys to its Vercel project. "--prod" means that project's
# own live address: staging and production are separate Vercel projects.
set -euo pipefail
: "${VERCEL_TOKEN:?}" "${VERCEL_ORG_ID:?}" "${VERCEL_PROJECT_ID:?}" "${DATABASE_URL:?}" "${APP_VERSION:?}"
vercel() { npx --yes vercel@69 "$@" --token="$VERCEL_TOKEN"; }

# Stops here if Google refuses the email account, because then nobody could sign in.
node scripts/check-mail.mjs

vercel pull --yes --environment=production
# The build needs no database. Unsetting the URL makes sure it can't touch one.
env -u DATABASE_URL npx --yes vercel@69 build --prod --token="$VERCEL_TOKEN"
npm run db:migrate
url=$(vercel deploy --prebuilt --prod)
echo "Deployed $url"

APP_URL=$(node scripts/vercel-project.mjs url)
export APP_URL EXPECT_VERSION="$APP_VERSION"
echo "url=$APP_URL" >> "$GITHUB_OUTPUT"
if ! node scripts/check-live.mjs; then
  # After a rollback, Vercel stops giving new deployments the live address until
  # one is promoted.
  echo "Not live yet, so promoting it."
  vercel promote "$url" --yes
  node scripts/check-live.mjs
fi
