import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { addItem, API_URL, call, createItem, createTenant, expectNoOverflow, signIn } from './helpers';

/** Problems that were found and fixed once. Each test uses a shop of its own. */

test('a bill with odd prices is saved for exactly the amount on screen', async ({ page, request }) => {
  const { email, token } = await createTenant(request, 'totals');
  const lines = [
    { name: 'Totals Cable', sellingPrice: 3501.55, gstRate: 18, quantity: 2 },
    { name: 'Totals Switch', sellingPrice: 6.03, gstRate: 28, quantity: 10 },
    { name: 'Totals Clip', sellingPrice: 0.7, gstRate: 18, quantity: 2 },
  ];
  for (const { quantity, ...item } of lines) await createItem(request, token, { ...item, stock: quantity });
  await signIn(page, email);
  await page.goto('/sales/new');
  for (const line of lines) {
    await addItem(page, line.name);
    await page.getByLabel(`Quantity for ${line.name}`, { exact: true }).fill(String(line.quantity));
  }
  await expect(page.getByLabel('Amount received')).toHaveValue('8342');
  await page.getByRole('button', { name: 'Complete sale', exact: true }).click();
  await page.waitForURL(/\/sales\/[a-f\d]{24}$/i);
  const { sale } = await call(request, token, 'GET', `/sales/${page.url().split('/').pop()}`);
  expect([sale.grandTotal, sale.paidAmount, sale.balanceAmount].map(Number)).toEqual([8342, 8342, 0]);
});

test('an unfinished bill is still there after a reload, and scanning adds to it', async ({ page, request }) => {
  const { email, token } = await createTenant(request, 'scan');
  const barcode = '8901234500017';
  await createItem(request, token, { name: 'Scanned Plug', barcode });
  await signIn(page, email);
  await page.goto('/sales/new');
  const quantity = page.getByLabel('Quantity for Scanned Plug', { exact: true });
  const scan = async () => {
    await page.getByRole('combobox', { name: 'Search or scan an item' }).click();
    await page.keyboard.type(barcode, { delay: 2 });
    await page.keyboard.press('Enter');
  };
  await scan();
  await expect(quantity).toHaveValue('1');
  await scan();
  await expect(quantity).toHaveValue('2');
  await page.reload();
  await expect(quantity).toHaveValue('2');
});

test('staff see no profit or financial reports, and cannot edit items', async ({ page, request }) => {
  const { token } = await createTenant(request, 'staff');
  const item = await createItem(request, token, { name: 'Staff View Cable' });
  const email = `web-test-staff-${Date.now()}@example.com`;
  await call(request, token, 'POST', '/users', { name: 'Counter Staff', email, password: 'Counter123', role: 'STAFF' });
  await signIn(page, email, 'Counter123');
  await expect(page.getByRole('heading', { name: /Good to see you/i })).toBeVisible();
  await expect(page.getByText(/profit/i)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Reports & GST' })).toHaveCount(0);
  await page.goto('/reports');
  await expect(page.getByText('This is not part of your role', { exact: true })).toBeVisible();
  expect((await page.request.get(`${API_URL}/reports/profit-loss`)).status()).toBe(403);
  expect((await page.request.get(`${API_URL}/reports/stock`)).status()).toBe(403);
  await page.goto(`/items/${item.id}/edit`);
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
});

test('a changed password signs out every device and works from then on', async ({ page, request }) => {
  const { email, token } = await createTenant(request, 'password');
  await signIn(page, email);
  await page.goto('/sessions');
  await page.getByRole('button', { name: 'Change password' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Present password').fill('Demo@123');
  await dialog.getByLabel('New password', { exact: true }).fill('Changed@456');
  await dialog.getByLabel('New password again').fill('Changed@456');
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await page.waitForURL(/\/login\?password=changed/);
  expect((await request.get(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
  await signIn(page, email, 'Changed@456');
});

test('a backup is checked before it replaces anything, and brings everything back', async ({ page, request }) => {
  const { email, token } = await createTenant(request, 'backup');
  await createItem(request, token, { name: 'Backed Up Cable' });
  await signIn(page, email);
  await page.goto('/settings?tab=backup');
  const downloads = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const backup = await readFile(await (await downloads).path());

  const picker = page.locator('input[type=file][accept*=json]');
  await picker.setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByText('This file is not a backup made by this app.')).toBeVisible();

  await createItem(request, token, { name: 'Added Later' });
  await picker.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('1 item', { exact: false })).toBeVisible();
  const replace = dialog.getByRole('button', { name: 'Replace everything' });
  await expect(replace).toBeDisabled();
  await dialog.getByLabel('Yes, replace everything in this shop').check();
  const copy = page.waitForEvent('download');
  await replace.click();
  expect(await readFile(await (await copy).path(), 'utf8')).toContain('Added Later');
  await expect(page.getByText('Backup restored', { exact: true })).toBeVisible({ timeout: 60_000 });
  const { items } = await call(request, token, 'GET', '/items?limit=50');
  expect(items.map((item: { name: string }) => item.name)).toEqual(['Backed Up Cable']);
});

for (const theme of ['Light', 'Dark']) {
  test(`every main page fits a phone (${theme.toLowerCase()} theme)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(`${page.url()} ${error.message}`));
    await signIn(page);
    await page.getByRole('button', { name: 'Choose color theme' }).click();
    await page.getByRole('menuitemradio', { name: theme, exact: true }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    const pages = [
      '/dashboard', '/sales', '/sales/new', '/purchases', '/purchases/new', '/items', '/items/new', '/customers', '/suppliers', '/payments', '/expenses',
      '/reports', '/reports?tab=gstr1', '/reports?tab=stock', '/cashbook', '/daybook', '/stock-valuation', '/stock-movements', '/trade-analytics',
      '/settings', '/sessions', '/more',
    ];
    for (const path of pages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('color-scheme', theme.toLowerCase());
      await page.waitForLoadState('networkidle');
      await expectNoOverflow(page, `${path} at 375px`);
    }
    expect(errors).toEqual([]);
  });
}

test('a very long name or code cannot push a page or an invoice out of shape', async ({ page, request }) => {
  const { email, token } = await createTenant(request, 'long');
  const long = 'HAVELLS-CRABTREE-32A-DOUBLE-POLE-'.repeat(5);
  const item = await createItem(request, token, { name: long, sku: long.slice(0, 80), category: long.slice(0, 100), sellingPrice: 987654.32, stock: 10, lowStockThreshold: 9 });
  const { customer } = await call(request, token, 'POST', '/customers', { name: long, city: long.slice(0, 100) });
  const { sale } = await call(request, token, 'POST', '/sales', {
    customerId: customer.id, invoiceDate: new Date().toISOString(), gstType: 'INTRA', paymentType: 'CREDIT', notes: long,
    items: [{ itemId: item.id, quantity: 3, rate: 987654.32, discount: 1000, gstRate: 18 }],
  });
  await signIn(page, email);
  for (const path of ['/dashboard', '/items', '/customers', `/customers/${customer.id}`, `/sales/${sale.id}`, `/sales/${sale.id}/edit`]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    for (const width of [1280, 768, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoOverflow(page, `${path} at ${width}px`);
    }
  }
  // The invoice clips what does not fit, so its last column has to be looked at as well.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/sales/${sale.id}`);
  await expect(page.getByRole('columnheader', { name: 'Amount' })).toBeInViewport({ ratio: 1 });
});

test('pages are sent with protective headers', async ({ request }) => {
  const headers = (await request.get('/login')).headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['permissions-policy']).toContain('camera=(self)');
  expect(headers['x-powered-by']).toBeUndefined();
});
