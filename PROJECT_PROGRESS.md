# Project Progress

**Last updated:** 2026-12-13 (mobile browser session proxy fix prepared)  
**Project:** `C:\Users\hazim\PowerPoint`  
**Old reference:** `C:\Projects\electric-shop-ready` is read-only  
**Overall status:** The 14-phase expansion is in progress and is **not complete**.

## 2026-12-13 password recovery email delivery checkpoint

- Root cause identified for hosted recovery mail: backend sent only via SMTP; Railway documentation says SMTP is unavailable on Hobby/Trial/Free plans. This explains why local SMTP can work while hosted requests time out. Railway recommends HTTPS transactional email APIs.
- Added Resend HTTPS API support using private backend-only `RESEND_API_KEY` and `EMAIL_FROM` settings. SMTP remains supported for local development, with a reused transporter and connection/greeting/socket timeouts to avoid long hangs.
- Provider errors clear the one-time reset token and are logged with provider error code only; recipient and credentials are not logged. Provider acceptance metadata is logged, but acceptance does not prove inbox delivery.
- Updated forgot-password copy to avoid promising delivery and to remind users to check spam. Added deployment guidance and environment template entries.
- Modified files: `packages/backend/src/config.ts`, `packages/backend/src/services/password-reset-email.ts`, `packages/backend/src/routes/auth.ts`, `packages/web/src/app/(auth)/forgot-password/page.tsx`, `.env.example`, `packages/backend/.env.example`, `DEPLOYMENT_GUIDE.md`, and `PROJECT_PROGRESS.md`.
- Verification: not run; no build/tests and no email was sent. `git diff --check` still pending.
- Required next steps: create/configure a transactional email provider and verify an authorized sender domain; add `RESEND_API_KEY` and `EMAIL_FROM` as private Railway backend variables; redeploy backend; request one reset and inspect provider delivery events plus Railway backend logs. If provider marks it delivered but it is absent, check spam/junk and mailbox filters.

## 2026-12-13 mobile header and slow records/reports checkpoint

- Removed the duplicate top hamburger on phones; the bottom-tray More action is the single mobile menu entry. The theme toggle remains aligned to the far-right header column on Dashboard.
- Raised the fixed bottom tray above the full-screen right-side drawer and reserved drawer content space so the drawer does not hide the tray.
- Invoice, purchase bill, and payment receipt navigation now seeds React Query with the already-loaded register row, so document pages can display cached details immediately while refreshing in the background.
- Removed the extra payment-history HTTP request from invoice/bill details because those records already include their linked payments; closing the payment form refreshes the document once.
- Added hover/focus/touch prefetch for report tabs so report data starts loading before the tab content is requested.
- Reduced dashboard report payload by selecting only sales fields used by the dashboard and summing current, today, and month values without loading customer and full inventory-item records for those totals.
- Changed stock report movement accounting from scanning every movement once per inventory item to a single pass grouped by item, reducing application-side work from item-count × movement-count to movement-count + item-count.
- Modified files for this checkpoint: `packages/web/src/components/app-shell.tsx`, `packages/web/src/app/globals.css`, `packages/web/src/components/transaction-detail.tsx`, `packages/web/src/components/ui.tsx`, `packages/web/src/app/(dashboard)/sales/page.tsx`, `packages/web/src/app/(dashboard)/purchases/page.tsx`, `packages/web/src/app/(dashboard)/payments/page.tsx`, `packages/web/src/app/(dashboard)/reports/page.tsx`, `packages/backend/src/services/reports.ts`, and `PROJECT_PROGRESS.md`.
- Verification: `git diff --check` passed with only expected Windows LF-to-CRLF notices. No build/tests were run.
- Limit: cached navigation and reduced server computation improve perceived/load time but cannot remove Railway cold starts, Atlas latency, poor connections, or email-provider delivery time. Confirm route timings and report values in the deployed environment before marking performance work fully verified.
- Exact next steps: review diff → check whitespace → build/test only if requested → commit and push when requested → measure invoice/receipt/report timing on the phone after deployment.

## 2026-12-13 deployment issue checkpoint

- Diagnosed mobile Safari login returning to the login page while desktop login worked: browser auth uses an HttpOnly cookie across the Vercel and Railway hostnames. Cross-site cookie restrictions can prevent the phone from retaining/sending that cookie.
- Added a same-origin Next.js `/api/*` rewrite proxy to the backend. Production web API requests should now use `NEXT_PUBLIC_API_URL=/api`; set `BACKEND_API_ORIGIN` to the Railway backend origin (without `/api`). This keeps the browser cookie on the Vercel origin while the proxy forwards API requests.
- Local development keeps using `NEXT_PUBLIC_API_URL=http://localhost:4000/api`; the rewrite proxy is only used when the frontend API base is `/api`.
- Added phone-only typography and spacing adjustments for page headings, dashboard welcome, stat cards, and the login card. Form controls keep a 16px minimum on mobile to prevent iOS Safari's automatic zoom when focused. Desktop and print styles are not targeted.
- Tightened landing hero vertical padding on phone and laptop widths and reduced the phone headline size. Kept form-control font size at 16px on phones so iOS Safari does not auto-zoom into the password field.
- Updated `DEPLOYMENT_GUIDE.md` with the production web variables and proxy behavior.
- Modified files: `packages/web/next.config.js`, `packages/web/src/lib/api.ts`, `packages/web/src/app/globals.css`, `packages/web/src/app/page.tsx`, `packages/web/src/components/auth-shell.tsx`, `DEPLOYMENT_GUIDE.md`, and `PROJECT_PROGRESS.md`.
- Verification: not run in this checkpoint. No build or tests have been claimed.
- Pending: in Vercel set `NEXT_PUBLIC_API_URL` to `/api` and add `BACKEND_API_ORIGIN=https://electric-shopbackend-production.up.railway.app` for Production (and Preview if needed), redeploy, then verify login on iPhone and desktop. Confirm the browser login, refresh, and API calls work before calling this fixed. Review mobile page typography, landing hero spacing, and keyboard zoom on an actual phone after the new frontend deploys.

## Current checkpoint completed

- Reconfirmed target project and preserved the old project as read-only.
- Reviewed current backend, frontend, schema, auth/session behavior, PWA, reports, deployment, tests, and all existing required documentation rather than overwriting prior work blindly.
- Documented current Prisma models, including live `UserSession` and sales/purchase order models.
- Captured 39 pre-change UI screenshots and a machine-readable manifest with no browser runtime errors or captured horizontal overflow.
- Created an additional source archive: `C:\Users\hazim\AppData\Local\Temp\opencode\PowerPoint-pre-expansion-2026-12-12.zip`.
- Created a fully isolated test stack with separate Compose project, database, ports, and MongoDB volume.
- Ran actual build, dependency, Docker, API-script, and Playwright checks and recorded every failure without claiming stale prior passes.
- Reconciled all ten required documents with current source/runtime evidence.
- Added five selectable design styles in Settings: Neumorphism, Glassmorphism, Minimalism, Liquid glass, and Spatial UI. Classic remains the default.
- Kept Light, Dark, and System color modes independent from design style; both preferences persist on the device and are applied before the first page render.
- Scoped appearance styling to screen media so the print/PDF layout remains separate.
- Ran backend/web/mobile typecheck and backend/web production build after appearance changes: PASS.
- Docker access was denied by the Docker Desktop named pipe. Main-stack rebuild, health confirmation, and post-change UI comparison remain pending.
- Expanded search across inventory details, party contact identifiers, transaction/payment references, linked parties and items, notes, and exact numeric amounts/prices/stock. Inventory pickers now query the server so results reach beyond the first 100 records.
- Added editing for draft and confirmed sales/purchase orders, with existing fields and lines prefilled. Updates use existing shop-scoped APIs and do not change stock.
- Backend and web TypeScript checks after these changes: PASS. Full API and browser regression suites were not rerun for this checkpoint.
- Web production build after order fulfillment: PASS; all 40 app routes emitted, including both order edit routes.
- Added partial sales and purchase order fulfillment with per-line remaining quantities, linked transaction documents, proportional discount allocation, idempotent request IDs, and guarded updates against concurrent stale writes.
- Added fulfillment history and remaining-quantity cancellation to order details; extended backup restore to remap order-line and linked transaction IDs.
- Added isolated order workflow coverage for partial/complete fulfillment, duplicate request retry, over-fulfillment rejection, stock/balance totals, and backup history remapping. The test has not run because Docker access is unavailable in this shell.
- Prisma schema validation/client generation, backend/web/mobile typechecks, backend production build, and web production build passed after the fulfillment source changes. The latest manifest contains 40 app routes (31 static pages were generated).
- Retried the isolated API, web, and MongoDB ports; all were unreachable. `docker compose -p powerpoint-expansion-test ps` is still denied by `npipe:////./pipe/dockerDesktopLinuxEngine`. No database mutation or push was attempted.
- Synced the implementation, feature detection, schema, API, pending-work, test, and progress documents to describe fulfillment as source implemented and runtime unverified.
- Updated Compose so a root `.env` `DATABASE_URL` can override the local MongoDB URL without changing the default local setup. Added an Atlas test setup guide and explicit online storage recommendation; no URI or credentials were added.
- Updated the root `.env` database path to `Power-Point` (credentials kept private) and explicitly mapped the Prisma `Shop` model to the existing `Shop` collection. User chose a fresh start after deleting the old database.
- Reviewed backend Prisma models/services/routes and source scripts for Mongoose/raw collection usage; business access uses Prisma model queries/aggregates, so no separate collection-name references needed edits.
- Rotated Atlas credentials were verified using a read-only Prisma ping/list-collections/count query: database `Power-Point` is reachable, `Shop` exists, and it was empty.
- Wrote a uniquely named temporary document into the existing `Shop` collection, read it back, and removed only that exact temporary document. Final `Shop` count remained 0.
- Ran `prisma db push --skip-generate` against the confirmed-empty `Power-Point` database. Schema and indexes are in sync; 16 additional Prisma model collections were created alongside the existing `Shop` collection. No business records were seeded.
- Backend Prisma schema validation, backend typecheck, Prisma client generation, and backend build passed. Starting the HTTP API locally was blocked by `listen EACCES` on port 3001, so API `/health` was not checked in this shell.

## Actual verification status

| Check | Result |
|---|---|
| Backend/web/mobile TypeScript | PASS |
| Backend/web production build | PASS; latest web build emitted 40 app routes |
| Backend/web/mobile typecheck after partial fulfillment | PASS; rerun this checkpoint |
| Prisma validate/generate after partial fulfillment | PASS; validation used a placeholder local URL, no database push |
| Order test syntax | PASS (`node --check scripts/order-test.mjs`) |
| Order workflow test | NOT RUN; Docker API denied at the Desktop named pipe |
| Atlas connectivity | PASS; read-only Prisma ping and target collection/count check |
| Safe write/read/cleanup | PASS; temporary Shop document created, read, and only that document removed; final count 0 |
| Atlas schema push | PASS; fresh database schema/indexes synced; no business records seeded |
| Backend HTTP health endpoint | NOT RUN; local port bind returned EACCES |
| Expo Android bundle | PASS |
| `npm audit` | PASS; 0 reported vulnerabilities |
| Main Compose health | PASS |
| Isolated Compose build/health | PASS |
| UI baseline | PASS; 39 screenshots, no captured runtime errors |
| API smoke/workflow/custom/backup scripts | FAIL at outdated bearer-token setup; business assertions did not complete |
| Five Playwright scenarios | ALL FIVE currently failed overall; exact causes in `TEST_REPORT.md` |
| Cloud connection/migration/deployment | NOT RUN; approval/provider pending |
| Physical PWA/device and external provider tests | NOT RUN |
| Appearance theme typecheck/build | PASS; 31 static pages generated in that earlier build |
| Appearance runtime screenshot comparison | PENDING; Docker socket unavailable in this shell |

The browser failures involve outdated selectors, numeric supplier indexes, localStorage JWT expiry assumptions, GST setup, and PDF copy expectations. Two additional sale workflows completed before the purchase selector failure; those individual steps do not make the overall scenario a pass.

## Existing modular work retained

- Sales, purchases, GST/non-GST, discounts, drafts, cancellation, stock, payments, balances, party statements, expenses, users, settings, and JSON backup.
- Invoice/statement/report PDF, selected CSV exports, print, WhatsApp/email drafts, and barcode scanning.
- Cash book, day book, stock valuation, stock movements, and trade analytics.
- Opaque server-side sessions, active-device page, CSRF source, and native SecureStore.
- PWA manifest/icons/offline fallback/restricted static caching.
- Sales/purchase order models, shop-scoped numbering, services/routes, list/new/detail/edit pages, confirmation/cancellation, full and partial fulfillment, linked-document history, and backup remapping source.

## Current implementation checkpoint

### Modified files

- Backend search: `packages/backend/src/routes/items.ts`, `parties.ts`, `sales.ts`, `purchases.ts`, `payments.ts`, `expenses.ts`; `packages/backend/src/services/reports.ts`.
- Web search: `packages/web/src/components/dashboard-search.tsx`, `order-form.tsx`, `order-detail.tsx`; dashboard list pages, `packages/web/src/app/(dashboard)/reports/page.tsx`, and `packages/web/src/lib/services.ts`.
- Order edit pages: `packages/web/src/app/(dashboard)/sales-orders/[id]/edit/page.tsx` and `packages/web/src/app/(dashboard)/purchase-orders/[id]/edit/page.tsx`.
- Payment receipt from preceding checkpoint: `packages/web/src/lib/pdf.ts`, `packages/web/src/app/(dashboard)/payments/page.tsx`, and `packages/web/src/app/(dashboard)/payments/[id]/page.tsx`.
- Partial fulfillment: `packages/backend/prisma/schema.prisma`, `packages/backend/src/validations/order.ts`, `packages/backend/src/services/orders.ts`, `packages/backend/src/routes/orders.ts`, `packages/backend/src/services/backup.ts`, `packages/web/src/lib/orders.ts`, `packages/web/src/components/order-detail.tsx`, `packages/web/src/components/order-list.tsx`, and `scripts/order-test.mjs`.
- Checkpoint documentation: `PROJECT_PROGRESS.md`, `API_DOCUMENTATION.md`, `DATABASE_SCHEMA_CHANGES.md`, `FEATURE_DETECTION_REPORT.md`, `FEATURE_IMPLEMENTATION_REPORT.md`, `PENDING_INTEGRATIONS.md`, and `TEST_REPORT.md`.
- Cloud connection support: `docker-compose.yml` and `DATABASE_INTEGRATION_TOMORROW.md`.
- MongoDB rename: root `.env` database URI path and `packages/backend/prisma/schema.prisma` explicit `Shop` collection mapping.

### Known issues and limits

- Partial fulfillment is implemented in source, but its isolated API workflow and backup restore assertions have not executed. Do not treat it as runtime verified until those tests pass.
- Atlas is connected through the private root `.env` URI; the user rotated the database password. Do not print or share the URI.
- Atlas database was intentionally initialized as a fresh start; prior deleted records were not recovered and no seed data was added.
- Search covers relevant text fields and exact numeric matches. Formatted phone numbers can require matching the stored digit/text representation.
- Main-stack rebuild and UI comparison remain blocked until Docker Desktop named-pipe access is available in this shell. A read-only `docker compose -p powerpoint-expansion-test ps` retry returned permission denied.
- Existing isolated API/browser scenarios remain failing as recorded in `TEST_REPORT.md`; this checkpoint only reran backend/web TypeScript checks.

## 14-phase status

| Phase | State | Current evidence / remaining work |
|---|---|---|
| 1. Project inspection | Complete for current checkpoint | Full audit and individual feature matrix updated. |
| 2. UI preservation | Partial | 39 screens captured; appearance settings were added as requested. Compare all 39 screens after rebuilding the main stack. |
| 3. Business features | Partial | Order editing and partial fulfillment source are implemented; isolated workflow verification, returns/credits, durable stock history, advanced accounting, and other modules remain. |
| 4. Sessions/devices | Partial | Opaque sessions are revocable; explicit runtime revocation/CSRF tests remain. Legacy JWTs are rejected; old clients must reauthenticate. |
| 5. PWA/mobile | Partial | Source/build/baseline present; physical install/offline tests pending. |
| 6. Database/backend | Partial | Fresh Atlas `Power-Point` database connected, schema/indexes applied, safe temporary read/write verified; production hosting/deployment and application HTTP health remain pending. |
| 7. Financial accuracy | Partial | Decimal calculations exist; `Float` persistence and full precision migration pending. |
| 8. External integrations | Architecture prepared; providers inactive | Server-side provider contracts and readiness rule added. No external credentials/adapters or successful real provider tests; see `INTEGRATION_ARCHITECTURE.md`. |
| 9. Security | Scoped source fixes complete; operational checks pending | Cookie mutation Origin checks, secret defaults, proxy trust, login throttle, logs, image assets hardened. Atlas grants, HTTPS runtime tests, shared rate-limit store, and legacy bearer token revocation remain. |
| 10. Automated testing | Test harness improved; runtime suite blocked | Isolated Compose target added. 3 security tests, all typechecks, backend/web production build and Compose validation passed. API/browser suite could not start because Docker pipe access was denied. |
| 11. Deployment preparation | Prepared; not deployed | Production env rules, schema release gate, health, HTTPS/cookie/CORS, backup/restore and monitoring instructions updated. No cloud host or deployment activated. |
| 12. Work without cloud DB | Substantial checkpoint complete | Audit, UI baseline, docs, test infrastructure complete; more local modules possible. |
| 13. Incremental strategy | In progress | Stop at clean checkpoints; do not rush or silently skip features. |
| 14. Required documentation | All 10 files present and updated | Continue updating with each actual implementation/test result. |

## Next safe steps

1. Start only the disposable test stack in `TEST_PLAN.md`; do not run mutating suites against the main stack or Atlas.
2. Run the guarded API and Playwright suites on ports 4001/3001 and fix failures while recording actual outputs.
3. Continue the pending returns/credit-note, accounting, inventory-ledger, and remaining local modules after the test checkpoint.
4. Compare the rebuilt UI against the 39-screen baseline when Docker is reachable.
5. Verify Atlas roles/network/TLS/snapshots in the Atlas console; do not expose credentials in chat or documentation.
6. Keep real provider activation and production deployment pending provider setup, sandbox checks, and explicit approval.

## Phase 8–11 completed checkpoint — 2026-12-12

### Completed in this checkpoint

- Phase 8: added server-side contracts for WhatsApp, SMS, email, payments/webhooks, e-invoice/e-way bill, and online-store sync. Provider credential presence cannot set `active=true`; local barcode/PDF/CSV/browser print capabilities are described accurately. Real provider adapters, credentials, tests, XLSX, and thermal protocols remain pending.
- Phase 9: exact allowed Origin is required on cookie-backed writes; opaque sessions also require timing-safe CSRF tokens. Retired JWT acceptance/issuance and removed its dependency so every supported session is revocable; disabled trusted proxies unless explicitly configured; lowered failed-auth limit to 10 per 15 minutes per process; sanitized API and seed error logs; and validated image URL/PNG input. Existing JWT-only clients must sign in again.
- Phase 10: added `docker-compose.test.yml`, security unit tests, guarded session test Origin handling, CI execution of security tests, and a coverage plan. Runtime API/Playwright checks are not reported as passing.
- Phase 11: startup schema sync can be disabled with `PRISMA_DB_PUSH_ON_START=false`; deployment guide now requires a separately reviewed schema release step and documents production environment, HTTPS, persistent sessions, CORS, health, monitoring, backups, restore, and rollback prerequisites.

### Modified files

- Backend: `packages/backend/src/config.ts`, `app.ts`, `middleware/auth.ts`, `middleware/error.ts`, `middleware/rateLimit.ts`, `index.ts`, `seed.ts`, `prisma/seed.ts`, `types.ts`, `routes/auth.ts`, `validations/shop.ts`, new `security/assets.ts`, new `integrations/contracts.ts`, new `test/security.test.ts`, `docker-entrypoint.sh`, `.env.example`, and `package.json`.
- Root: `.env` (removed obsolete JWT secret setting; database URI remains private), `package.json`, `package-lock.json`, `.env.example`, `docker-compose.yml`, new `docker-compose.test.yml`, `.github/workflows/ci.yml`, `scripts/session-test.mjs`, `README.md`, `API_DOCUMENTATION.md`, `DATABASE_INTEGRATION_TOMORROW.md`, `EXISTING_PROJECT_AUDIT.md`, `FEATURE_DETECTION_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `INTEGRATION_ARCHITECTURE.md`, `SECURITY_REVIEW.md`, `TEST_PLAN.md`, `TEST_REPORT.md`, `PENDING_INTEGRATIONS.md`, and `PROJECT_PROGRESS.md`.

### Backup and verification

- Before these edits: complete backup at `C:\Users\hazim\Project_Backup_Before_Phases_8_11_12-12-2026`; 206 source files copied, 206 present, 0 missing, hidden `.env` included, generated folders excluded.
- `npm run test:security`: PASS (3/3).
- `npm run typecheck`: PASS (backend, web, mobile).
- `npm run build`: PASS after session-token retirement (backend and Next.js production build; 39 route entries).
- Isolated test Compose config: PASS.
- Isolated test stack launch: BLOCKED by Docker Desktop named-pipe permission denial before any test container started. No broad integration, browser, Atlas mutation, or production test ran.

### Remaining and exact next steps

1. In PowerShell with Docker Desktop available, start only the test target: `docker compose -f docker-compose.test.yml -p powerpoint-isolated-tests up -d --build --wait`.
2. Run guarded suites in `TEST_PLAN.md` against ports 4001/3001; record actual output in `TEST_REPORT.md` and fix failures.
3. Confirm Atlas database-user grants, IP allowlist, TLS, snapshot, and restore outside this repository; the code cannot inspect provider permissions.
4. Add actual vendor adapters only after provider choice/credentials and test in provider sandbox; leave production deployment stopped pending approval.

## Dashboard personalization checkpoint — 2026-12-13

- Greeting now uses the signed-in user's first name, with staggered word reveal, a subtle animated gold aura/orbit, and reduced-motion support.
- App top bar now centers the configured shop name in the existing display font; the page breadcrumb stays on the left and controls stay on the right.
- Modified: `packages/web/src/app/(dashboard)/dashboard/page.tsx`, `packages/web/src/components/app-shell.tsx`, `packages/web/src/app/globals.css`, `PROJECT_PROGRESS.md`.
- Pre-change backup: `C:\Users\hazim\Project_Backup_Before_Dashboard_12-13-2026` (213 files, hash-verified, no missing files, `.env` included).
- No automated tests or build were run for this visual change.

## Documentation map

- Architecture/current state: `EXISTING_PROJECT_AUDIT.md`
- Every requested feature/status: `FEATURE_DETECTION_REPORT.md`
- UI baseline/preservation: `EXISTING_FEATURES_PRESERVATION_REPORT.md`
- Implementation history/current checkpoint: `FEATURE_IMPLEMENTATION_REPORT.md`
- Schema state/future changes: `DATABASE_SCHEMA_CHANGES.md`
- Cloud handoff: `DATABASE_INTEGRATION_TOMORROW.md`
- API surface: `API_DOCUMENTATION.md`
- Actual tests: `TEST_REPORT.md`
- Deployment: `DEPLOYMENT_GUIDE.md`
- Pending providers/modules/defects: `PENDING_INTEGRATIONS.md`

## Password recovery checkpoint — 2026-12-13

### Completed

- Added public forgot-password and reset-password API routes with generic account-enumeration-resistant responses, a five-attempt/15-minute IP rate limit, one-minute per-account resend cooldown, 32-byte random one-time tokens stored only as SHA-256 hashes, and 15-minute expiry.
- Password reset validates the existing password policy, clears reset credentials atomically, hashes the new password with bcrypt cost 12, and revokes the user's active sessions.
- Added SMTP delivery adapter and environment configuration. Recovery endpoint reports SMTP unavailable until all required settings exist; sending failures are sanitized in logs and reset credentials are cleared.
- Added forgot/reset screens and login link. Reset token is removed from the browser address bar after load.
- Added optional Prisma user fields and a token-hash index. Deployment guide explains SMTP and schema rollout.

### Modified files

- `packages/backend/prisma/schema.prisma`
- `packages/backend/src/config.ts`
- `packages/backend/src/middleware/rateLimit.ts`
- `packages/backend/src/routes/auth.ts`
- `packages/backend/src/services/password-reset-email.ts` (new)
- `packages/backend/src/validations/auth.ts`
- `packages/backend/package.json`, root `package-lock.json`
- `packages/backend/.env.example`, root `.env.example`, `docker-compose.yml`
- `packages/web/src/app/(auth)/forgot-password/page.tsx` (new)
- `packages/web/src/app/(auth)/reset-password/page.tsx` (new)
- `packages/web/src/app/(auth)/login/page.tsx`
- `packages/web/src/components/auth-shell.tsx`
- `packages/web/src/lib/services.ts`
- `DEPLOYMENT_GUIDE.md`, `PROJECT_PROGRESS.md`

### Backup, verification, and pending actions

- Pre-change backup: `C:\Users\hazim\Project_Backup_Before_Password_Recovery_12-13-2026` (213 files copied and verified; `.env` retained in the secure backup; generated folders excluded).
- Lockfile update succeeded with `npm install --package-lock-only --ignore-scripts --workspace packages/backend`.
- Automated tests and builds were not run.
- SMTP credentials are not configured, so real email delivery is not active yet. Set the six SMTP variables privately, set `FRONTEND_URL`, and restart/rebuild backend.
- Review/apply Prisma schema changes to the intended database before production rollout. Do not deploy until the schema and SMTP settings are ready.
- Exact next steps: configure SMTP privately → apply Prisma schema change to the intended database → rebuild/restart backend and frontend → request a recovery email and verify one-time expiry/session revocation.

## Mobile experience and brand transition checkpoint — 2026-12-13

### Completed

- Replaced the root marketing page with a focused brand intro: the animated logo appears first, followed by the shop name and Sign in / Create account actions.
- Reused that animated logo in the workspace restoration loader. Its entrance is 0.32 seconds with one short 0.48-second ring sweep, and it no longer shows an endless spinner; reduced-motion preferences are respected.
- Added a persistent phone bottom bar for Home, Sales, Inventory, Customers, and More. More opens the existing role-filtered navigation for the remaining sections.
- Added small-screen record cards alongside the desktop tables, reduced mobile dashboard spacing and text scale, and converted sale/purchase line rows into labeled touch-friendly cards.
- Kept transaction completion actions visible above the bottom navigation while scrolling and preserved safe-area spacing for phones.

### Modified files

- `packages/web/src/app/page.tsx`
- `packages/web/src/app/globals.css`
- `packages/web/src/app/(dashboard)/dashboard/page.tsx`
- `packages/web/src/components/app-shell.tsx`
- `packages/web/src/components/shared.tsx`
- `packages/web/src/components/transaction-form.tsx`
- `packages/web/src/components/ui.tsx`
- `PROJECT_PROGRESS.md`

### Verification and pending

- No automated tests or build were run, as requested by the project workflow.
- Pending: inspect the updated portal, login/restoration transition, navigation, list cards, and sale/purchase flow on a real phone and narrow desktop viewport; adjust any page-specific overflow or sticky action overlap found there.
- Exact next step: review the changed screens in the deployed preview after committing and deploying these changes; report visual issues with screenshots for targeted corrections.

## Mobile header and navigation refinement — 2026-12-13

### Completed

- Removed the theme and account dropdowns from the phone header and replaced them with a direct Business profile settings button. Desktop header controls remain available at desktop breakpoints.
- Kept Home, Sales, Inventory, and Customers in the bottom tray, with all other role-authorized sections available from the three-line More menu.
- Styled the bottom tray as a floating rounded surface with safe-area spacing, app-theme translucency, and a small gap from the screen edge so it avoids phone browser controls.
- Reduced mobile header height to 52px, matched its translucent gradient to the active app theme, and rounded the shell/header top corners. The existing page spacing avoids adding a large blank area around the island/status region.
- Raised the sticky sale/purchase actions above the floating tray.

### Modified files

- `packages/web/src/components/app-shell.tsx`
- `packages/web/src/app/globals.css`
- `PROJECT_PROGRESS.md`

### Verification and pending

- No tests or build were run.
- Pending: check the floating tray and top safe area in iOS Safari and Android Chrome, including browser toolbar expanded/collapsed states; tune the bottom inset if a device still overlaps it.

## iPhone-style top navigation refinement — 2026-12-13

### Completed

- Added a compact back arrow at the top left on phones; the three-line More navigation remains in the bottom tray.
- Added a scroll-aware top-bar material: at the top it stays lightly translucent, and while scrolling it increases blur/translucency and fades softly into the content edge. Motion respects reduced-motion settings.
- Enabled viewport safe-area support and padded the top bar by the device safe-area inset so the glass background extends behind the Dynamic Island/status region while controls remain below it.
- Kept the app's active theme colors and gold accent in the material rather than using a flat solid header.

### Modified files

- `packages/web/src/components/app-shell.tsx`
- `packages/web/src/app/globals.css`
- `packages/web/src/app/layout.tsx`
- `PROJECT_PROGRESS.md`

### Verification and pending

- No tests or build were run.
- Pending: verify top safe-area placement, back behavior, and scroll blur on an actual iPhone/Safari and Android phone browser. Apple’s scroll-edge guidance recommends using blur as a functional separation for floating bars, not as a decorative overlay; this implementation uses a single soft edge under the sticky top bar.

## Customer billing, search, loading and barcode scan checkpoint — 2026-12-13

### Completed

- Added a Create invoice action from customer rows and customer details. It opens a new sale with that customer preselected; the action is hidden for roles that cannot create sales.
- Added a customer search picker to new sales, including saved customers, walk-in, and custom customer. The product lookup remains searchable by item fields, and its inventory request is deferred until the picker is opened.
- Made API searches case-insensitive and token-based across parties, items, users, sales, purchases, payments, expenses, and orders. Each query word can match a different field, so middle/last name fragments and reordered words work. Stock report filters use the same matching behavior.
- Reduced customer detail's initial request load by fetching sales, payment, and statement data only when the respective tab is opened; failed statement lookup falls back to sales and payment data.
- Kept the session restoration check from blocking the UI on background revalidation, and reused cached search results for sale item/customer pickers.
- Restricted the camera decoder to common retail barcode formats (EAN, UPC, Code 128/39/93, ITF, Codabar) and QR/Data Matrix codes; it does not use text/OCR recognition. Camera preview is responsive on mobile and desktop, has a centered scan frame, requests a rear camera and 720p/1280p ideal capture, and applies continuous autofocus and 1.5x hardware zoom when supported. CSS framing provides a modest zoom fallback.

### Modified files for this checkpoint

- `packages/backend/src/utils/search.ts` (new)
- `packages/backend/src/routes/expenses.ts`
- `packages/backend/src/routes/items.ts`
- `packages/backend/src/routes/orders.ts`
- `packages/backend/src/routes/parties.ts`
- `packages/backend/src/routes/payments.ts`
- `packages/backend/src/routes/purchases.ts`
- `packages/backend/src/routes/sales.ts`
- `packages/backend/src/routes/users.ts`
- `packages/web/src/app/(dashboard)/customers/page.tsx`
- `packages/web/src/app/(dashboard)/customers/[id]/page.tsx`
- `packages/web/src/app/(dashboard)/items/page.tsx`
- `packages/web/src/components/item-form.tsx`
- `packages/web/src/components/transaction-form.tsx`
- `packages/web/src/lib/barcode-scanner.ts`
- `packages/web/src/lib/services.ts`
- `packages/web/src/lib/utils.ts`
- `packages/web/src/app/globals.css`
- `packages/web/src/components/app-shell.tsx`
- `PROJECT_PROGRESS.md`

### Verification, pending work and known limits

- `git diff --check` completed without whitespace errors. Git printed expected LF-to-CRLF notices for files in this Windows checkout.
- Automated tests and builds were not run under the current project workflow.
- Camera zoom and focus controls are device-dependent: unsupported hardware controls are skipped, and cameras may still need adequate light and a close, steady barcode. A USB scanner or manual code entry remains available.
- Pending: run the app locally, verify all changed search pages and customer-prefilled sales, and exercise barcode scans on a laptop webcam and phone camera. Check Railway/Vercel deployment logs after the changes are pushed and deployed.
- Exact next steps: review changes → run the app and validate on actual devices → commit and push → let Railway/Vercel redeploy → check real-device behavior and logs.

## App responsiveness and refresh refinement — 2026-12-13

### Completed

- Changed shared React Query defaults to refresh cached data on page mount, refetch after browser focus or network reconnection, keep cached results for five minutes, and retry a failed request once after a short delay.
- On in-app route changes, invalidates and refreshes active data queries while keeping already-rendered cached content on screen. Session validation is excluded from route-triggered refreshes. Customer profile subtabs now fetch when opened and refetch on each activation.
- Avoided showing redundant “searching” labels when cached search results are already visible.
- Added upward swipe-to-dismiss for notifications, with a short upward exit animation and safe-area positioning for phones.

### Modified files for this checkpoint

- `packages/web/src/components/providers.tsx`
- `packages/web/src/components/app-shell.tsx`
- `packages/web/src/components/shared.tsx`
- `packages/web/src/components/dashboard-search.tsx`
- `packages/web/src/components/transaction-form.tsx`
- `packages/web/src/app/(dashboard)/customers/[id]/page.tsx`
- `packages/web/src/app/globals.css`
- `PROJECT_PROGRESS.md`

### Verification, pending work and known limits

- `git diff --check` passed after this checkpoint. No automated tests or build have been run.
- This improves perceived response speed and freshness while using cached data; it cannot make a slow Railway response, cold start, database query, or weak phone network physically faster. If those are still slow after deploy, compare API response times and Railway service logs.
- Exact next steps: review diff → verify data remains visible while route/subtab refresh runs → check toast swipe and safe-area placement on iPhone/Android → deploy and compare API timings.
## Mobile app polish and loading responsiveness — 2026-12-13

### Completed

- Reworked the mobile navigation into a full-screen drawer that slides in from the right, closes on route selection/backdrop tap, and locks page scrolling while open.
- Kept a translucent fixed header under the phone safe-area. Dashboard uses the shop logo as the profile/settings shortcut and exposes a theme toggle; other pages use a transparent back control. The fixed bottom tray now meets the screen edge and accounts for the safe-area.
- Tightened shared mobile page headings, action spacing, form-control sizes, scanner frame proportions, and inventory filter/card layouts. Inventory cards now prioritize stock, selling price, status, and category, with secondary details expandable. Empty-header row actions stay in a dedicated corner.
- Enlarged the workspace restoration mark and text and added a restrained entrance/progress animation that respects reduced-motion preferences.
- Improved perceived navigation speed by removing the route-change effect that invalidated all active queries, retaining cached results for 15 seconds, and refreshing stale results in the background. Order item search now loads only when the picker is opened and requests 30 results instead of 100.

### Modified files

- `packages/web/src/components/app-shell.tsx`
- `packages/web/src/components/providers.tsx`
- `packages/web/src/components/shared.tsx`
- `packages/web/src/components/ui.tsx`
- `packages/web/src/components/order-form.tsx`
- `packages/web/src/app/(dashboard)/items/page.tsx`
- `packages/web/src/app/globals.css`
- `PROJECT_PROGRESS.md`

### Verification, pending work, and known limits

- `git diff --check` is the only verification planned for this checkpoint. Automated tests and production builds have not been run.
- Actual iPhone Safari and Android device rendering, safe-area fit, menu scrolling, barcode camera framing, and route timing still need hands-on verification. This workspace session cannot simulate those physical devices or guarantee upstream Railway/database response speed.
- No deployment or Git push was performed.
- Exact next steps: review the diff → verify on a phone and desktop → commit and push → confirm Railway/Vercel deployments → compare navigation and API timings after deployment.

## Data entry, overlays, security review and capacity checkpoint — 2026-12-15

### Completed

- Constrained date, date-time and time inputs to their parent width, including Safari’s native date value and picker indicator, to stop date controls overflowing cards and dialogs.
- Raised modal, dropdown and notification layers above the fixed mobile navigation and app trays. The dashboard top tray now uses an opaque theme surface rather than blurring its own text and controls.
- Normalized API errors to show stable error names/codes (including validation, authorization, conflict and server failures) alongside the readable message.
- Set GST defaults for new items, custom items, shop settings, backups and seed settings to 0%. HSN lookup now only suggests a rate; it does not silently apply tax. The GST switch is available for both sales and purchases and totals stay at zero until enabled.
- Custom customers entered during a sale are now found by phone or case-insensitive name, or created in the same transaction, then linked to the invoice and customer ledger.
- Added shop-scoped duplicate-barcode checks that return the existing item details, plus an “Open existing item” action. Added an additive `BarcodeAssignment` model with a unique `(shopId, barcodeKey)` constraint, normalized case-insensitive keys, and transactional reservation writes to prevent concurrent duplicate creation. Backup restore and seed cleanup include this reservation collection.
- Added a role-limited “Edit stock only” action for inventory, separate from price and item-detail editing.
- Made dashboard stat cards links to the related records/reports and added per-invoice gross profit to recent sales for OWNER accounts only. The dashboard report now limits financial history to the reporting month and uses database aggregates for purchase/expense totals; item reads select only fields needed by the dashboard.
- Session records now display a friendly browser/device description and the client time zone. The time zone is explicitly only display metadata; the app does not claim physical location.
- Inspected changed authorization and tenant-scoping paths. Dashboard profit is returned only when the authenticated role is OWNER, and barcode queries are scoped to the authenticated shop. This was a focused code review, not a penetration test.

### Modified files

- `packages/backend/prisma/schema.prisma`
- `packages/backend/src/app.ts`
- `packages/backend/src/routes/items.ts`
- `packages/backend/src/routes/reports.ts`
- `packages/backend/src/seed.ts`
- `packages/backend/src/services/backup.ts`
- `packages/backend/src/services/reports.ts`
- `packages/backend/src/services/sales.ts`
- `packages/backend/src/services/sessions.ts`
- `packages/backend/src/validations/item.ts`
- `packages/web/src/app/(dashboard)/dashboard/page.tsx`
- `packages/web/src/app/(dashboard)/items/page.tsx`
- `packages/web/src/app/(dashboard)/sessions/page.tsx`
- `packages/web/src/app/(dashboard)/settings/page.tsx`
- `packages/web/src/app/globals.css`
- `packages/web/src/components/custom-item-modal.tsx`
- `packages/web/src/components/item-form.tsx`
- `packages/web/src/components/transaction-form.tsx`
- `packages/web/src/components/ui.tsx`
- `packages/web/src/lib/api.ts`
- `packages/web/src/lib/errors.ts`
- `packages/web/src/lib/types.ts`

### Verification, pending tasks and known issues

- `npm run build` passed for backend and web on 2026-12-15. `git diff --check` passed; Git only printed expected LF-to-CRLF notices for this Windows checkout. No feature-level automated tests or production database writes were run.
- **Required before deployment:** apply the additive Prisma schema change so MongoDB creates the `BarcodeAssignment` collection and unique index. Production currently logs `PRISMA_DB_PUSH_ON_START is disabled`; do not enable automatic schema pushes blindly. Use the project’s reviewed release/migration step first. Existing items are checked during normal create/update, but duplicates already present in the collection need a data cleanup/backfill before relying on reservation enforcement for those records.
- Physical location cannot be derived from a time zone. Showing real locations needs an explicit location permission or a chosen Geo-IP provider; neither is added here.
- Security review covered the changed code only. It is not a guarantee that the entire application cannot be hacked; remaining security work requires a complete endpoint audit, dependency review and authorized security testing.
- **10,000 simultaneous users is not verified or promised.** A production-ready capacity claim needs load tests against a separate environment, Railway resource/replica capacity, MongoDB Atlas tier and connection limits, observability, and likely distributed caching/rate-limit/session infrastructure. No load test was run against production.
- Not pushed or deployed. Device-specific date layout, navigation overlay behavior, saved-customer flows, barcode races, role visibility and live performance still need hands-on acceptance checks in a staging deployment.
- Exact next steps: review the diff → apply the reviewed additive MongoDB schema/index update on staging and backfill existing barcode reservations after checking for duplicate barcodes → run feature and security tests on staging → load-test a separate environment toward 10,000 simultaneous users and tune hosting/Atlas resources → inspect staging on iPhone Safari and desktop → commit/push and deploy only after the schema and acceptance checks pass.

## Continuous barcode scanning and device location — 2026-12-15

### Completed

- Camera scanners now stay open after a successful read. The scanner re-arms after the barcode leaves the camera view, so the same barcode held in front of the camera is not added repeatedly, while the next item can be scanned without reopening the camera.
- Successful barcode additions/lookups play a short confirmation beep. Audio is prepared from the explicit camera-button gesture for mobile browser autoplay policies.
- Browser profiles now keep a random local device ID and send it as non-authentication metadata. Signing in again from the same browser profile revokes its prior active session for the same account, so new sessions do not accumulate duplicate active-device records.
- Added an explicit “Share location” action for the current session. The browser requests geolocation permission only after the user clicks; approved latitude, longitude, accuracy and timestamp are stored on that active session and shown in the device list. Location is not fetched silently.

### Modified files

- `packages/backend/prisma/schema.prisma`
- `packages/backend/src/app.ts`
- `packages/backend/src/routes/auth.ts`
- `packages/backend/src/services/sessions.ts`
- `packages/web/src/app/(dashboard)/items/page.tsx`
- `packages/web/src/app/(dashboard)/sessions/page.tsx`
- `packages/web/src/components/transaction-form.tsx`
- `packages/web/src/lib/api.ts`
- `packages/web/src/lib/barcode-scanner.ts`
- `packages/web/src/lib/services.ts`
- `PROJECT_PROGRESS.md`

### Verification, pending tasks and known issues

- `npm run build` passed for backend and web on 2026-12-15. Feature-level tests, camera hardware tests and browser geolocation permission tests were not run.
- Production needs the reviewed Prisma schema update before the additional session fields are available. This change is additive, but deployment must apply the schema before the backend begins reading/writing these fields.
- Geolocation requires HTTPS and browser permission; some devices return approximate coordinates or reject access. The app stores coordinates only after an explicit click. Users can clear/revoke browser location permission in browser settings.
- Device deduplication identifies the same browser profile through local storage. Different browsers/profiles on the same physical phone are separate device identities. Legacy sessions created before the device ID exists may remain in the active list until they expire or are signed out.
- Exact next steps: apply the additive schema update on staging → deploy to staging → verify successive scans and beep on a phone and USB scanner → approve location in Safari/Chrome and verify coordinates are saved → sign in twice in one browser profile and confirm there is only one active session → review and then push/deploy.


## Compact record UI and cross-page polish — 2026-12-15

### Completed

- Dashboard figures no longer truncate with ellipses; values can wrap inside narrow cards while retaining tabular number styling.
- All shared record tables now show a compact summary first on phone and desktop. Other fields remain available through “Show details” / “More” expansion.
- Date and time inputs are constrained to their parent width, including WebKit date text and calendar indicator sizing.
- Toast notifications render in a portal above the dashboard blur and navigation stacking contexts.
- Global top tray and its centered scrolling title are layered above app content and the soft blur edge.
- Added an authenticated, shop-scoped exact barcode lookup. Item creation checks scanned or typed barcode values immediately and shows an existing item inline and in the existing-item dialog before save.
- Custom sale items are now saved to the Items catalogue with zero stock before being added to the current invoice.
- Sale and purchase register/dashboard refetches now run in the background after a successful save instead of delaying navigation.
- App viewport now disables pinch zoom as requested.
- Barcode controls remain before the associated Inventory and sale/purchase item lists.

### Modified files

- packages/backend/src/routes/items.ts
- packages/web/src/app/globals.css
- packages/web/src/app/layout.tsx
- packages/web/src/components/custom-item-modal.tsx
- packages/web/src/components/item-form.tsx
- packages/web/src/components/shared.tsx
- packages/web/src/components/transaction-form.tsx
- packages/web/src/components/ui.tsx
- packages/web/src/lib/services.ts
- PROJECT_PROGRESS.md

### Verification, pending tasks and known issues

- npm run build passed for backend and web on 2026-12-15 after these edits. No browser/device acceptance tests, barcode-camera hardware tests, or timing benchmarks were run.
- Save operations still require successful server and database responses. Background refresh removes avoidable waiting after success; real latency still depends on mobile connectivity, Railway and MongoDB response time. No sub-second save guarantee is claimed.
- Disabling zoom can reduce accessibility for users who depend on pinch zoom; the browser’s own accessibility zoom settings remain the fallback.
- Native date-picker popover appearance differs across Safari/Chrome/OS; CSS keeps the input control within its container, but a native calendar popup cannot be forcibly constrained by the page stylesheet.
- Exact next steps: review this diff → verify layouts and date inputs on iPhone Safari and desktop → test a duplicate barcode scan and custom catalogue item on staging → measure save timings against staging → commit/push only after acceptance.

## Billing fixes and new design — 2026-12-17

### Completed

- Edits only change the fields that were edited. Before, switching an item off set its prices, GST rate and stock to 0, and changing a customer's phone removed the credit limit.
- Saving a part-paid credit bill no longer reverses its receipts.
- Bills, orders and cancellations saved at the same moment no longer fail; the API tries again when two of them touch the same record.
- The web app adds up a bill exactly as the API does, including the shop's round-off setting.
- Reports: the closing stock is right for past dates, "today" and "this month" follow India time, the last day of a range is included, and GSTR-1 is grouped by rate and place of supply.
- The suggested GST rates are current again: 18% for LED lamps and light fittings (since 18 July 2022) and for air conditioners (since 22 September 2025). They were 12% and 28%.
- Sales staff cannot open financial reports or change credit limits and opening balances. Pages a role may not use say so.
- New design on every page for phone, tablet and desktop, in light and dark: new pages for a supplier, an unknown address and your account, a search for pages, bills, items and customers (Ctrl+K), and unfinished bills that survive a reload.
- Sign-in: the password reset link works again, signing out clears the last person's data, and a link can no longer send people to another site after login.
- Kept as decided earlier: 0% GST by default, no pinch zoom, swipe up to dismiss a message, continuous scanning, and profit per bill for the owner only.

### Changed on purpose

- "Design style" is gone from Settings: no stylesheet used it. Light, dark and system are in the top bar, and in the account menu on phones.
- Error messages say what to correct instead of starting with a code such as `VALIDATION_ERROR`.

### Verification, pending tasks and known issues

- Results and what was not checked: [docs/VERIFICATION.md](docs/VERIFICATION.md).
- Receipts of a cancelled sale stay in the cash book and the day book.
- `/reports/dashboard` still returns profit figures to staff; only the pages hide them.
- No job runs the automatic backup setting.
- Items saved at an old GST rate keep it until someone changes it. Their edit page offers the current rate.
- An accountant should confirm the suggested GST rates in `packages/backend/src/utils/hsn.ts`.
- The demo seed replaces any shop named "Power Point Electricals". Never run it on real data.
- Exact next steps: review the pull request → try barcode scanning, printing and a password reset email on staging → check items still at 12% or 28% GST → deploy the API and the web app together, because the new pages use fields the new API adds.
