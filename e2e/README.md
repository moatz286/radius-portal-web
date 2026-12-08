# Browser tests

Real Chromium against a running API and this portal. They create their own providers and owners (names carry a run id), so
they can be run again on the same database; use a throwaway database, not a shared one.

```sh
# 1. a Postgres and the API (from radius-billing-core), with a bootstrap token
export DATABASE_URL=postgresql://postgres:pw@localhost:5432/e2e JWT_SECRET=... BOOTSTRAP_TOKEN=... CORS_ORIGINS=http://localhost:3200 PORT=3100
npx prisma migrate deploy && npm run build && node dist/apps/api/main

# 2. the portal, pointing at it
NEXT_PUBLIC_API_BASE_URL=http://localhost:3100 npm run dev -- -p 3200

# 3. the tests
E2E_DATABASE_URL=$DATABASE_URL E2E_BOOTSTRAP_TOKEN=$BOOTSTRAP_TOKEN npm run test:e2e
```

Other settings: `E2E_API_URL` (default http://localhost:3100), `E2E_PORTAL_URL` (default http://localhost:3200),
`E2E_OWNER_EMAIL` / `E2E_OWNER_PASSWORD` (the first owner, when the database already has one), `E2E_CHROMIUM` (a Chrome binary;
the default is the Playwright cache). The sign-up file makes four sign-ups, and the API allows five a minute per address.
