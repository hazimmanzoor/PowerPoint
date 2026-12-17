import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

test('PWA manifest, service worker, safe cache, and forced-offline fallback', async ({ page, context }) => {
  const manifestResponse = await page.request.get('/manifest.webmanifest');
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  expect(manifest.name).toContain('Power Point Electricals');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/dashboard');
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '192x192')).toBe(true);
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '512x512')).toBe(true);
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true);

  await page.goto('/login');
  const scriptUrl = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return registration.active?.scriptURL;
  });
  expect(scriptUrl).toContain('/sw.js');

  const cachedUrls = await page.evaluate(async () => {
    const cache = await caches.open('power-point-static-v1');
    return (await cache.keys()).map((request) => request.url);
  });
  expect(cachedUrls.some((url) => url.endsWith('/offline'))).toBe(true);
  expect(cachedUrls.some((url) => url.includes('/icons/pwa-192.png'))).toBe(true);
  expect(cachedUrls.some((url) => url.includes('/api/'))).toBe(false);
  expect(cachedUrls.some((url) => url.includes('/dashboard'))).toBe(false);
  expect(cachedUrls.some((url) => url.includes('/customers'))).toBe(false);

  await context.setOffline(true);
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'You’re offline', exact: true })).toBeVisible();
  await expect(page.getByText('Private invoices and account records are never stored for offline viewing.')).toBeVisible();
  await context.setOffline(false);
});

test('browser authentication restoration does not persist a session token in localStorage', async ({ page }) => {
  await signIn(page);

  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('electric-shop-store') || '{}'));
  expect(persisted.state.token).toBeUndefined();
  expect(persisted.state.user.email).toBe('owner@powerpoint.local');

  await page.reload();
  await expect(page.getByRole('heading', { name: /Good to see you/i })).toBeVisible();
  const afterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('electric-shop-store') || '{}'));
  expect(afterReload.state.token).toBeUndefined();
});
