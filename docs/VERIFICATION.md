# Verification report

## 2026-12-17: billing fixes and new design

Run on Windows 11 with Node.js 24.18 against production builds of the API and the web app, a disposable MongoDB 8.3 replica set, and Microsoft Edge driven by Playwright. Docker images were not built or started.

| Check | Result |
| --- | --- |
| `npm run build`, `npm run build:mobile`, `npm run typecheck` | Passed |
| `npm audit --audit-level=high` | 0 vulnerabilities |
| `docker compose config --quiet`, both files | Passed |
| `npm run test:security` | 11 of 11 passed. One test makes 5,000 bills and compares the web app's totals with the API's |
| `npm run test:web` | 19 of 19 passed, both with the API on its own address and behind the web app at `/api`, as on Vercel |
| `npm run smoke`, `test:workflow`, `test:orders`, `test:custom-sale`, `test:session`, `test:updates`, `test:backup` | Passed |
| 35 pages narrowed from 1600 to 320 pixels without a reload | No page scrolls sideways |
| 42 pages with 200-character names, codes without a space and amounts in crores, at six widths | Nothing scrolls sideways, is cut off, or covers other text |
| Printing an invoice and a receipt with the new security headers | Passed |
| Suggested GST rates for the 12 known HSN codes | All 18%. Compared with [West Bengal's rate chart](https://comtax.wb.gov.in/GST/GST_PPU/CONSOLIDATED%20GST%20RATE%20CHART%20OF%20GOODS_20260416.pdf), which covers changes up to 31 March 2026, and with Notifications 01/2026 and [02/2026](https://taxinformation.cbic.gov.in/view-pdf/1010799/ENG/Notifications)-Central Tax (Rate), which change none of these codes |

Not checked: real phones, camera scanning, thermal printers, sending a real password reset email, device location, and the Docker images.

## 2026-12-11: first verification

Verified on 2026-12-11 against the production Docker images and a local MongoDB 7 replica set.

### Build and dependency checks

- `npm install` — passed, including Prisma Client generation.
- `npm run typecheck` — backend, web, and mobile passed.
- `npm run build` — backend and all 19 Next.js routes passed.
- `npm run build:mobile` — Android Hermes bundle passed with React 19 and the isolated Babel toolchain.
- `npm audit` — **0 vulnerabilities** at completion.
- Backend standalone Docker dependency install — **0 vulnerabilities**.

The monorepo uses npm's stable `nested` install strategy so the React 18 web and React 19 mobile dependency graphs remain isolated.

### Runtime and API checks

- `docker compose up -d --build` — MongoDB, backend, and frontend all healthy.
- `GET /health` — database connectivity confirmed.
- `npm run smoke` — all four demo logins, auth session, shop, inventory, HSN suggestions, parties, sales, purchases, payments, expenses, users, settings, and every report endpoint passed.
- `ALLOW_WORKFLOW_TEST=true npm run test:workflow` — **13/13 checks passed**:
  - Intra-state and inter-state GST totals
  - Atomic cash payments and credit behavior
  - Customer/supplier balances and running Dr/Cr ledgers
  - Credit adjustments with audit records
  - Stock effects for sales and purchases
  - Draft creation/completion without duplicate stock or payment effects
  - Cancellation and reversal behavior
  - Expense CRUD and category summaries
  - Dashboard, GSTR-1, GSTR-3B, stock, and P&L reports
  - Staff prohibition from owner-only administration
  - Cross-tenant record isolation
- `ALLOW_BACKUP_TEST=true npm run test:backup` — full export/import round trip preserved all record counts, draft states, and owner credentials.
- `ALLOW_CUSTOM_SALE_TEST=true npm run test:custom-sale` — isolated tenant verified mixed inventory/custom stock behavior, zero-GST totals, custom customer snapshots, and custom backup restoration.
- Production environment validation accepted valid configuration and rejected an empty required `FRONTEND_URL`.

### Browser acceptance checks

`npm run test:web` — **5/5 Playwright scenarios passed**, covering:

- Owner demo autofill and login
- Live dashboard, recent purchases, low-stock data, and sales register
- Actual jsPDF invoice download with a non-empty PDF
- Dashboard, GSTR-1, GSTR-3B, Stock, and Profit & Loss tabs
- Customer statement with running balance
- HSN-based GST rate suggestion
- Shop Details, Users, Tax & Invoice, and Backup tabs
- Light, dark, and system themes, including persistence after reload
- Session-expiry redirect and return to the original destination
- Cash sale, credit sale, server draft, and paid purchase through the actual forms
- Custom customer name/phone, one-off custom items, add/delete/re-add behavior, and GST disablement
- Inventory dropdown dismissal on outside click and Escape
- Light-only multipage PDF layouts, long content, logo timeout fallback, custom lines, and zero/normal GST treatments
- Widths 320, 375, 768, 1024, and 1280 pixels
- Browser zoom 80%, 100%, 125%, and 150%, with no page-level horizontal overflow

### Handoff state

The database was reset after destructive tests and seeded again with the clean demo tenant. The read-only API and browser suites were then rerun successfully. The running application is available at `http://localhost:3000`; use `owner@powerpoint.local` / `Demo@123` or any other documented demo role.
