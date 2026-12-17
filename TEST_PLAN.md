# Phase 10 automated test plan

Use only the separate `docker-compose.test.yml` stack and its `power_point_electricals_test` database. It has a separate Compose volume and fixed local ports. Never point this plan at Atlas, the main Compose stack, or production.

## Start isolated target

```powershell
docker compose -f docker-compose.test.yml -p powerpoint-isolated-tests up -d --build --wait
$env:API_URL = "http://localhost:4001/api"
$env:WEB_URL = "http://localhost:3001"
$env:TEST_ORIGIN = "http://localhost:3001"
```

This stack seeds demo data only when its own database is empty. It must be stopped without `-v` to preserve the test data:

```powershell
docker compose -f docker-compose.test.yml -p powerpoint-isolated-tests down
```

To intentionally reset only the isolated test database, verify the Compose project name and file first, then remove that project's test volume explicitly. Never use the production/main Compose project for reset commands.

## Run checks

```powershell
npm run test:security
$env:ALLOW_SESSION_TEST = "true"; node scripts/session-test.mjs
$env:ALLOW_WORKFLOW_TEST = "true"; node scripts/workflow-test.mjs
$env:ALLOW_ORDER_TEST = "true"; node scripts/order-test.mjs
$env:ALLOW_CUSTOM_SALE_TEST = "true"; node scripts/custom-sale-test.mjs
$env:ALLOW_UPDATE_TEST = "true"; node scripts/update-test.mjs
$env:ALLOW_BACKUP_TEST = "true"; node scripts/backup-test.mjs
npx playwright test
```

Existing API test scripts have explicit localhost/disposable-database guards. Playwright scenarios cover UI, PDFs, session expiry, POS/purchases, orders, and PWA behavior. Save actual output in `TEST_REPORT.md`; do not mark anything passed without execution.

## Requested coverage and known gaps

| Area | Existing source/test coverage | Status before this run |
|---|---|---|
| Registration, login, persistent/multi-device sessions, individual/all revocation | `session-test.mjs`, `pwa.spec.ts` | Ready to execute against isolated stack |
| Billing, invoice numbering, GST, purchases, stock, balances, reports, role/tenant isolation | `workflow-test.mjs` | Ready to execute against isolated stack |
| Edits that keep untouched fields, simultaneous saves, staff limits, GST/stock/cash report totals | `update-test.mjs` | Ready to execute against isolated stack |
| POS and browser responsive/PDF flows | `acceptance.spec.ts`, `invoice-pdf.spec.ts` | Ready to execute against isolated stack |
| Same total on screen and in the saved bill, unfinished bills, staff pages, password change, backup restore, phone layout, long names, page headers | `regressions.spec.ts` | Ready to execute against isolated stack |
| Sales/purchase orders and partial fulfillment | `order-test.mjs`, `orders.spec.ts` | Ready to execute against isolated stack |
| Backup export/import | `backup-test.mjs` | Destructive only to isolated database; must run there |
| Security asset/origin/provider readiness rules | `packages/backend/test/security.test.ts` | Run by `npm run test:security` |
| Bill totals in the web app against the API's, on thousands of generated bills | `packages/backend/test/totals.test.ts` | Run by `npm run test:security` |
| Stock transfers, returns/credit notes, full accounting/journals, distributor/manufacturing | No complete implementation in current feature set | Not covered; feature work is required before such tests can pass |
| Live email/SMS/WhatsApp/payment/tax/store transactions | No real adapters/credentials | Not testable or active |
| Real phone camera, thermal printers, physical PWA install | Device/hardware required | Manual device verification pending |
| Database outage and cloud failover | Requires controlled infrastructure fault injection | Not run |

The API/test suite cannot prove cloud database permissions. Never run workflow or backup tests against the user's Atlas database.
