# End-to-end checks against the real backend

These run the desktop code against the **real** identity-service and core-api (real Postgres, real migrations). They are not part of `npm test`.

Needs: the backend repository checked out (`FUNOVA_BACKEND_DIR`), an empty Postgres database for each service the harness may wipe, and Node 22.

```
export FUNOVA_BACKEND_DIR=/path/to/funova-backend
export FUNOVA_E2E_ENV=/tmp/funova-e2e-env.json

# 1) sync: real /sync/bootstrap, push, pull, bill numbers, a restart while offline
cd $FUNOVA_BACKEND_DIR/apps/core-api
TEST_DATABASE_URL=postgres://USER@HOST:PORT/core_test node --experimental-transform-types /path/to/desktop/e2e/core-sync.e2e.ts

# 2) offline sign-in: real signed pass, real argon2 hashes, restart without internet, PIN upgrade, bye
cd $FUNOVA_BACKEND_DIR/apps/identity-service
TEST_DATABASE_URL=postgres://USER@HOST:PORT/identity_test node --experimental-transform-types /path/to/desktop/e2e/identity-serve.ts &    # prints READY
node --experimental-transform-types /path/to/desktop/e2e/identity-offline.e2e.ts
```

Use a fresh `identity-serve.ts` for every run (the first-time PINs are used up by the run). The scripts end with `E2E CORE OK` / `E2E IDENTITY OK`.
