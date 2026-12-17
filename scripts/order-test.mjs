#!/usr/bin/env node
/** Guarded sales/purchase order integration test for a disposable localhost database. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const api = (process.env.API_URL ?? 'http://localhost:4001/api').replace(/\/$/, '');
if (process.env.ALLOW_ORDER_TEST !== 'true' || !['localhost', '127.0.0.1', '::1'].includes(new URL(api).hostname)) {
  console.error('Use a disposable localhost database and set ALLOW_ORDER_TEST=true.');
  process.exit(1);
}

const stamp = Date.now();
const email = `orders-${stamp}@example.com`;
const password = 'Demo@123';
let token;
let checks = 0;

async function call(path, { method = 'GET', body, expected = [200], auth = true } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth && token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json();
  if (!expected.includes(response.status) || (response.ok && payload?.success === false)) {
    throw new Error(`${method} ${path}: expected ${expected.join('/')}, received ${response.status}: ${payload?.error?.message || JSON.stringify(payload)}`);
  }
  return payload?.data ?? payload;
}

async function check(label, task) {
  await task();
  checks += 1;
  console.log(`✓ ${label}`);
}

await call('/auth/register', {
  method: 'POST', auth: false, expected: [200, 201],
  body: { shopName: `Order Test ${stamp}`, name: 'Order Test Owner', email, password, phone: '9999999999' },
});
token = (await call('/auth/mobile/login', { method: 'POST', auth: false, body: { email, password } })).token;

const customer = (await call('/customers', {
  method: 'POST', expected: [200, 201], body: { name: 'Order Test Customer', phone: '9999999998', openingBalance: 0, creditLimit: 0, isActive: true },
})).customer;
const supplier = (await call('/suppliers', {
  method: 'POST', expected: [200, 201], body: { name: 'Order Test Supplier', phone: '9999999997', openingBalance: 0, isActive: true },
})).supplier;
const item = (await call('/items', {
  method: 'POST', expected: [200, 201],
  body: { name: 'Order test cable', sku: `ORDER-${stamp}`, hsnCode: '8544', unit: 'PCS', purchasePrice: 50, sellingPrice: 100, gstRate: 18, stock: 10, lowStockThreshold: 2, isActive: true },
})).item;
const orderDate = new Date().toISOString();

let salesOrder;
await check('Sales order drafts calculate GST without changing stock or balances', async () => {
  salesOrder = (await call('/sales-orders', {
    method: 'POST', expected: [200, 201],
    body: {
      customerId: customer.id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0,
      items: [
        { itemId: item.id, quantity: 2, rate: 100, discount: 0, gstRate: 18 },
        { custom: true, name: 'Order-only service', hsnCode: '9983', unit: 'NOS', quantity: 1, rate: 50, discount: 0, gstRate: 0, purchasePrice: 0 },
      ],
    },
  })).order;
  assert.equal(salesOrder.status, 'DRAFT');
  assert.equal(salesOrder.orderNumber, 'SO-000001');
  assert.equal(salesOrder.subtotal, 250);
  assert.equal(salesOrder.taxableAmount, 250);
  assert.equal(salesOrder.totalGst, 36);
  assert.equal(salesOrder.grandTotal, 286);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 10);
  assert.equal((await call(`/customers/${customer.id}`)).customer.balance, 0);
});

await check('Draft order edits persist without changing stock or balances', async () => {
  salesOrder = (await call(`/sales-orders/${salesOrder.id}`, { method: 'PATCH', body: { notes: 'Edited before confirmation' } })).order;
  assert.equal(salesOrder.notes, 'Edited before confirmation');
  assert.equal((await call(`/items/${item.id}`)).item.stock, 10);
});

await check('Confirmed sales order converts atomically into one credit sale', async () => {
  salesOrder = (await call(`/sales-orders/${salesOrder.id}`, { method: 'PATCH', body: { status: 'CONFIRMED' } })).order;
  assert.equal(salesOrder.status, 'CONFIRMED');
  const converted = await call(`/sales-orders/${salesOrder.id}/convert`, { method: 'POST', expected: [200, 201] });
  assert.equal(converted.order.status, 'FULFILLED');
  assert.equal(converted.order.convertedSaleId, converted.sale.id);
  assert.equal(converted.sale.grandTotal, 286);
  assert.equal(converted.sale.paymentType, 'CREDIT');
  assert.equal(converted.sale.balanceAmount, 286);
  assert.equal(converted.sale.items.filter((line) => line.isCustom).length, 1);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 8);
  assert.equal((await call(`/customers/${customer.id}`)).customer.balance, 286);
  salesOrder = converted.order;
});

await check('Repeat sales conversion is rejected without duplicate stock or invoice effects', async () => {
  await call(`/sales-orders/${salesOrder.id}/convert`, { method: 'POST', expected: [409] });
  assert.equal((await call(`/items/${item.id}`)).item.stock, 8);
  assert.equal((await call('/sales?limit=100')).total, 1);
});

let partialSalesOrder;
await check('Sales order partial fulfillment supports retries and a later final shipment', async () => {
  partialSalesOrder = (await call('/sales-orders', {
    method: 'POST', expected: [200, 201],
    body: { customerId: customer.id, orderDate, gstType: 'INTRA', status: 'CONFIRMED', discount: 0, items: [{ itemId: item.id, quantity: 4, rate: 100, discount: 0, gstRate: 18 }] },
  })).order;
  const line = partialSalesOrder.items[0];
  const firstRequest = { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 1 }] };
  const first = await call(`/sales-orders/${partialSalesOrder.id}/fulfill`, { method: 'POST', body: firstRequest, expected: [200, 201] });
  assert.equal(first.order.status, 'PARTIALLY_FULFILLED');
  assert.equal(first.order.items[0].fulfilledQuantity, 1);
  assert.equal(first.order.fulfillments.length, 1);
  const retry = await call(`/sales-orders/${partialSalesOrder.id}/fulfill`, { method: 'POST', body: firstRequest, expected: [200, 201] });
  assert.equal(retry.sale.id, first.sale.id);
  assert.equal((await call('/sales?limit=100')).total, 2);
  await call(`/sales-orders/${partialSalesOrder.id}/fulfill`, { method: 'POST', body: { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 4 }] }, expected: [409] });
  const final = await call(`/sales-orders/${partialSalesOrder.id}/fulfill`, { method: 'POST', body: { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 3 }] }, expected: [200, 201] });
  assert.equal(final.order.status, 'FULFILLED');
  assert.equal(final.order.items[0].fulfilledQuantity, 4);
  assert.equal(final.order.fulfillmentCount, 2);
  assert.equal(final.order.fulfillments.length, 2);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 4);
  assert.equal((await call(`/customers/${customer.id}`)).customer.balance, 758);
});

let purchaseOrder;
await check('Purchase order drafts do not change stock before conversion', async () => {
  purchaseOrder = (await call('/purchase-orders', {
    method: 'POST', expected: [200, 201],
    body: { supplierId: supplier.id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0, items: [{ itemId: item.id, quantity: 3, rate: 50, discount: 0, gstRate: 18 }] },
  })).order;
  assert.equal(purchaseOrder.orderNumber, 'PO-000001');
  assert.equal(purchaseOrder.grandTotal, 177);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 4);
  assert.equal((await call(`/suppliers/${supplier.id}`)).supplier.balance, 0);
  purchaseOrder = (await call(`/purchase-orders/${purchaseOrder.id}`, { method: 'PATCH', body: { notes: 'Edited before confirmation' } })).order;
  assert.equal(purchaseOrder.notes, 'Edited before confirmation');
});

await check('Confirmed purchase order converts atomically into one credit purchase', async () => {
  await call(`/purchase-orders/${purchaseOrder.id}`, { method: 'PATCH', body: { status: 'CONFIRMED' } });
  const converted = await call(`/purchase-orders/${purchaseOrder.id}/convert`, { method: 'POST', expected: [200, 201] });
  assert.equal(converted.order.status, 'FULFILLED');
  assert.equal(converted.order.convertedPurchaseId, converted.purchase.id);
  assert.equal(converted.purchase.grandTotal, 177);
  assert.equal(converted.purchase.paymentType, 'CREDIT');
  assert.equal(converted.purchase.balanceAmount, 177);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 7);
  assert.equal((await call(`/suppliers/${supplier.id}`)).supplier.balance, 177);
  purchaseOrder = converted.order;
});

await check('Repeat purchase conversion is rejected without duplicate stock or bill effects', async () => {
  await call(`/purchase-orders/${purchaseOrder.id}/convert`, { method: 'POST', expected: [409] });
  assert.equal((await call(`/items/${item.id}`)).item.stock, 7);
  assert.equal((await call('/purchases?limit=100')).total, 1);
});

let partialPurchaseOrder;
await check('Purchase order partial fulfillment supports retries and a later final receipt', async () => {
  partialPurchaseOrder = (await call('/purchase-orders', {
    method: 'POST', expected: [200, 201],
    body: { supplierId: supplier.id, orderDate, gstType: 'INTRA', status: 'CONFIRMED', discount: 0, items: [{ itemId: item.id, quantity: 4, rate: 50, discount: 0, gstRate: 18 }] },
  })).order;
  const line = partialPurchaseOrder.items[0];
  const firstRequest = { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 1 }] };
  const first = await call(`/purchase-orders/${partialPurchaseOrder.id}/fulfill`, { method: 'POST', body: firstRequest, expected: [200, 201] });
  assert.equal(first.order.status, 'PARTIALLY_FULFILLED');
  assert.equal(first.order.items[0].fulfilledQuantity, 1);
  const retry = await call(`/purchase-orders/${partialPurchaseOrder.id}/fulfill`, { method: 'POST', body: firstRequest, expected: [200, 201] });
  assert.equal(retry.purchase.id, first.purchase.id);
  assert.equal((await call('/purchases?limit=100')).total, 2);
  await call(`/purchase-orders/${partialPurchaseOrder.id}/fulfill`, { method: 'POST', body: { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 4 }] }, expected: [409] });
  const final = await call(`/purchase-orders/${partialPurchaseOrder.id}/fulfill`, { method: 'POST', body: { requestId: randomUUID(), items: [{ orderItemId: line.id, quantity: 3 }] }, expected: [200, 201] });
  assert.equal(final.order.status, 'FULFILLED');
  assert.equal(final.order.items[0].fulfilledQuantity, 4);
  assert.equal(final.order.fulfillmentCount, 2);
  assert.equal(final.order.fulfillments.length, 2);
  assert.equal((await call(`/items/${item.id}`)).item.stock, 11);
  assert.equal((await call(`/suppliers/${supplier.id}`)).supplier.balance, 413);
});

await check('Order APIs enforce tenant isolation', async () => {
  const otherEmail = `order-isolation-${stamp}@example.com`;
  await call('/auth/register', {
    method: 'POST', auth: false, expected: [200, 201],
    body: { shopName: `Order Isolation ${stamp}`, name: 'Other Owner', email: otherEmail, password, phone: '9999999999' },
  });
  const ownerToken = token;
  token = (await call('/auth/mobile/login', { method: 'POST', auth: false, body: { email: otherEmail, password } })).token;
  await call(`/sales-orders/${salesOrder.id}`, { expected: [404] });
  await call(`/purchase-orders/${purchaseOrder.id}`, { expected: [404] });
  token = ownerToken;
});

await check('Backup round trip preserves orders, converted links, and order sequences', async () => {
  const backup = (await call('/backup/export')).backup;
  assert.equal(backup.salesOrders.length, 2);
  assert.equal(backup.purchaseOrders.length, 2);
  const partialSalesBackup = backup.salesOrders.find((order) => order.fulfillments?.length === 2);
  const partialPurchasesBackup = backup.purchaseOrders.find((order) => order.fulfillments?.length === 2);
  assert.ok(backup.salesOrders.some((order) => backup.sales.some((sale) => sale.id === order.convertedSaleId)));
  assert.ok(backup.purchaseOrders.some((order) => backup.purchases.some((purchase) => purchase.id === order.convertedPurchaseId)));
  assert.ok(partialSalesBackup);
  assert.ok(partialPurchasesBackup);
  assert.ok(partialSalesBackup.fulfillments.every((entry) => backup.sales.some((sale) => sale.id === entry.documentId)));
  assert.ok(partialPurchasesBackup.fulfillments.every((entry) => backup.purchases.some((purchase) => purchase.id === entry.documentId)));
  const restored = await call('/backup/import', { method: 'POST', body: { confirm: true, backup } });
  assert.equal(restored.restored.salesOrders, 2);
  assert.equal(restored.restored.purchaseOrders, 2);
  const after = (await call('/backup/export')).backup;
  assert.equal(after.salesOrders.length, 2);
  assert.equal(after.purchaseOrders.length, 2);
  assert.ok(after.salesOrders[0].convertedSaleId);
  assert.ok(after.purchaseOrders[0].convertedPurchaseId);
  assert.ok(after.sales.some((sale) => sale.id === after.salesOrders[0].convertedSaleId));
  assert.ok(after.purchases.some((purchase) => purchase.id === after.purchaseOrders[0].convertedPurchaseId));
  const restoredPartialSale = after.salesOrders.find((order) => order.fulfillments?.length === 2);
  const restoredPartialPurchase = after.purchaseOrders.find((order) => order.fulfillments?.length === 2);
  assert.ok(restoredPartialSale);
  assert.ok(restoredPartialPurchase);
  assert.ok(restoredPartialSale.fulfillments.every((entry) => after.sales.some((sale) => sale.id === entry.documentId)));
  assert.ok(restoredPartialSale.fulfillments.every((entry) => restoredPartialSale.items.some((line) => line.id === entry.items[0].orderItemId)));
  assert.ok(restoredPartialPurchase.fulfillments.every((entry) => after.purchases.some((purchase) => purchase.id === entry.documentId)));
  assert.ok(restoredPartialPurchase.fulfillments.every((entry) => restoredPartialPurchase.items.some((line) => line.id === entry.items[0].orderItemId)));
  assert.ok(after.shop.salesOrderSequence >= 1);
  assert.ok(after.shop.purchaseOrderSequence >= 1);
  const next = (await call('/sales-orders', {
    method: 'POST', expected: [200, 201],
    body: { customerId: after.customers[0].id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0, items: [{ itemId: after.items[0].id, quantity: 1, rate: 100, discount: 0, gstRate: 18 }] },
  })).order;
  assert.equal(next.orderNumber, 'SO-000003');
  const another = (await call('/sales-orders', {
    method: 'POST', expected: [200, 201],
    body: { customerId: after.customers[0].id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0, items: [{ itemId: after.items[0].id, quantity: 1, rate: 100, discount: 0, gstRate: 18 }] },
  })).order;
  assert.equal(another.orderNumber, 'SO-000004');
  assert.notEqual(next.id, another.id);
  const nextPurchase = (await call('/purchase-orders', {
    method: 'POST', expected: [200, 201],
    body: { supplierId: after.suppliers[0].id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0, items: [{ itemId: after.items[0].id, quantity: 1, rate: 50, discount: 0, gstRate: 18 }] },
  })).order;
  assert.equal(nextPurchase.orderNumber, 'PO-000003');
  const anotherPurchase = (await call('/purchase-orders', {
    method: 'POST', expected: [200, 201],
    body: { supplierId: after.suppliers[0].id, orderDate, gstType: 'INTRA', status: 'DRAFT', discount: 0, items: [{ itemId: after.items[0].id, quantity: 1, rate: 50, discount: 0, gstRate: 18 }] },
  })).order;
  assert.equal(anotherPurchase.orderNumber, 'PO-000004');
  assert.notEqual(nextPurchase.id, anotherPurchase.id);
});

console.log(`\n${checks} isolated order and backup checks passed.`);
