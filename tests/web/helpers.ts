import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const API_URL = (process.env.API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
export const PASSWORD = 'Demo@123';

export async function signIn(page: Page, email = 'owner@powerpoint.local', password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in to dashboard' }).click();
  await page.waitForURL('**/dashboard');
}

/** Types into a search field with suggestions, such as Customer or Supplier, and takes the first match. */
export async function pick(page: Page, field: string, text: string) {
  await page.getByRole('combobox', { name: field }).fill(text);
  await page.getByRole('option').filter({ hasText: text }).first().click();
}

/** Adds a catalogue item to the bill or order that is open. */
export async function addItem(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Search or scan an item' }).fill(name);
  await page.getByTestId('inventory-results').getByRole('option').filter({ hasText: name }).first().click();
  await expect(page.getByLabel(`Quantity for ${name}`, { exact: true })).toBeVisible();
}

export async function expectNoOverflow(page: Page, label: string) {
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflows, `Page overflow: ${label}`).toBe(false);
}

export async function call(request: APIRequestContext, token: string, method: 'GET' | 'POST' | 'PATCH', path: string, data?: object) {
  const response = await request.fetch(`${API_URL}${path}`, { method, headers: { Authorization: `Bearer ${token}` }, data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return (await response.json()).data;
}

/** A shop of its own, so a test never depends on what another one left behind. */
export async function createTenant(request: APIRequestContext, label: string) {
  const stamp = `${Date.now()}-${label}`;
  const email = `web-test-${stamp}@example.com`;
  const register = await request.post(`${API_URL}/auth/register`, {
    data: { shopName: `Web test ${stamp}`, name: 'Web Test Owner', email, password: PASSWORD, phone: '9999999999' },
  });
  expect(register.ok()).toBe(true);
  const login = await request.post(`${API_URL}/auth/mobile/login`, { data: { email, password: PASSWORD } });
  expect(login.ok()).toBe(true);
  return { email, token: (await login.json()).data.token as string };
}

export async function createItem(request: APIRequestContext, token: string, values: { name: string; [field: string]: unknown }) {
  const { item } = await call(request, token, 'POST', '/items', {
    sku: `WEB-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
    hsnCode: '8544',
    unit: 'PCS',
    purchasePrice: 50,
    sellingPrice: 100,
    gstRate: 18,
    stock: 10,
    lowStockThreshold: 2,
    isActive: true,
    ...values,
  });
  return item as { id: string; name: string };
}
