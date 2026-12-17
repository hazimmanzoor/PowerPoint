import { test, expect, type APIRequestContext } from '@playwright/test';
import { addItem, API_URL, createItem, createTenant, expectNoOverflow, pick, signIn } from './helpers';

async function stock(request: APIRequestContext, token: string, id: string) {
  const response = await request.get(`${API_URL}/items/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok()).toBe(true);
  return (await response.json()).data.item.stock as number;
}

test('sales order page preserves draft stock and converts once through the UI', async ({ page, request }) => {
  const tenant = await createTenant(request, 'sale');
  const item = await createItem(request, tenant.token, { name: 'Order UI Cable' });
  await signIn(page, tenant.email);

  await page.goto('/sales-orders');
  await expect(page.getByRole('heading', { name: 'Sales orders', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'New sales order', exact: true }).click();
  await addItem(page, 'Order UI Cable');
  await expect(page.getByText('₹118.00', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save as draft', exact: true }).click();
  await page.waitForURL(/\/sales-orders\/[a-f\d]{24}$/i);
  await expect(page.getByText('Draft order', { exact: true })).toBeVisible();
  await expect(page.getByText('Order total', { exact: true })).toBeVisible();
  expect(await stock(request, tenant.token, item.id)).toBe(10);

  await page.getByRole('button', { name: 'Confirm order', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Convert to sale', exact: true })).toBeVisible();
  expect(await stock(request, tenant.token, item.id)).toBe(10);
  await page.getByRole('button', { name: 'Convert to sale', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Convert to sale', exact: true }).click();
  await page.waitForURL(/\/sales\/[a-f\d]{24}$/i);
  await expect(page.getByText('Payment status', { exact: true })).toBeVisible();
  await expect(page.getByText('₹118.00', { exact: true }).first()).toBeVisible();
  expect(await stock(request, tenant.token, item.id)).toBe(9);

  await page.goto('/sales-orders');
  await expect(page.locator('table tbody').getByText('Fulfilled', { exact: true }).first()).toBeVisible();
});

test('confirmed purchase order converts into a credit purchase through the UI', async ({ page, request }) => {
  const tenant = await createTenant(request, 'purchase');
  const item = await createItem(request, tenant.token, { name: 'Order UI Cable' });
  const supplierResponse = await request.post(`${API_URL}/suppliers`, {
    headers: { Authorization: `Bearer ${tenant.token}` },
    data: { name: 'Order UI Supplier', phone: '9999999999', openingBalance: 0, isActive: true },
  });
  expect(supplierResponse.ok()).toBe(true);
  await signIn(page, tenant.email);

  await page.goto('/purchase-orders');
  await expect(page.getByRole('heading', { name: 'Purchase orders', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'New purchase order', exact: true }).click();
  await pick(page, 'Supplier', 'Order UI Supplier');
  await addItem(page, 'Order UI Cable');
  expect(await stock(request, tenant.token, item.id)).toBe(10);
  await page.getByRole('button', { name: 'Confirm order', exact: true }).click();
  await page.waitForURL(/\/purchase-orders\/[a-f\d]{24}$/i);
  await page.getByRole('button', { name: 'Convert to purchase', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Convert to purchase', exact: true }).click();
  await page.waitForURL(/\/purchases\/[a-f\d]{24}$/i);
  await expect(page.getByText('Payment status', { exact: true })).toBeVisible();
  await expect(page.getByText('₹59.00', { exact: true }).first()).toBeVisible();
  expect(await stock(request, tenant.token, item.id)).toBe(11);
});

test('new order list and form pages do not overflow a 375px mobile viewport', async ({ page, request }) => {
  const tenant = await createTenant(request, 'responsive');
  await signIn(page, tenant.email);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ['/sales-orders', '/sales-orders/new', '/purchase-orders', '/purchase-orders/new']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await expectNoOverflow(page, `${route} at 375px`);
  }
});
