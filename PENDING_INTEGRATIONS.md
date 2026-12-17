# Pending Integrations and Capabilities

**Revalidated:** 2026-12-12

No external provider or production cloud database is connected. Existing WhatsApp/email actions are user-initiated drafts, and existing PDF/barcode/session/PWA functionality must not be misrepresented as provider integration.

Phase 8 adapter contracts and activation rules are now documented in `INTEGRATION_ARCHITECTURE.md`; none of the provider integrations below is active. Phase 9 source fixes and limitations are in `SECURITY_REVIEW.md`. The isolated Phase 10 test target is described in `TEST_PLAN.md`; current-session Docker pipe permission prevented API/browser execution. Deployment preparation is in `DEPLOYMENT_GUIDE.md`; no release was deployed.

## Cloud database and deployment

Pending for tomorrow or a separately approved migration window:

- Cloud MongoDB provider, region, URI, least-privilege user, and network rules.
- Production schema review and controlled migration. Set `PRISMA_DB_PUSH_ON_START=false` in production and perform schema pushes only as a separately reviewed release operation.
- Provider-native snapshot, isolated restoration drill, record-count/financial reconciliation, and rollback approval.
- Production multi-device login/revocation, CSRF, Secure-cookie, native SecureStore, and company-isolation tests.
- Cloud backup policy and production multi-device synchronization.
- Fixed-precision monetary storage migration; current Prisma fields use `Float` despite Decimal calculations.
- Optional module/entitlement configuration and production monitoring.

Detailed steps are in `DATABASE_INTEGRATION_TOMORROW.md` and `DEPLOYMENT_GUIDE.md`.

## External communication and commerce providers

| Integration | Current honest state | Required before activation |
|---|---|---|
| WhatsApp Business API | `wa.me` drafts and manual PDF attachment only | Authorized Business provider, approved templates, consent, credentials, delivery/error logs, real test |
| SMS gateway | Not implemented | Provider, sender registration, consent, credentials, delivery test |
| Email delivery | `mailto:` drafts and manual PDF attachment only | Email service, domain authentication, credentials, attachment/delivery test |
| Payment gateway | Manual payment records only | Authorized gateway, server signature verification, idempotency, reconciliation, test transaction |
| Official GST filing | GSTR preparation reports only | Authorized GSTN/GSP flow and successful submission test; never claim filing without it |
| Live GSTIN verification | Local format validation only | Authorized verification provider and response testing |
| E-invoice | Not implemented | Eligible authorized IRP/GSP provider, credentials, cancellation/error handling, test |
| E-way bill | Not implemented | Authorized provider, credentials, transport/document rules, test |
| Online store | Not implemented | Provider, product/order mapping, tenant isolation, sync/retry tests |
| Public online catalogue | Not implemented | Publication rules and a read-only public catalogue that cannot expose private shop data |

## Hardware and device integrations

- **Thermal printers/cash drawers:** browser A4 printing exists. Direct thermal format/device integration requires target hardware, a supported bridge, and a successful print/drawer test.
- **Barcode label generation/printing:** scanning exists, but label generation and print-layout testing are pending.
- **iOS/Android PWA installation:** manifest/icons exist; physical installation and forced-offline tests remain pending.
- **Native full business app:** Expo handles authentication/shop identity only; full native workflows are not represented as complete.
- **Appearance:** one design with Light, Dark, and System modes. It replaced the five design presets on 2026-12-17.

## Database-backed feature modules still pending

- Runtime verification of source-implemented order editing/partial fulfillment and backup history remapping; returns, quotations, proformas, delivery challans, and modification history remain unimplemented.
- Quotations, proformas, delivery challans, returns, credit notes, debit notes, and modification history.
- Durable stock adjustment/transfer/return ledger, warehouses, variants, batches, expiry, and serial numbers.
- General ledger, chart of accounts, journals, contra, bank book/reconciliation, balance sheet, trial balance, financial-year close, and opening cash/bank balances.
- Price lists, customer-specific pricing, groups, loyalty, campaigns, rewards, and communication engagement history.
- Manufacturing/BOM/production/WIP/wastage/costing.
- Multi-company/branch membership and switching with per-company authorization.
- Custom roles/module permissions, general audit logs, immutable login history, and expired-session cleanup.
- Native XLSX import/export and scheduled report/backup delivery.

## Existing defects awaiting approval before modification

- Node engine review: frontend Docker uses Node 22 while `@zxing/library@0.23.0` declares Node `>=24`; build succeeded, but production alignment is unverified.

These are documented in `EXISTING_PROJECT_AUDIT.md`, `FEATURE_DETECTION_REPORT.md`, and `TEST_REPORT.md`. They have not been silently changed.
