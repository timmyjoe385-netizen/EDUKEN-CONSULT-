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
  const backdrop = page.getByRole('button', { name: 'Dismiss navigation backdrop' });
  await expect(backdrop).toBeAttached();
  await expect(drawer.getByRole('link', { name: 'Login' })).toBeAttached();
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

  await backdrop.click({ position: { x: 5, y: 5 } });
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

test('returning students with the previous Supabase browser session are restored without another Google prompt', async ({ page }) => {
  await page.addInitScript(() => {
    const previousSession = {
      access_token: 'legacy-returning-student-access-token',
      refresh_token: 'legacy-returning-student-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: 'legacy-returning-student',
        email: 'legacy.student@example.test',
        app_metadata: { provider: 'google', providers: ['google'] },
        user_metadata: { full_name: 'Legacy Returning Student' },
      },
    };
    window.localStorage.setItem('sb-pphxltbkwygqjtjgkhxu-auth-token', JSON.stringify(previousSession));
  });

  await page.goto('/my-eduken?account=login', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Your student workspace.' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Sign in to EDUKEN/i })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem('eduken_auth_session')))).toBe(true);
});

test('hamburger menu switches to My Account and Logout for a signed-in student', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'signed-in-student-token',
      refresh_token: 'signed-in-student-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'signed-in-student', email: 'student@example.test', app_metadata: { provider: 'google' } },
    }));
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.locator('#primary-navigation');
  await expect(drawer.getByRole('link', { name: 'My Account' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Logout' })).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'Login' })).toHaveCount(0);
  await expect(drawer.getByRole('link', { name: 'Register' })).toHaveCount(0);
});

test('student Google OAuth callback returns to My EDUKEN with the sign-in screen closed', async ({ page }) => {
  const user = {
    id: 'oauth-student-user',
    email: 'oauth.student@example.test',
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { full_name: 'OAuth Student' },
  };

  await page.route('**/auth/v1/authorize**', async route => {
    const callback = new URL('/my-eduken?account=login', new URL(page.url()).origin);
    callback.hash = new URLSearchParams({
      access_token: 'oauth-student-access-token',
      refresh_token: 'oauth-student-refresh-token',
      expires_in: '3600',
      token_type: 'bearer',
    }).toString();
    await route.fulfill({ status: 302, headers: { location: callback.toString() } });
  });

  await page.route('**/auth/v1/user', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(user),
  }));

  await page.route('**/functions/v1/eduken-api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    const endpoint = pathname.split('/eduken-api/')[1] || '';
    if (endpoint === 'public-content') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(emptyPublicContent) });
    }
    const data = endpoint === 'api/me'
      ? { user: { userId: user.id, email: user.email } }
      : endpoint.endsWith('student-profile')
        ? { profile: null }
        : { items: [] };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
  });

  await page.goto('/my-eduken?account=login', { waitUntil: 'domcontentloaded' });
  const signInDialog = page.getByRole('dialog', { name: /Sign in to EDUKEN/i });
  await expect(signInDialog).toBeVisible();
  await signInDialog.getByRole('button', { name: 'Continue with Google' }).click();

  await expect(page.getByRole('heading', { name: 'Your student workspace.' })).toBeVisible();
  await expect(page.getByText('Signed in to EDUKEN as')).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Sign in to EDUKEN/i })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /Admin sign in/i })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('eduken_auth_session') || '{}');
    return session.user?.id || '';
  })).toBe(user.id);
  await expect(page).toHaveURL(/\/my-eduken(?:\?account=login)?$/);
});

test('CBT route presents one consolidated mobile menu with Academy destinations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });

  const cbtMenu = page.getByRole('button', { name: 'Open CBT menu' });
  await expect(cbtMenu).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Open Academy menu' })).toHaveCount(0);
  await cbtMenu.click();

  const menu = page.getByRole('navigation', { name: 'CBT mobile menu' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'My Learning & Results' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Ebook Library' })).toBeVisible();
  await expect(menu.getByText('Premium benefits')).toBeVisible();
  await menu.getByText('Premium benefits').click();
  await expect(menu.getByRole('link', { name: 'View Premium plans' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Main website' })).toBeVisible();
});
