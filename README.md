# Power Point Electricals

A multi-tenant GST billing and inventory system for electrical shops. The workspace contains an Express/Prisma/MongoDB API, a Next.js App Router dashboard, and an Expo mobile scaffold.

![Dashboard with the day's sales, what is owed, and a month of sales by day](docs/screenshots/dashboard.jpg)

| New sale | Dark theme |
| --- | --- |
| ![New sale with four items, GST and the total](docs/screenshots/new-sale.jpg) | ![The dashboard in the dark theme](docs/screenshots/dashboard-dark.jpg) |

![Dashboard, new sale and a customer on a phone](docs/screenshots/phones.jpg)

## Workspace

| Package | Stack | Default address |
| --- | --- | --- |
| `packages/backend` | Node.js, Express, TypeScript, Prisma, MongoDB | `http://localhost:4000` |
| `packages/web` | Next.js 15, React 18, Tailwind CSS, Zustand, React Query | `http://localhost:3000` |
| `packages/mobile` | Expo / React Native | Expo development server |

## Quick start with Docker

Requirements: Docker with Compose v2. Copy the environment template and keep it private.

```sh
cp .env.example .env
docker compose up -d --build
```

The Compose stack starts MongoDB as a single-node replica set (required for Prisma transactions), waits for a primary, starts the API, and then starts the web app. `AUTO_SEED` defaults to `false`; the API seeds only when explicitly enabled and the database is empty. Keep `PRISMA_DB_PUSH_ON_START=true` for local setup. Set it to `false` in production and use the reviewed schema release procedure in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

- Web: http://localhost:3000
- API health: http://localhost:4000/health
- API: http://localhost:4000/api

Useful commands:

```sh
docker compose logs -f backend
docker compose ps
docker compose down          # preserves MongoDB data
docker compose down -v       # permanently deletes the local database
```

## Integrations, security, and verification

- Provider contracts and readiness rules: [INTEGRATION_ARCHITECTURE.md](INTEGRATION_ARCHITECTURE.md)
- Security review and operator checks: [SECURITY_REVIEW.md](SECURITY_REVIEW.md)
- Disposable database and test commands: [TEST_PLAN.md](TEST_PLAN.md)
- Production environment and release procedures: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)

Never run guarded mutation or restore tests against the main database or Atlas production data.

## Local development

Requirements: Node.js 20+, npm 10+, and MongoDB 6+ running as a replica set. The easiest database option is the included Compose service:

```sh
docker compose up -d mongo mongo-init
npm install
cp packages/backend/.env.example packages/backend/.env
cp packages/web/.env.example packages/web/.env
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run dev
```

`npm run prisma:seed` intentionally resets the demo tenant and its transactions. Do not run it against a populated production database.

For a local database, the backend `DATABASE_URL` must include `replicaSet=rs0&directConnection=true`, for example:

```text
mongodb://localhost:27017/power_point_electricals?replicaSet=rs0&directConnection=true
```

Other scripts:

```sh
npm run build             # production backend and web builds
npm run typecheck         # backend, web, and mobile TypeScript checks
npm run dev:mobile        # Expo scaffold
npm run smoke             # read-only API checks against the running demo stack
```

The smoke test uses `API_URL`, `DEMO_EMAIL`, and `DEMO_PASSWORD` when provided, defaulting to the local API and demo owner. For a disposable local database, the opt-in transactional suite also verifies GST, payments, stock, ledgers, drafts, cancellation, reports, roles, and tenant isolation:

```sh
ALLOW_WORKFLOW_TEST=true npm run test:workflow
```

Workflow fixtures are intentionally retained for inspection. Never run that suite against production. Browser acceptance tests use Playwright (`npx playwright install chromium` once, then `npm run test:web`). More guarded suites run the same way on disposable localhost databases: `ALLOW_BACKUP_TEST=true npm run test:backup`, `ALLOW_CUSTOM_SALE_TEST=true npm run test:custom-sale`, `ALLOW_ORDER_TEST=true npm run test:orders`, `ALLOW_SESSION_TEST=true npm run test:session`, and `ALLOW_UPDATE_TEST=true npm run test:updates` (edits, role limits, and report totals). `npm run test:security` needs no database: it checks the security rules and compares the totals on screen with the API's. See `docs/ACCEPTANCE.md` for the full manual checklist.

## Demo accounts

All seeded demo accounts use password `Demo@123`.

| Role | Email |
| --- | --- |
| Owner | `owner@powerpoint.local` |
| Manager | `manager@powerpoint.local` |
| Staff | `staff@powerpoint.local` |
| Accountant | `accountant@powerpoint.local` |

Change these credentials or disable demo seeding before a production deployment.

## GST and accounting behavior

- Intra-state sales split GST equally between CGST and SGST; inter-state sales use IGST.
- Tax is calculated per line, with discount handling and invoice round-off to the nearest rupee.
- Invoice and purchase bill numbers are sequential within each shop.
- Completing a sale decrements stock. Cancelling or editing correctly reverses/reapplies stock effects.
- A cash sale creates its receipt; a credit sale increases the customer's outstanding balance without creating a receipt.
- Custom items, such as labour, can be added to a bill and never change stock. Owners and managers can save them to Items at the same time. Inventory and custom lines can be mixed safely.
- A new customer typed on a bill is matched by phone or name, or added to Customers, so the bill is on their statement.
- An item is listed as low on stock at its low stock level or below. A level of 0 turns the warning off.
- The Apply GST switch turns all line GST rates to zero for that sale; individual lines can also use 0% GST. The light invoice PDF labels these sales as zero-rated.
- Purchases and supplier payments follow the equivalent supplier-balance rules.
- Customer statements combine invoices, receipts, and adjustments into a chronological running Dr/Cr ledger.
- Backup exports contain sensitive financial and personal information. Store them encrypted and restrict access.

## Production deployment

### MongoDB Atlas

1. Create an Atlas cluster and database user with access only to the application database.
2. Allow the backend host's outbound IPs in Atlas Network Access; avoid `0.0.0.0/0` where possible.
3. Use the Atlas `mongodb+srv://...` connection string as `DATABASE_URL`. Atlas already provides a replica set.
4. Apply the schema with `npx prisma db push` from `packages/backend`, or use the deployment release command.

### Railway API

Create a Railway service using `packages/backend/Dockerfile` (or set the service root to `packages/backend`). Set at least:

```text
DATABASE_URL=<Atlas connection string>
FRONTEND_URL=https://<your-vercel-domain>
NODE_ENV=production
AUTO_SEED=false
```

The service exposes port `4000` and health endpoint `/health`. Run Prisma schema deployment before accepting traffic. Do not commit real secrets.

### Vercel web

Import the repository and set the project root to `packages/web`. Use the standard Next.js build (`npm run build`) and set:

```text
NEXT_PUBLIC_API_URL=https://<your-railway-domain>/api
```

Redeploy after changing this value because Next.js embeds public environment variables at build time. Set the backend `FRONTEND_URL` to the exact Vercel origin. If a custom API domain is used, configure its CORS and HTTPS certificates as well.

## Environment validation

The API validates required production configuration at startup. `DATABASE_URL` and `FRONTEND_URL` are required. Browser clients use an HttpOnly opaque-session cookie plus a per-session CSRF header and allowed Origin for mutations; browser authentication tokens are not persisted in localStorage. Native/API clients use `POST /api/auth/mobile/login` and may send the returned opaque secret as `Authorization: Bearer <token>`. Sessions expire after seven days by default (12 hours when browser Remember Me is off). Legacy JWTs are rejected, so clients using those old tokens must sign in again.

## API conventions

Successful responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "error": { "message": ... } }`. Paginated list data contains `items`, `total`, `page`, `limit`, and `totalPages`. List endpoints default to 20 records per page.

Main API groups: `/auth`, `/shop`, `/items`, `/customers`, `/suppliers`, `/sales`, `/purchases`, `/payments`, `/expenses`, `/reports`, `/users`, `/settings`, and `/backup`.

## Security notes

- Every business record is scoped by `shopId`; authorization is enforced on the API rather than only hidden in the UI.
- Sales staff cannot open financial reports, or change credit limits and opening balances.
- Passwords are bcrypt-hashed and mutating input is validated with Zod.
- Helmet, origin-restricted CORS, compression, and rate limiting are enabled on the API. The web app sends its own headers, so no other site can show it in a frame.
- Rotate demo credentials, use HTTPS, protect backup files, and restrict owner-only administration.
- A single-node replica set is suitable only for local development. Use a highly available Atlas cluster in production.

See `docs/VERIFICATION.md` for the completed build, Docker, API, workflow, backup, and browser acceptance results.
