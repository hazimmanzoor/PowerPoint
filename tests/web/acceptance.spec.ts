import { test, expect } from '@playwright/test';
import { stat } from 'node:fs/promises';
import { addItem, API_URL, expectNoOverflow, pick, signIn } from './helpers';

test('login, live reports, ledger, PDF, theme, and responsive layout', async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));

  await signIn(page);
  await expect(page.getByRole('heading', { name: /Good to see you/i })).toBeVisible();
  await expect(page.getByText("Today's sales", { exact: true })).toBeVisible();
  await expect(page.getByText('Low stock alert', { exact: true })).toBeVisible();
  await expect(page.getByText("Today's purchases", { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent purchases', exact: true })).toBeVisible();

  await page.goto('/sales');
  await expect(page.getByRole('heading', { name: 'Sales & invoices', exact: true })).toBeVisible();
  const firstInvoice = page.locator('table tbody tr').first().getByRole('link').first();
  await expect(firstInvoice).toBeVisible();
  await firstInvoice.click();
  await page.waitForURL(/\/sales\/[a-f\d]{24}$/i);
  const downloadEvent = page.waitForEvent('download', { timeout: 30_000 });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const path = await download.path();
  expect(path).toBeTruthy();
  expect((await stat(path!)).size).toBeGreaterThan(1_000);

  await page.goto('/reports');
  for (const label of ['Overview', 'GSTR-1', 'GSTR-3B', 'Stock', 'Profit & Loss']) {
    const tab = page.getByRole('tab', { name: label, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('This could not be loaded', { exact: true })).toHaveCount(0);
  }

  await page.goto('/items/new');
  await page.getByLabel('HSN code').fill('8539');
  // The usual rate for the code is only suggested. New items start at 0% until the shop picks one.
  await expect(page.getByLabel('GST rate')).toHaveValue('0');
  await page.getByRole('button', { name: 'Use 18%', exact: true }).click();
  await expect(page.getByLabel('GST rate')).toHaveValue('18');

  await page.goto('/settings');
  for (const label of ['Shop Details', 'Users', 'Tax & Invoice', 'Backup']) {
    const tab = page.getByRole('tab', { name: label, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('This could not be loaded', { exact: true })).toHaveCount(0);
  }

  await page.goto('/customers');
  const firstCustomer = page.locator('table tbody tr').first().getByRole('link').first();
  await expect(firstCustomer).toBeVisible();
  await firstCustomer.click();
  await page.waitForURL(/\/customers\/[a-f\d]{24}$/i);
  await page.getByRole('tab', { name: 'Statement', exact: true }).click();
  await expect(page.getByText('Closing balance', { exact: true })).toBeVisible();

  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Choose color theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Choose color theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Choose color theme' }).click();
  await page.getByRole('menuitemradio', { name: 'System', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  for (const width of [320, 375, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await expect(page.getByRole('link', { name: 'Purchases', exact: true })).toBeVisible();
      await page.getByRole('complementary').getByRole('button', { name: 'Close navigation' }).click();
    }
    await expectNoOverflow(page, `dashboard at ${width}px`);
  }

  for (const zoom of [80, 100, 125, 150]) {
    await page.evaluate((value) => { document.body.style.zoom = `${value}%`; }, zoom);
    await expectNoOverflow(page, `dashboard at ${zoom}% zoom`);
  }

  expect(runtimeErrors).toEqual([]);
});

test('expired sessions preserve and restore the requested destination', async ({ page }) => {
  await signIn(page);
  await page.goto('/reports');

  const meResponse = await page.request.get(`${API_URL}/auth/me`);
  expect(meResponse.ok()).toBe(true);
  const meBody = await meResponse.json();
  const sessionsResponse = await page.request.get(`${API_URL}/auth/sessions`);
  expect(sessionsResponse.ok()).toBe(true);
  const sessionsBody = await sessionsResponse.json();
  const currentSession = sessionsBody.data.sessions.find((session: { isCurrent: boolean }) => session.isCurrent);
  expect(currentSession).toBeTruthy();
  const revokeResponse = await page.request.delete(`${API_URL}/auth/sessions/${currentSession.id}`, {
    headers: { 'X-CSRF-Token': meBody.data.csrfToken, Origin: new URL(page.url()).origin },
  });
  expect(revokeResponse.ok()).toBe(true);

  await page.reload();
  await page.waitForURL(/\/login\?session=expired&redirect=.*reports/);
  await expect(page.getByText('Session expired', { exact: true })).toBeVisible();
  await page.getByLabel('Email address').fill('owner@powerpoint.local');
  await page.getByLabel('Password', { exact: true }).fill('Demo@123');
  await page.getByRole('button', { name: 'Sign in to dashboard' }).click();
  await page.waitForURL('**/reports');
  await expect(page.getByRole('heading', { name: 'Reports & GST', exact: true })).toBeVisible();
});

test('POS and purchase forms create cash, credit, and server-draft documents', async ({ page }) => {
  await signIn(page);

  const startSale = async (payment: 'CASH' | 'CREDIT' | 'DRAFT') => {
    await page.goto('/sales/new');
    await pick(page, 'Customer', 'Sharma Constructions');
    await addItem(page, 'Philips 9W LED Bulb');
    if (payment === 'CREDIT') await page.getByText('On credit', { exact: true }).click();
    if (payment === 'CASH') await expect(page.getByLabel('Amount received')).not.toHaveValue('0');
    await page.getByRole('button', { name: payment === 'DRAFT' ? 'Save as draft' : 'Complete sale', exact: true }).click();
    await page.waitForURL(/\/sales\/[a-f\d]{24}$/i);
    await expect(page.getByText('Payment status', { exact: true })).toBeVisible();
    if (payment === 'DRAFT') await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible();
  };

  await startSale('CASH');
  await startSale('CREDIT');
  await startSale('DRAFT');

  await page.goto('/purchases/new');
  await pick(page, 'Supplier', 'Maharashtra Cable Distributors');
  await page.getByLabel('Supplier bill no.').fill(`E2E-${Date.now()}`);
  await addItem(page, 'Philips 9W LED Bulb');
  await expect(page.getByLabel('Amount paid')).not.toHaveValue('0');
  await page.getByRole('button', { name: 'Complete purchase', exact: true }).click();
  await page.waitForURL(/\/purchases\/[a-f\d]{24}$/i);
  await expect(page.getByText('Payment status', { exact: true })).toBeVisible();
});

test('custom customer, custom item, GST toggle, and dropdown interactions', async ({ page }) => {
  await signIn(page);
  await page.goto('/sales/new');
  const gstToggle = page.getByRole('switch', { name: 'Apply GST' });
  if (await gstToggle.getAttribute('aria-checked') !== 'true') await gstToggle.click();
  await expect(gstToggle).toHaveAttribute('aria-checked', 'true');

  const customer = `Playwright Customer ${Date.now()}`;
  await page.getByRole('combobox', { name: 'Customer', exact: true }).fill(customer);
  await page.getByRole('option').filter({ hasText: customer }).first().click();
  await page.getByLabel('Phone (optional)').fill(`9${String(Date.now()).slice(-9)}`);

  const search = page.getByRole('combobox', { name: 'Search or scan an item' });
  await search.focus();
  await expect(page.getByTestId('inventory-results')).toBeVisible();
  await page.getByRole('heading', { name: 'New sale', exact: true }).click();
  await expect(page.getByTestId('inventory-results')).toHaveCount(0);
  await search.focus();
  await expect(page.getByTestId('inventory-results')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('inventory-results')).toHaveCount(0);

  const addCustomItem = async () => {
    await page.getByRole('button', { name: 'Custom item', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Item / service name').fill('On-site labour');
    await dialog.getByLabel('Description (optional)').fill('Two hours of installation work');
    await dialog.getByLabel('HSN / SAC (optional)').fill('9983');
    await dialog.getByLabel(/^Quantity/).fill('2');
    await dialog.getByLabel(/^Rate \(₹\)/).fill('250');
    await dialog.getByLabel('Discount (₹)', { exact: true }).fill('50');
    await dialog.getByLabel('GST rate', { exact: true }).selectOption('18');
    await dialog.getByRole('button', { name: 'Add to sale', exact: true }).click();
    await expect(page.getByText('On-site labour', { exact: true })).toBeVisible();
  };

  await addCustomItem();
  await page.getByRole('button', { name: 'Remove On-site labour', exact: true }).click();
  await expect(page.getByText('Your bill is empty', { exact: true })).toBeVisible();
  await addCustomItem();

  await gstToggle.click();
  await expect(gstToggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByLabel('Amount received')).toHaveValue('450');
  await page.getByRole('button', { name: 'Complete sale', exact: true }).click();
  await page.waitForURL(/\/sales\/[a-f\d]{24}$/i);
  await expect(page.getByText(customer, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('No GST / zero rated', { exact: true })).toBeVisible();
  await expect(page.getByRole('table').getByText('On-site labour', { exact: true })).toBeVisible();

  const downloadEvent = page.waitForEvent('download', { timeout: 30_000 });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const path = await download.path();
  expect((await stat(path!)).size).toBeGreaterThan(1_000);
});
