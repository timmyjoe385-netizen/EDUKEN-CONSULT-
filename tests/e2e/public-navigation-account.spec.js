import { test, expect } from '@playwright/test';

const emptyPublicContent = {
  opportunities: [],
  admissions: [],
  updates: [],
  faqs: [],
  services: [],
};

test.beforeEach(async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(emptyPublicContent),
    }),
  );
});

test('mobile drawer opens, scrolls independently, exposes all service links and closes from its backdrop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await expect(toggle).toBeVisible();
  await toggle.click();

  const drawer = page.locator('#primary-navigation');
  await expect(drawer).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeAttached();
  await expect(drawer.getByRole('link', { name: /Login \/ My Account/ })).toBeAttached();
  await expect(drawer.getByRole('link', { name: 'Register' })).toBeAttached();

  const drawerStyle = await drawer.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      position: style.position,
      overflowY: style.overflowY,
      height: Number.parseFloat(style.height),
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    };
  });
  expect(drawerStyle.position).toBe('fixed');
  expect(['auto', 'scroll']).toContain(drawerStyle.overflowY);
  expect(drawerStyle.height).toBeGreaterThan(700);
  expect(drawerStyle.scrollHeight).toBeGreaterThan(drawerStyle.clientHeight);

  const serviceGroup = drawer.locator('.mobile-service-details');
  await serviceGroup.locator('summary').click();
  await expect(serviceGroup.locator('.mobile-service-submenu a').first()).toBeAttached();
  expect(await serviceGroup.locator('.mobile-service-submenu a').count()).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Close navigation menu' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
});

test('mobile drawer closes with Escape and restores page scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Open navigation' }).click();

  await expect(page.locator('#primary-navigation')).toBeVisible();
  await expect.poll(() => page.locator('body').evaluate(element => getComputedStyle(element).overflow)).toBe('hidden');

  await page.keyboard.press('Escape');
  await expect(page.locator('#primary-navigation')).toBeHidden();
  await expect.poll(() => page.locator('body').evaluate(element => element.style.overflow)).toBe('');
});

test('returning Google-signed-in students are not forced through the new login prompt', async ({ page }) => {
  await page.addInitScript(() => {
    const session = {
      access_token: 'existing-student-access-token',
      refresh_token: 'existing-student-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: 'existing-student-user',
        email: 'returning.student@example.test',
        app_metadata: { provider: 'google', providers: ['google'] },
        user_metadata: { full_name: 'Returning Student' },
      },
    };
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(session));
  });

  await page.goto('/my-eduken?account=login', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Your student workspace.' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Sign in to EDUKEN/i })).toHaveCount(0);
});

test('new visitors can still open the login and registration choices from the public account links', async ({ page }) => {
  await page.goto('/my-eduken?account=login', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('dialog', { name: /Sign in to EDUKEN/i })).toBeVisible();
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create your EDUKEN account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create account with Google' })).toBeVisible();
});
