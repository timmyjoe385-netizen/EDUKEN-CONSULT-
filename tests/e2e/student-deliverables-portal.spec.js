import { test, expect } from '@playwright/test';

test('signed-out student documents panel stays private, visible and responsive across themes', async ({ page }) => {
  await page.addInitScript(() => {
    // Preserve the initial dark preference only on the first page load.
    // On reload, the test's explicit light preference must take effect.
    if (window.sessionStorage.getItem('eduken-deliverables-theme-initialized') !== '1') {
      window.localStorage.setItem('eduken-theme', 'dark');
      window.sessionStorage.setItem('eduken-deliverables-theme-initialized', '1');
    }
  });
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });

  const panel = page.locator('[aria-labelledby="student-deliverables-title"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Results and deliverables' })).toBeVisible();
  await expect(panel).toContainText('Only your own published files are shown.');
  await expect(panel.getByRole('status')).toContainText(
    'Sign in to view documents EDUKEN has published for your service requests.',
  );
  await expect(panel.locator('.student-deliverable-row')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Refresh' })).toBeVisible();
  await expect(panel.getByRole('button', { name: /download/i })).toHaveCount(0);

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    panel: document.querySelector('[aria-labelledby="student-deliverables-title"]')?.getBoundingClientRect().width ?? 0,
  }));
  expect(dimensions.panel).toBeGreaterThan(0);
  expect(dimensions.panel).toBeLessThanOrEqual(dimensions.viewport);

  await page.evaluate(() => window.localStorage.setItem('eduken-theme', 'light'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('[aria-labelledby="student-deliverables-title"]')).toBeVisible();
  await expect(page.locator('[aria-labelledby="student-deliverables-title"] [role="status"]')).toContainText(
    'Sign in to view documents EDUKEN has published for your service requests.',
  );
});

test('signed-out student request history remains visible without exposing request records', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });

  const requests = page.locator('[aria-labelledby="student-requests-title"]');
  await expect(requests).toBeVisible();
  await expect(requests.getByRole('heading', { name: 'Track your service requests' })).toBeVisible();
  await expect(requests).toContainText('Sign in to view service requests linked to your EDUKEN account.');
  await expect(requests.locator('.student-deliverable-row')).toHaveCount(0);
});


test('switching between two signed-in student sessions clears the previous request history and documents', async ({ page }) => {
  const session = (id, token, email) => ({
    access_token: token,
    refresh_token: 'refresh-' + token,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id,
      email,
      app_metadata: { provider: 'google', providers: ['google'] },
      identities: [{ provider: 'google' }],
    },
  });

  await page.addInitScript(({ initialSession }) => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(initialSession));
  }, { initialSession: session('student-a', 'student-a-token', 'student-a@example.test') });

  await page.route('**/functions/v1/eduken-api/api/user/service-requests', async route => {
    const token = route.request().headers()['authorization'] || '';
    const isA = token.includes('student-a-token');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{
          id: isA ? 'request-a' : 'request-b',
          reference_number: isA ? 'EDK-STUDENT-A' : 'EDK-STUDENT-B',
          status: 'In Progress',
          quantity: 1,
          created_at: '2026-12-01T10:00:00.000Z',
          services: { name: isA ? 'Student A private service' : 'Student B private service' },
          payments: [{ status: 'Paid', amount: 4500 }],
        }],
      }),
    });
  });

  await page.route('**/functions/v1/eduken-api/api/service-deliverables', async route => {
    const token = route.request().headers()['authorization'] || '';
    const isA = token.includes('student-a-token');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{
          id: isA ? 'deliverable-a' : 'deliverable-b',
          title: isA ? 'Student A private document' : 'Student B private document',
          original_filename: isA ? 'student-a.pdf' : 'student-b.pdf',
          file_size_bytes: 1024,
          published_at: '2026-12-01T10:00:00.000Z',
          service_requests: { reference_number: isA ? 'EDK-STUDENT-A' : 'EDK-STUDENT-B', services: { name: 'Test service' } },
        }],
      }),
    });
  });

  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
    }),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });

  const requests = page.locator('[aria-labelledby="student-requests-title"]');
  const documents = page.locator('[aria-labelledby="student-deliverables-title"]');
  await expect(requests.getByText('Student A private service')).toBeVisible();
  await expect(requests).toContainText('EDK-STUDENT-A');
  await expect(documents.getByText('Student A private document')).toBeVisible();
  await expect(documents).toContainText('student-a.pdf');

  await page.evaluate(nextSession => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(nextSession));
    window.dispatchEvent(new Event('eduken-auth-changed'));
  }, session('student-b', 'student-b-token', 'student-b@example.test'));

  await expect(requests.getByText('Student B private service')).toBeVisible();
  await expect(requests).toContainText('EDK-STUDENT-B');
  await expect(requests.getByText('Student A private service')).toHaveCount(0);
  await expect(requests).not.toContainText('EDK-STUDENT-A');
  await expect(documents.getByText('Student B private document')).toBeVisible();
  await expect(documents).toContainText('student-b.pdf');
  await expect(documents.getByText('Student A private document')).toHaveCount(0);
  await expect(documents).not.toContainText('student-a.pdf');
});


test('late dashboard responses from a previous student cannot overwrite the new account', async ({ page }) => {
  const session = (id, token, email) => ({
    access_token: token,
    refresh_token: 'refresh-' + token,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id,
      email,
      app_metadata: { provider: 'google', providers: ['google'] },
      identities: [{ provider: 'google' }],
    },
  });

  let releaseStudentASaved;
  const studentASavedResponse = new Promise(resolve => { releaseStudentASaved = resolve; });
  await page.addInitScript(({ initialSession }) => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(initialSession));
  }, { initialSession: session('student-a', 'student-a-token', 'student-a@example.test') });

  await page.route('**/functions/v1/eduken-api/api/user/saved', async route => {
    const token = route.request().headers()['authorization'] || '';
    if (token.includes('student-a-token')) {
      await studentASavedResponse;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [{ id: 'saved-a', opportunityId: 'opportunity-a', title: 'Student A saved item' }] }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
  });

  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
    }),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Open Saved (0)' })).toBeVisible();

  await page.evaluate(nextSession => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(nextSession));
    window.dispatchEvent(new Event('eduken-auth-changed'));
  }, session('student-b', 'student-b-token', 'student-b@example.test'));

  await expect(page.getByRole('button', { name: 'Open Saved (0)' })).toBeVisible();
  releaseStudentASaved();
  await expect(page.getByRole('button', { name: 'Open Saved (0)' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Student A saved item/ })).toHaveCount(0);
});
