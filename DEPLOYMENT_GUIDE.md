# Deployment Guide

**Revalidated:** 2026-12-12  
**Project:** `C:\Users\hazim\PowerPoint`  
**Status:** Production configuration and release procedures are prepared. Production/cloud deployment was not performed and requires approval. Existing automated integration suites have not yet been rerun in this checkpoint.

## 1. Local production-like stack

Requirements: Docker Compose v2; Node.js 20+ for host commands; npm 10+.

1. Copy `.env.example` to `.env` and keep it private.
2. Authentication uses random opaque server-side sessions; a JWT signing secret is no longer required.
3. Keep `AUTO_SEED=false` for any database that may contain real records. Local Compose currently enables schema sync by default for convenience; production must set `PRISMA_DB_PUSH_ON_START=false` and use the reviewed release step below.
4. From the project root:

   ```powershell
   docker compose up -d --build
   docker compose ps
   ```

5. Verify `http://localhost:4000/health` and `http://localhost:3000/login`.
6. MongoDB data persists in `mongo_data`. Never use `docker compose down -v` unless permanent deletion is explicitly intended.

Current main services are healthy. The main stack was not rebuilt during this revalidation; a separate isolated stack was built instead.

## 2. Isolated test deployment

Use the dedicated test Compose file; it has an isolated MongoDB replica set, database, project, and volume and never reads the root `.env` database URI:

```powershell
docker compose -f docker-compose.test.yml -p powerpoint-isolated-tests up -d --build --wait
```

Run the guarded commands in `TEST_PLAN.md` with `WEB_URL=http://localhost:3001` and `API_URL=http://localhost:4001/api`. Update `TEST_REPORT.md` only with results actually observed.

Stop the test stack without deleting its volume:

```powershell
docker compose -f docker-compose.test.yml -p powerpoint-isolated-tests down
```

Do not add `-v` unless the isolated test database is intentionally disposable.

## 3. Build and verification commands

```powershell
npm run typecheck
npm run build
npm run build:mobile
npm audit
docker compose config --quiet
```

Current results: all above passed; `npm audit` reported zero vulnerabilities. See `TEST_REPORT.md` for failing/outdated integration tests and environment warnings.

The frontend Docker image currently uses Node 22, while `@zxing/library@0.23.0` declares Node `>=24`. The build passed, but review and test a Node-version alignment before the next production dependency/image update. Do not upgrade unrelated packages solely to silence the warning.

## 4. Production services

The existing architecture is documented for:

- MongoDB Atlas: shared persistent business and session database.
- Railway: Express/Prisma backend using `packages/backend/Dockerfile`.
- Vercel: Next.js frontend using `packages/web`.

Equivalent hosts are acceptable only if they support the same MongoDB transactions, Node runtime, HTTPS, cookies, build outputs, and health checks.

### API environment

```text
NODE_ENV=production
PORT=4000
DATABASE_URL=<secret MongoDB URI>
FRONTEND_URL=https://<exact-frontend-origin>
COOKIE_SECURE=true
AUTO_SEED=false
PRISMA_DB_PUSH_ON_START=false
TRUST_PROXY_HOPS=<exact trusted proxy hop count, or 0 when directly exposed>
```

The service exposes `GET /health`. Use a least-privilege database user and exact frontend CORS origin. Never expose `DATABASE_URL` to the browser.

### Web environment

```text
NEXT_PUBLIC_API_URL=/api
BACKEND_API_ORIGIN=https://<api-domain>
```

The Next.js app proxies `/api/*` to `BACKEND_API_ORIGIN`, keeping browser API calls and the HttpOnly session cookie on the frontend's own origin. Set both at build/deployment time and redeploy after changing them. Configure HTTPS for web and API before testing Secure cookies. Local development can continue using `NEXT_PUBLIC_API_URL=http://localhost:4000/api`.

Every page is sent with the security headers in `packages/web/next.config.js`. They stop other sites from showing the app in a frame, and allow the camera (barcodes) and location (signed-in devices) to this app only.

### Native app environment

```text
EXPO_PUBLIC_API_URL=https://<api-domain>/api
EXPO_PUBLIC_WEB_URL=https://<frontend-domain>
```

## 5. Database and migration release control

The backend container can run `prisma db push --skip-generate` only when `PRISMA_DB_PUSH_ON_START=true`. Set it to `false` for production services. Before a production schema change:

1. Snapshot the target and prove restoration into an isolated database.
2. Review the exact Prisma schema diff and all new indexes/constraints.
3. Apply only to a separate test database first.
4. Reconcile record counts, invoice totals, stock, balances, sessions, and reports.
5. Obtain approval for the production release and rollback plan.

Run the reviewed schema operation as a one-off release task against the selected deployment environment (after its provider-native snapshot):

```sh
node node_modules/prisma/build/index.js db push --skip-generate
```

Review the output before continuing. Do not combine an unreviewed schema push with an application restart.

Do not run seed/reset scripts or unreviewed `db push` against production. Monetary fields remain `Float`; any fixed-precision conversion is a separate migration project. See `DATABASE_INTEGRATION_TOMORROW.md` and `DATABASE_SCHEMA_CHANGES.md`.

## 6. Authentication and PWA deployment

- Browser authentication requires the persistent `UserSession` collection and an HttpOnly cookie. Cookie mutations require CSRF.
- Production cookies are Secure and SameSite=None; HTTPS is required.
- Native sessions use `/auth/mobile/login` and SecureStore.
- Legacy JWTs are rejected. Existing clients that stored JWTs must sign in again; supported opaque sessions can be revoked server-side.
- PWA files include `/manifest.webmanifest`, `/sw.js`, app icons, and `/offline`.
- The worker caches only the offline page, icons, and hash-addressed Next.js static assets. It must not cache private APIs or dashboard HTML.
- Physical iOS/Android installation and forced-offline behavior remain to be tested before claiming full PWA readiness.

## 7. CI/CD

`.github/workflows/ci.yml` currently runs dependency installation/audit, Prisma generation, backend/web build, all-package typecheck, mobile bundle, and Compose validation.

Before relying on CI as a release gate, add an isolated test-database job for the repaired API and Playwright suites. Do not run destructive tests against production secrets/infrastructure.

## 8. Backup and recovery

- App JSON export: `GET /api/backup/export`, restricted to owner/manager. It contains sensitive financial/personal data, includes sales and purchase orders, and excludes sessions and passwords.
- App JSON import: owner only, requires `confirm: true`, and replaces the current shop's transactional data. The web app shows what the file holds first, and downloads a copy of the current shop before replacing it. Never use it as a routine deployment step.
- Provider-native snapshots are required for complete database recovery, including sessions and all future models.
- Test restore into an isolated target before relying on any backup.
- Keep source backups and MongoDB backups separate; one does not replace the other.

## 9. Monitoring and secrets

- Use platform error monitoring without logging cookies, bearer secrets, CSRF values, passwords, database URIs, backup contents, or customer financial details.
- The application currently sanitizes unhandled error logs but has no external error-monitoring adapter. Add the provider SDK/DSN only in a separate approved release and verify event redaction before sending production events.
- Restrict backup/log access and encrypt sensitive artifacts.
- Keep demo accounts disabled outside demo environments (`AUTO_SEED=false`) and rotate any credentials used for testing.

## 10. Current release blockers

- Cloud provider, production migration approval, external credentials, and physical PWA/device tests remain pending.

## 11. Password recovery email

For local development, password recovery can use SMTP: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` privately. Port 465 normally uses `SMTP_SECURE=true`; port 587 uses `SMTP_SECURE=false` with STARTTLS. Railway Hobby/Trial/Free blocks outbound SMTP; use its supported HTTPS email integration instead. For Resend, set `RESEND_API_KEY` and `EMAIL_FROM` on the backend service, with a sender address on a verified domain. Do not put credentials in `NEXT_PUBLIC_*`. Set `FRONTEND_URL` to the public web origin so reset links point to the correct app. Redeploy the backend after changing environment variables.

The Prisma User schema adds optional reset-token hash, expiry, and request-throttle fields. Before deploying, review and apply the schema update to the intended MongoDB database. Reset tokens are random, one-time, stored only as SHA-256 hashes, expire after 15 minutes, and successful resets revoke all active sessions. The app logs provider acceptance metadata (not recipients or credentials); provider acceptance does not guarantee inbox delivery. Check the email provider's delivery events and spam folder if mail is accepted but not visible.
