import { test, expect } from '@playwright/test';

test('admin can edit and save the three homepage highlight figures', async ({ page }) => {
  const initialHighlights = {
    eyebrow: 'EDUKEN COMMUNITY',
    title: 'A clearer path to your next opportunity.',
    note: 'Illustrative community highlights, not live counters. Figures are updated occasionally.',
    items: [
      { value: '11', label: 'UTME subject areas', detail: 'Practice and revision across the subjects EDUKEN supports.' },
      { value: '180', label: 'Questions in a full mock', detail: 'A full-length UTME-style practice session.' },
      { value: '12', label: 'Ways to explore EDUKEN', detail: 'From CBT and admissions to scholarships, jobs and other services.' },
    ],
  };
  let savedSettings = null;
  let settingsWriteRequests = 0;
  let settingsWriteUrl = '';
  let authorizationUrl = '';
  let appRoot = '';

  await page.route('**/auth/v1/user', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: 'homepage-highlights-admin-test',
      email: 'admin@example.test',
      app_metadata: { provider: 'google' },
    }),
  }));
  await page.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
  }));
  await page.route('**/api/homepage-highlights', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ highlights: initialHighlights }),
  }));
  await page.route('**/api/admin/**', async route => {
    const pathname = new URL(route.request().url()).pathname.replace(/\/+$/, '');
    if (pathname.endsWith('/session')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ admin: true }) });
    }
    if (pathname.endsWith('/system-settings') && route.request().method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ settings: {
          subscriberNotificationsEnabled: true,
          deadlineEmailAlertsEnabled: true,
          defaultNotifyOnPublish: false,
          homepageHighlights: initialHighlights,
        } }),
      });
    }
    if (pathname.endsWith('/system-settings') && route.request().method() === 'PUT') {
      settingsWriteRequests += 1;
      settingsWriteUrl = route.request().url();
      const payload = route.request().postDataJSON();
      savedSettings = payload?.settings ?? payload;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, settings: savedSettings }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
  });
  await page.addInitScript(() => {
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      localStorage.removeItem('eduken_auth_session');
      sessionStorage.removeItem('eduken_admin_oauth_pending');
    }
  });
  await page.route('**/auth/v1/authorize**', async route => {
    authorizationUrl = route.request().url();
    await route.fulfill({ status: 302, headers: { location: appRoot } });
  });

  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  appRoot = new URL('/', page.url()).toString();
  await page.getByRole('button', { name: /Continue with Google/i }).click({ noWaitAfter: true });
  await expect.poll(() => authorizationUrl).toContain('/auth/v1/authorize');
  expect(new URL(new URL(authorizationUrl).searchParams.get('redirect_to')).pathname).toBe('/admin');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending'))).not.toBeNull();
  await page.goto('/#access_token=synthetic-admin-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => new URL(page.url()).pathname).toBe('/admin');
  await expect(page.locator('.admin-shell')).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending'))).toBeNull();

  await page.getByRole('button', { name: /Manage System/i }).click();
  await expect(page.getByRole('heading', { name: 'Homepage highlights' })).toBeVisible();
  await page.getByLabel('Highlight 1 value').fill('12');
  await page.getByRole('button', { name: 'Save homepage highlights' }).click();

  await expect.poll(() => settingsWriteRequests).toBe(1);
  expect(settingsWriteUrl).toContain('playwright-isolated.invalid');
  await expect.poll(() => savedSettings?.homepageHighlights?.items?.[0]?.value).toBe('12');
  expect(savedSettings.subscriberNotificationsEnabled).toBe(true);
  expect(savedSettings.deadlineEmailAlertsEnabled).toBe(true);
  expect(savedSettings.defaultNotifyOnPublish).toBe(false);
});
