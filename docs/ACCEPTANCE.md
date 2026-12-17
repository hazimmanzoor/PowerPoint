# Acceptance checklist

Run these checks against a disposable demo database. Never run destructive backup/import tests against production data.

## Build and infrastructure

- [ ] `npm install && npm run build` exits successfully.
- [ ] `npm run typecheck` exits successfully.
- [ ] `docker compose config` validates with the intended environment.
- [ ] `docker compose up -d --build` leaves MongoDB, backend, and frontend healthy.
- [ ] `GET /health` returns a successful response.
- [ ] MongoDB data survives `docker compose down && docker compose up -d`.

## Authentication and authorization

- [ ] Each demo account can log in and receives a seven-day session.
- [ ] Refreshing a protected page restores the current user and shop.
- [ ] Expired/invalid sessions redirect to login with the original destination preserved.
- [ ] Staff cannot access owner-only user administration APIs.
- [ ] Staff see no profit figures, cannot open reports, and cannot change credit limits or opening balances.
- [ ] Forms a role may not use (for example New sale for an accountant) say so instead of failing on save.
- [ ] Changing a password signs out every device.
- [ ] A token from Shop A cannot read or mutate Shop B records.
- [ ] Logout removes the browser session.

## Sales and customer accounting

Use a new item with 10 units in stock, rate ₹1,000 and GST 18%. Sell 2 units with no line discount.

- [ ] Intra-state taxable value is ₹2,000, CGST ₹180, SGST ₹180, IGST ₹0, grand total ₹2,360.
- [ ] The equivalent inter-state sale has IGST ₹360 and no CGST/SGST.
- [ ] Saving a completed cash sale records a receipt and decreases stock by 2.
- [ ] A fully paid cash sale does not leave an outstanding customer balance.
- [ ] A credit sale creates no receipt and increases the customer's balance by its outstanding total.
- [ ] Save Draft does not commit stock as a completed sale.
- [ ] Save & Print generates a multi-page-capable, light-only tax invoice PDF with GST columns and amount in words.
- [ ] The total on screen, the saved bill, and the PDF are the same to the paisa, also with odd prices, line discounts, an extra discount, and mixed GST rates.
- [ ] Custom items can be added and removed, and never change stock. With "Save to your items" on, each is added to Items once, with zero stock.
- [ ] A new customer name/phone typed on a bill appears on the invoice, PDF, and WhatsApp share, and is added to Customers only if it is not there yet.
- [ ] An unfinished bill is still there after a reload or a lost connection, until it is saved or cleared.
- [ ] Apply GST off produces zero tax everywhere and a NO GST / ZERO RATED PDF; turning it back on restores entered rates.
- [ ] Inventory results close on outside click and Escape; custom items can be deleted and re-added before saving.
- [ ] Invoice numbers remain sequential within the shop, also when two counters save at the same moment.
- [ ] Cancelling a sale reverses stock and outstanding-balance effects and prevents further editing.
- [ ] Customer and supplier pages load their Statement, bills, and Payments tabs; the statement shows a running balance and exports to PDF and CSV.
- [ ] Credit adjustment up/down creates a payment/adjustment audit record and updates the balance in the correct direction.

## Purchases and supplier accounting

- [ ] Purchase creation calculates CGST/SGST or IGST and increases inventory.
- [ ] Paid purchases create supplier payments; credit purchases increase supplier outstanding.
- [ ] Partial payments leave the correct outstanding amount.
- [ ] Cancelling a purchase reverses stock and supplier-balance effects.
- [ ] Purchase bill numbers are unique within each supplier/shop as configured.

## Inventory, payments, and expenses

- [ ] Item create/edit/deactivate/delete behavior preserves referenced invoice history.
- [ ] Category, search, and low-stock filters work together. A low stock level of 0 means no warning.
- [ ] Bulk stock updates cannot silently produce invalid quantities.
- [ ] Manual receipts and payments appear in the correct customer/supplier ledger and summary.
- [ ] Expense categories and category summary agree with the expense list.

## Reports, settings, and backup

- [ ] Reports Overview, GSTR-1, GSTR-3B, Stock, and Profit & Loss tabs each load real API data.
- [ ] "Today" and "This month" follow the date in India, also between midnight and 5:30 am.
- [ ] GSTR-1 HSN summary reconciles with invoice taxable/tax totals for the selected period.
- [ ] GSTR-3B outward tax reconciles with completed, non-cancelled sales.
- [ ] Shop details, logo, tax settings, and bank details persist and appear on the PDF.
- [ ] Owner can create/edit users and reset passwords; non-owners receive a forbidden response.
- [ ] JSON backup downloads; restoring the same file into a disposable empty shop restores records.
- [ ] Restoring shows what the file holds, refuses a file that is not a backup, and downloads a copy of the current shop before replacing it.

## UI and accessibility

- [ ] Test viewport widths 320, 375, 768, 1024, 1280, and 1536 pixels.
- [ ] Test browser zoom 80%, 100%, 125%, and 150%; tables scroll horizontally without page overflow.
- [ ] Sidebar becomes a drawer below 1024px and closes after navigation/Escape.
- [ ] Light, dark, and system theme (top bar, or the account menu on phones) apply correctly and persist after reload.
- [ ] Forms expose labels and errors; dialogs have keyboard focus handling and Escape close.
- [ ] Loading skeletons, empty states, and API failure states are visible and actionable.
- [ ] Reduced-motion preference suppresses decorative and staggered animation.
