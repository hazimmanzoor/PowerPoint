# API Documentation

**Project API:** Express 5 + TypeScript, mounted under `/api`.  
**Validation:** Zod request schemas in `packages/backend/src/validations`.  
**Tenant scope:** Business queries use the authenticated user's `shopId`.  
**Response:** `{ "success": true, "data": ... }`; errors use `{ "success": false, "error": { "message": ... } }`. The web Axios client unwraps the `data` property.

## Authentication

Web sign-in uses an HttpOnly `token` cookie backed by an opaque, server-revocable `UserSession`. Cookie-authenticated POST/PUT/PATCH/DELETE requests must also provide `X-CSRF-Token` and an exact allowed `Origin`; the browser receives the per-session CSRF value in the login response or `/auth/me` and keeps it in memory only. The native app uses `POST /api/auth/mobile/login` and stores its opaque session secret in platform SecureStore. Legacy JWT tokens are rejected; affected clients must sign in again.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a shop owner and shop |
| POST | `/api/auth/login` | Browser sign in; sets HttpOnly cookie and returns user/shop/CSRF/session data, not a bearer secret |
| GET | `/api/auth/me` | Read current user/shop and refresh the in-memory CSRF value |
| POST | `/api/auth/refresh` | Rotate a revocable opaque browser or bearer session |
| POST | `/api/auth/change-password` | Change current password and revoke existing sessions |
| POST | `/api/auth/logout` | Revoke the current opaque session and clear its cookie |
| POST | `/api/auth/mobile/login` | Native sign-in; returns opaque session secret for SecureStore |
| GET | `/api/auth/sessions` | List current user's active sessions |
| DELETE | `/api/auth/sessions/:id` | Revoke one of the current user's sessions |
| POST | `/api/auth/sessions/revoke-all` | Revoke all current user's sessions |

`UserSession` is live in the current main and isolated test databases. Any new target database must apply the model before accepting authentication traffic. Legacy JWT tokens are no longer accepted so all active sessions can be revoked server-side. Existing JWT-only clients need to authenticate again through `/api/auth/mobile/login`; bearer-based test scripts should use that endpoint, while browser cookie mutations require both the CSRF header and allowed Origin.

## Route groups

All IDs are MongoDB ObjectId strings. List responses are paginated where applicable and include `items`, `total`, `page`, `limit`, and `totalPages`.

| Method and path | Purpose | Typical access |
|---|---|---|
| GET/PUT/PATCH `/api/shop` | Read/update business profile | Authenticated; updates require owner/manager |
| GET `/api/shop/stats` | Shop summary | Authenticated |
| GET/POST `/api/items` | Search/list or create item. `lowStock=true` and `outOfStock=true` filter by stock | Reads authenticated; create/update/deactivate owner/manager |
| GET `/api/items/categories` | Existing category values | Authenticated |
| GET `/api/items/low-stock` | Active items at or below their `lowStockThreshold`; a threshold of 0 means no warning | Authenticated |
| GET `/api/items/hsn-suggestion/:hsnCode` | HSN description/GST-rate suggestion | Authenticated |
| PATCH `/api/items/bulk-stock` | Bulk stock adjustment | Owner/manager |
| GET `/api/items/:id` | Read one shop-scoped item | Authenticated |
| PUT/PATCH `/api/items/:id` | Update item | Owner/manager |
| DELETE `/api/items/:id` | Deactivate item without deleting invoice history | Owner/manager |
| GET/POST `/api/customers` | List/create customers | Create role-checked |
| GET/POST `/api/suppliers` | List/create suppliers | Create role-checked |
| GET `/api/{customers,suppliers}/:id` | Read party profile | Authenticated |
| GET `/api/{customers,suppliers}/:id/statement` | Party ledger statement | Authenticated |
| PUT/PATCH `/api/{customers,suppliers}/:id` | Update party | Writer roles; for customers, only owner/manager may change `creditLimit` and `openingBalance` (403 `MANAGER_REQUIRED`) |
| PUT/PATCH `/api/{customers,suppliers}/:id/credit-limit` | Set credit limit | Owner/manager |
| POST `/api/{customers,suppliers}/:id/adjust-credit` | Post balance adjustment | Owner/manager |
| DELETE `/api/{customers,suppliers}/:id` | Deactivate party without deleting history | Owner/manager |
| GET/POST `/api/sales` | List/create sales. `hasBalance=true` lists completed invoices with money still to collect | Creation: owner/manager/staff |
| GET `/api/sales/next-invoice-number` | Preview next invoice number | Authenticated |
| GET `/api/sales/hsn-summary` | Sale HSN/tax summary | Authenticated |
| GET `/api/sales/:id` | Sale detail | Authenticated |
| GET `/api/sales/:id/payments` | Sale receipt history | Authenticated |
| PUT/PATCH `/api/sales/:id` | Update sale | Owner/manager/staff |
| POST/PATCH `/api/sales/:id/cancel`; DELETE `/api/sales/:id` | Cancel/reverse sale; DELETE is an alias, not physical deletion | Owner/manager/staff |
| GET/POST `/api/purchases` | List/create purchases. `hasBalance=true` lists completed bills still to pay | Creation: owner/manager/accountant |
| GET `/api/purchases/next-bill-number` | Preview next bill number | Authenticated |
| GET `/api/purchases/:id` and `/payments` | Purchase detail/payment history | Authenticated |
| PUT/PATCH `/api/purchases/:id` | Update purchase | Owner/manager/accountant |
| POST/PATCH `/api/purchases/:id/cancel`; DELETE `/api/purchases/:id` | Cancel/reverse purchase; DELETE is an alias, not physical deletion | Owner/manager/accountant |
| GET/POST `/api/sales-orders` | List/create sales orders without stock effects | Creation: owner/manager/staff |
| GET `/api/sales-orders/next-order-number` | Preview next sales-order number | Authenticated |
| GET/PUT/PATCH `/api/sales-orders/:id` | Read/update a sales order before first fulfillment | Owner/manager/staff |
| POST/PATCH `/api/sales-orders/:id/cancel` | Cancel an unfulfilled order or remaining quantities | Owner/manager/staff |
| POST `/api/sales-orders/:id/fulfill` | Atomically fulfill selected line quantities into a credit sale | Owner/manager/staff |
| POST `/api/sales-orders/:id/convert` | Atomically fulfill all remaining quantities in a credit sale | Owner/manager/staff |
| GET/POST `/api/purchase-orders` | List/create purchase orders without stock effects | Creation: owner/manager/accountant |
| GET `/api/purchase-orders/next-order-number` | Preview next purchase-order number | Authenticated |
| GET/PUT/PATCH `/api/purchase-orders/:id` | Read/update a purchase order before first fulfillment | Owner/manager/accountant |
| POST/PATCH `/api/purchase-orders/:id/cancel` | Cancel an unfulfilled order or remaining quantities | Owner/manager/accountant |
| POST `/api/purchase-orders/:id/fulfill` | Atomically fulfill selected line quantities into a credit purchase | Owner/manager/accountant |
| POST `/api/purchase-orders/:id/convert` | Atomically fulfill all remaining quantities in a credit purchase | Owner/manager/accountant |
| GET/POST `/api/payments` | List/create receipts and payments | Mutations: finance writers |
| GET `/api/payments/summary` | Payment totals | Authenticated |
| GET/PUT/PATCH/DELETE `/api/payments/:id` | Read/update/remove payment | Mutations: finance writers |
| GET/POST `/api/expenses` | List/create expenses | Mutations: finance writers |
| GET `/api/expenses/category-summary` | Expense totals by category | Authenticated |
| GET/PUT/PATCH/DELETE `/api/expenses/:id` | Read/update/remove expense | Mutations: finance writers |
| GET `/api/reports/dashboard` | Dashboard totals, with `todaySalesCount` and `todayPurchasesCount` | Authenticated |
| GET `/api/reports/gstr1`, `/gstr3b` | GST report preparation | Owner/manager/accountant |
| GET `/api/reports/stock` | Current stock and valuation snapshot | Owner/manager/accountant |
| GET `/api/reports/profit-loss` | P&L summary | Owner/manager/accountant |
| GET `/api/reports/cashbook` | Recorded receipts, payments, expenses | Owner/manager/accountant |
| GET `/api/reports/sales-purchases` | Date-ranged completed-document totals, top customers/suppliers and items | Owner/manager/accountant |
| GET `/api/reports/daybook` | Chronological register of invoices, bills, and finance events | Owner/manager/accountant |
| GET `/api/reports/stock-movements` | Completed sale/purchase stock movements; supports date range and search | Owner/manager/accountant |
| GET/POST `/api/users` | List/create staff users | Protected by user route checks |
| GET/PUT/PATCH/DELETE `/api/users/:id` | Read/update/deactivate user | Protected by user route checks |
| POST `/api/users/:id/reset-password` | Reset a user's password | Protected by user route checks |
| GET/PUT/PATCH `/api/settings` | Read/update settings | Updates: owner/manager |
| GET `/api/backup/export` | Export shop data | Owner/manager |
| POST `/api/backup/import` | Replace/import shop data | Owner only; destructive operation |

## Cash book endpoint

`GET /api/reports/cashbook?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&paymentMode=CASH`

All query parameters are optional. Supported `paymentMode` values: `CASH`, `UPI`, `CARD`, `BANK_TRANSFER`, `CHEQUE`, `OTHER`. Records are scoped to the authenticated shop. The response contains:

- `period`: selected dates.
- `basis`: explicit note that it includes recorded receipts, supplier payments, and expenses; unpaid invoices are excluded and movement balance starts at zero because opening balances are not configured.
- `entries`: chronological rows with date, direction, type, payment mode, particulars, reference, amount, and running movement balance.
- `totals`: receipt amount, payment amount, net movement, and entry count.

This is an operational movement report, not a bank reconciliation or ledger balance. No records are created by this GET request.

## Sales and purchase analytics endpoint

`GET /api/reports/sales-purchases?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`

Both dates are optional. The endpoint returns shop-scoped completed sales and purchases in the selected invoice/bill date range, with document count/value, taxable value, GST, paid and outstanding totals, plus the top 20 parties and items by document value. Cancelled and draft documents are excluded. Item figures sum stored line totals; order-level discounts are not allocated to individual items. Party outstanding is the current balance on selected documents, not a balance as of the historical end date. The report does not create or update records.

## GSTR-1 endpoint

`GET /api/reports/gstr1?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`

Each invoice has a `rates` array with one entry for each GST rate on it: `gstRate`, `taxableAmount`, `cgstAmount`, `sgstAmount`, and `igstAmount`. They add up to the invoice. `placeOfSupply` is the customer's state, or the shop's own state for a sale over the counter.

## Day book endpoint

`GET /api/reports/daybook?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`

Both dates are optional. Returns a chronological, shop-scoped operational register of completed invoices and bills plus recorded receipts, payments, adjustments, and expenses. Summary totals are grouped by event type, and expenses carry their `paymentMode`. Invoice/bill events and their later payments are separate rows, so the event register must not be treated as cash movement or a balanced ledger.

## Query and payload details

- Date-range reports use `startDate` and `endDate` query parameters. The end date is included to its last moment, and "today" and "this month" follow the date in India (Asia/Kolkata), wherever the server runs.
- PUT and PATCH change only the fields that are sent. Fields left out keep their value; send an empty string or `null` to clear an optional one.
- JSON bodies are limited to 5 MB, and `/api/backup/import` to 50 MB. Larger ones get 413 `PAYLOAD_TOO_LARGE`.
- Saves that touch the same record at the same moment are retried by the API. If that keeps failing, it answers 409 `WRITE_CONFLICT` and nothing is saved.
- Pagination supports `page`, `limit` (maximum 200), and search/status filters defined by each route's Zod schema.
- Request field names and constraints are authoritative in `packages/backend/src/validations` and route handlers. Zod rejects invalid input before service execution.
- Financial mutations use database transactions where supported. Use cancellation/reversal routes for sales/purchases rather than treating delete as a general audit-safe cancellation.

## Health checks

- `GET /health`
- `GET /api/health`

`GET /health` checks MongoDB connectivity; `GET /api/health` reports API process health only. Neither proves successful cloud backup or every business workflow.

## Order conversion semantics

Sales and purchase orders use `DRAFT`, `CONFIRMED`, `PARTIALLY_FULFILLED`, `FULFILLED`, and `CANCELLED` states. Drafts and confirmed orders do not change stock or party balances. `POST /:id/fulfill` accepts `{ requestId: UUID, items: [{ orderItemId, quantity }] }`. Each fulfillment creates one completed credit sale/purchase and updates per-line fulfilled quantities, discount allocation, order status, fulfillment history, stock, and party balance in the same MongoDB transaction. Reusing a request ID returns the original document; exceeding a remaining quantity returns 409. The legacy `/convert` endpoint fulfills all outstanding quantities in one document. A partially fulfilled order may cancel its remaining quantities; existing linked documents remain active. Orders cannot be edited after any fulfillment.

`Shop.salesOrderSequence` and `Shop.purchaseOrderSequence` provide shop-scoped `SO-000001` and `PO-000001` numbering. Conversion reuses the existing sale/purchase services, GST calculations, unique invoice/bill sequences, stock guards, and outstanding-balance behavior rather than a parallel financial workflow.

## Current limitations

- Draft/confirmed order editing and partial line fulfillment are implemented in source; schema validation and production builds pass. Isolated MongoDB workflow tests, runtime validation, and the backup round trip for fulfillment history are still pending.
- App backup source now remaps fulfillment document and order-line IDs on restore. Sessions are intentionally excluded.
- Saved-customer labels in daybook and stock movements were corrected and covered by workflow assertions.
- `/api/reports/stock` accepts optional `startDate`/`endDate` and returns reconstructed `openingStock`, `stockIn`, `stockOut`, and `closingStock`, subject to its documented limitation for unrecorded manual adjustments/transfers/returns.
- `/api/reports/dashboard` returns a `revenueSeries` reconciled to the selected period's completed sales. Each entry has its `date` (YYYY-MM-DD). Sales staff can call this endpoint for their dashboard, and the response includes profit figures that the web app does not show them.

GET /api/reports/stock-movements?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&search=term

Reports stock-in from completed purchase lines and stock-out from completed sale lines. It cannot show adjustments, transfers, returns or opening/historic balances because those movements are not persisted in the current schema.
