import { test, expect } from '@playwright/test';

test('homepage highlights load from the isolated API below the welcome hero', async ({ page }) => {
  let requestedUrl = '';
  await page.route('**/api/homepage-highlights', async route => {
    requestedUrl = route.request().url();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ highlights: {
        eyebrow: 'EDUKEN TEST SNAPSHOT',
        title: 'A clear next step',
        note: 'Static platform highlights, not live counters.',
        items: [
          { value: '11', label: 'UTME subjects', detail: 'Practice across the supported subjects.' },
          { value: '180', label: 'Full mock questions', detail: 'A full-length practice session.' },
          { value: '12', label: 'Support pathways', detail: 'Guidance across student needs.' },
        ],
      } }),
    });
  });
  await page.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ opportunities: [], admissions: [], updates: [
      { id: 'homepage-test-update', title: 'Test newsroom update', category: 'Admissions', date: '2026-12-22', body: 'A test update for the homepage preview.' },
    ], faqs: [], services: [] }),
  }));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const highlights = page.locator('.homepage-highlights');
  await expect(highlights).toBeVisible();
  await expect(highlights).toContainText('EDUKEN TEST SNAPSHOT');
  await expect(highlights).toContainText('Static platform highlights, not live counters.');
  await expect(highlights).toContainText('180');
  expect(new URL(requestedUrl).pathname).toContain('/functions/v1/eduken-homepage-preview/api/homepage-highlights');
  const order = await page.evaluate(() => {
    const hero = document.querySelector('#home');
    const section = document.querySelector('.homepage-highlights');
    const discover = document.querySelector('#discover');
    return Boolean(hero && section && discover &&
      (hero.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      (section.compareDocumentPosition(discover) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  expect(order).toBe(true);
  await expect(page.locator('.newsroom-preview')).toHaveAttribute('id', 'updates');
  await expect(page.locator('.newsroom-cta a[href="/newsroom"]')).toBeVisible();
  await expect(page.locator('.update-grid')).toHaveCount(0);
  await expect(page.locator('.trust-section .stats')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const layout = await highlights.evaluate(el => {
    const cards = Array.from(el.querySelectorAll('.homepage-highlights__item'));
    const bounds = el.getBoundingClientRect();
    return { left: bounds.left, right: bounds.right, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, tops: cards.map(card => card.getBoundingClientRect().top) };
  });
  expect(layout.left).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeLessThanOrEqual(390);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.tops[0]).toBeLessThan(layout.tops[1]);
  expect(layout.tops[1]).toBeLessThan(layout.tops[2]);
});

test('admin can edit and save homepage highlights through isolated settings API', async ({ page }) => {
  const initial = {
    eyebrow: 'EDUKEN COMMUNITY',
    title: 'A clearer path to your next opportunity.',
    note: 'Illustrative community highlights, not live counters. Figures are updated occasionally.',
    items: [
      { value: '11', label: 'UTME subject areas', detail: 'Practice and revision across the subjects EDUKEN supports.' },
      { value: '180', label: 'Questions in a full mock', detail: 'A full-length UTME-style practice session.' },
      { value: '12', label: 'Ways to explore EDUKEN', detail: 'From CBT and admissions to scholarships, jobs and other services.' },
    ],
  };
  let saved = null;
  let settingsUrl = '';
  let authorizeUrl = '';
  let rootUrl = '';
  await page.route('**/auth/v1/user', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ id: 'test-admin', email: 'admin@example.test', app_metadata: { provider: 'google' } }),
  }));
  await page.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
  }));
  await page.route('**/api/homepage-highlights', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ highlights: initial }),
  }));
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/session')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ admin: true }) });
    if (path.endsWith('/system-settings') && route.request().method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ settings: {
        subscriberNotificationsEnabled: true, deadlineEmailAlertsEnabled: true, defaultNotifyOnPublish: false, homepageHighlights: initial,
      } }) });
    }
    if (path.endsWith('/system-settings') && route.request().method() === 'PUT') {
      settingsUrl = route.request().url();
      saved = route.request().postDataJSON()?.settings;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, settings: saved }) });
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
    authorizeUrl = route.request().url();
    await route.fulfill({ status: 302, headers: { location: rootUrl } });
  });
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  rootUrl = new URL('/', page.url()).toString();
  await page.getByRole('button', { name: /Continue with Google/i }).click({ noWaitAfter: true });
  await expect.poll(() => authorizeUrl).toContain('/auth/v1/authorize');
  await page.goto('/#access_token=synthetic-admin-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => new URL(page.url()).pathname).toBe('/admin');
  await expect(page.locator('.admin-shell')).toBeVisible();
  await page.getByRole('button', { name: /Manage System/i }).click();
  await expect(page.getByRole('heading', { name: 'Homepage highlights' })).toBeVisible();
  await page.getByLabel('Highlight 1 value').fill('12');
  await page.getByRole('button', { name: 'Save homepage highlights' }).click();
  await expect.poll(() => saved?.homepageHighlights?.items?.[0]?.value).toBe('12');
  expect(new URL(settingsUrl).pathname).toContain('/functions/v1/eduken-homepage-preview/api/admin/system-settings');
  expect(saved.subscriberNotificationsEnabled).toBe(true);
  expect(saved.deadlineEmailAlertsEnabled).toBe(true);
  expect(saved.defaultNotifyOnPublish).toBe(false);
});
