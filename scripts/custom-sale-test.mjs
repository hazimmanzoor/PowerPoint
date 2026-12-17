#!/usr/bin/env node
import assert from 'node:assert/strict';

const api = (process.env.API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
if (process.env.ALLOW_CUSTOM_SALE_TEST !== 'true' || !['localhost', '127.0.0.1', '::1'].includes(new URL(api).hostname)) {
  console.error('Use a disposable localhost database and set ALLOW_CUSTOM_SALE_TEST=true.');
  process.exit(1);
}

async function call(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json();
  if (!response.ok || payload?.success === false) throw new Error(`${method} ${path}: ${response.status} ${payload?.error?.message || 'Request failed'}`);
  return payload.data;
}

const stamp = Date.now();
const auth = await call('/auth/register', {
  method: 'POST',
  body: { shopName: `Custom Sale Test ${stamp}`, name: 'Custom Test Owner', email: `custom-${stamp}@example.com`, password: 'Demo@123', phone: '9999999999' },
});
const login = await call('/auth/mobile/login', {
  method: 'POST',
  body: { email: `custom-${stamp}@example.com`, password: 'Demo@123' },
});
const token = login.token;
const inventory = (await call('/items', {
  method: 'POST', token,
  body: { name: 'Isolated test cable', sku: `CUSTOM-${stamp}`, hsnCode: '8544', unit: 'PCS', purchasePrice: 50, sellingPrice: 100, gstRate: 18, stock: 10, lowStockThreshold: 2, isActive: true },
})).item;
assert.ok(inventory && inventory.stock >= 1, 'A stocked inventory item is required');
const stockBefore = inventory.stock;

const mixed = (await call('/sales', {
  method: 'POST', token,
  body: {
    customerId: null, customerName: 'API Mixed Customer', customerPhone: '9999999998',
    invoiceDate: new Date().toISOString(), gstType: 'INTRA', paymentType: 'CREDIT', status: 'COMPLETED', discount: 0,
    items: [
      { itemId: inventory.id, quantity: 1, rate: inventory.sellingPrice, discount: 0, gstRate: inventory.gstRate },
      { custom: true, name: 'One-off custom service', description: 'Must not consume stock', hsnCode: '9983', unit: 'NOS', quantity: 100, rate: 2, discount: 0, gstRate: 18, purchasePrice: 0 },
    ],
  },
})).sale;
assert.equal(mixed.items.find((line) => line.isCustom).itemId, null);
assert.equal(mixed.items.find((line) => line.isCustom).quantity, 100);
assert.equal(mixed.customer.name, 'API Mixed Customer');
assert.equal(mixed.customer.phone, '9999999998');
const stockAfterMixed = (await call(`/items/${inventory.id}`, { token })).item.stock;
assert.equal(stockAfterMixed, stockBefore - 1, 'Custom quantity must not affect stock; only the inventory line counts');
console.log('✓ Mixed inventory/custom sale decrements only inventory stock and links the typed customer');

const zeroGst = (await call('/sales', {
  method: 'POST', token,
  body: {
    customerId: null, customerName: 'API Zero GST Customer', customerPhone: '9999999999',
    invoiceDate: new Date().toISOString(), gstType: 'INTRA', paymentType: 'CASH', paymentMode: 'CASH', paidAmount: 450,
    status: 'COMPLETED', discount: 0,
    items: [{ custom: true, name: 'Zero GST on-site labour', description: 'Two hours', hsnCode: '9983', unit: 'NOS', quantity: 2, rate: 250, discount: 50, gstRate: 0, purchasePrice: 0 }],
  },
})).sale;
assert.equal(zeroGst.subtotal, 500);
assert.equal(zeroGst.discount, 50);
assert.equal(zeroGst.taxableAmount, 450);
assert.equal(zeroGst.totalGst, 0);
assert.equal(zeroGst.grandTotal, 450);
assert.equal(zeroGst.paidAmount, 450);
assert.equal(zeroGst.paymentStatus, 'PAID');
assert.equal(zeroGst.customer.name, 'API Zero GST Customer');
assert.equal(zeroGst.customer.phone, '9999999999');
assert.equal(zeroGst.items[0].isCustom, true);
assert.equal(zeroGst.items[0].itemId, null);
const paymentData = await call(`/sales/${zeroGst.id}/payments`, { token });
assert.equal(paymentData.items.length, 1);
assert.equal(paymentData.items[0].customerId, zeroGst.customerId);
assert.equal((await call(`/items/${inventory.id}`, { token })).item.stock, stockBefore - 1);
const customers = await call('/customers?search=API%20Zero%20GST%20Customer', { token });
assert.equal(customers.total, 1, 'A typed customer must get exactly one customer account');
assert.equal(customers.items[0].balance, 0, 'A fully paid bill must leave nothing due');
console.log('✓ Zero-GST custom sale has correct totals, one receipt, no stock effect, and one customer account');
const backup = (await call('/backup/export', { token })).backup;
const restore = await call('/backup/import', { method: 'POST', token, body: { confirm: true, backup } });
assert.equal(restore.restored.sales, 2);
const restoredSales = await call('/sales?limit=100', { token });
assert.equal(restoredSales.total, 2);
const restoredCustomLines = restoredSales.items.flatMap((sale) => sale.items).filter((line) => line.isCustom && line.itemId === null);
assert.equal(restoredCustomLines.length, 2);
assert.deepEqual(restoredSales.items.map((sale) => sale.customer?.name).sort(), ['API Mixed Customer', 'API Zero GST Customer']);
const restoredMixed = restoredSales.items.find((sale) => sale.items.some((line) => !line.isCustom));
assert.ok(restoredMixed, 'Restored mixed sale is required');
const restoredItemId = restoredMixed.items.find((line) => !line.isCustom).itemId;
assert.equal((await call(`/items/${restoredItemId}`, { token })).item.stock, stockBefore - 1);
console.log('✓ Backup round trip preserves custom lines, linked customers, and stock in the isolated tenant');
console.log(`Custom sale IDs for inspection: ${mixed.id}, ${zeroGst.id}`);
