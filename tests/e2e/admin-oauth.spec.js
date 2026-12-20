import { test, expect } from '@playwright/test';

test('admin OAuth callback restores the private route when Auth returns to the site root', async ({ page }) => {
  const context = page.context();
  let adminSessionChecks = 0;
  await context.route('**/auth/v1/user', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: 'oauth-admin-route-test',
      email: 'admin@example.test',
      app_metadata: { provider: 'google' },
    }),
  }));
  await context.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
  }));
  await context.route('**/functions/v1/eduken-api/api/admin/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/session')) adminSessionChecks += 1;
    const payload = pathname.endsWith('/session')
      ? { admin: true }
      : pathname.endsWith('/system-settings')
        ? { settings: {} }
        : { items: [] };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
  });

  await page.addInitScript(() => {
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      localStorage.removeItem('eduken_auth_session');
      sessionStorage.removeItem('eduken_admin_oauth_pending');
    }
  });
  let authorizationUrl = '';
  let appRoot = '';
  await page.route('**/auth/v1/authorize**', async route => {
    authorizationUrl = route.request().url();
    // Simulate the provider returning to the app's own configured Site URL (/)
    // so sessionStorage remains readable on the same origin.
    await route.fulfill({
      status: 302,
      headers: { location: appRoot },
    });
  });

  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  appRoot = new URL('/', page.url()).toString();
  await page.getByRole('button', { name: /Continue with Google/i }).click({ noWaitAfter: true });
  await expect.poll(() => authorizationUrl).toContain('/auth/v1/authorize');
  expect(new URL(new URL(authorizationUrl).searchParams.get('redirect_to')).pathname).toBe('/admin');
  await expect.poll(async () => {
    try { return await page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending')); }
    catch { return null; } // OAuth navigation can replace the document between polling attempts.
  }).not.toBeNull();

  // Simulate Supabase falling back to its configured same-origin Site URL (/).
  await page.goto('/#access_token=synthetic-admin-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => new URL(page.url()).pathname).toBe('/admin');
  await expect(page.locator('.admin-shell')).toBeVisible();
  expect(adminSessionChecks).toBe(1);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending'))).toBeNull();
});
