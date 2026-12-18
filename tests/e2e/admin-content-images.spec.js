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
    // Keep the browser on the app's own origin so the test can verify the
    // same-tab sessionStorage marker after the provider navigation returns.
    await route.fulfill({ status: 302, headers: { location: appRoot } });
  });

  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  appRoot = new URL('/', page.url()).toString();
  await page.getByRole('button', { name: /Continue with Google/i }).click({ noWaitAfter: true });
  await expect.poll(() => authorizationUrl).toContain('/auth/v1/authorize');
  expect(new URL(new URL(authorizationUrl).searchParams.get('redirect_to')).pathname).toBe('/admin');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending'))).not.toBeNull();

  // Simulate Supabase falling back to its configured same-origin Site URL (/).
  await page.goto('/#access_token=synthetic-admin-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => new URL(page.url()).pathname).toBe('/admin');
  await expect(page.locator('.admin-shell')).toBeVisible();
  expect(adminSessionChecks).toBe(1);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eduken_admin_oauth_pending'))).toBeNull();
});

test('admin can publish, replace and remove post images through the secure uploader', async ({ page }) => {
  test.skip(process.env.E2E_ENABLE_ADMIN_IMAGE_WRITES !== 'true', 'Run separately against the isolated fake backend with writes enabled.');
  const context = page.context();
  const imageBase = 'https://wpktzogarfqrgkirzdpy.supabase.co/storage/v1/object/public/eduken-content-images/posts/';
  let savedItem = null;
  let uploadCount = 0;
  let failStorageTransfer = false;
  const uploadRequests = [];
  const uploadTransfers = [];
  const createPayloads = [];
  const updatePayloads = [];

  await context.route('**/auth/v1/user', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: 'image-editor-admin',
      email: 'timmyjoe385@gmail.com',
      app_metadata: { provider: 'google' },
    }),
  }));
  await context.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      opportunities: savedItem?.is_published ? [savedItem] : [],
      admissions: [], updates: [], faqs: [], services: [],
    }),
  }));
  await context.route('**/functions/v1/eduken-api/api/admin/session', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ admin: true }),
  }));
  await context.route('**/functions/v1/eduken-api/api/admin/system-settings', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ settings: {} }),
  }));
  await context.route('**/functions/v1/eduken-api/api/admin/content/opportunities**', async route => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: savedItem ? [savedItem] : [] }),
      });
      return;
    }
    const body = route.request().postDataJSON();
    if (method === 'POST') {
      createPayloads.push(body);
      savedItem = {
        id: 'e2e-image-opportunity',
        ...body,
        image_url: body.imageUrl,
        is_published: body.is_published === true,
        featured: true,
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: savedItem.id }),
      });
      return;
    }
    if (method === 'PUT') {
      updatePayloads.push(body);
      savedItem = {
        ...savedItem,
        ...body,
        image_url: body.imageUrl === undefined ? savedItem.image_url : body.imageUrl,
        is_published: body.is_published === undefined ? savedItem.is_published : body.is_published,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
      return;
    }
    await route.fulfill({ status: 405, body: 'Method not allowed' });
  });
  await context.route('**/functions/v1/eduken-api/api/admin/content-images/upload-url', async route => {
    const requestBody = route.request().postDataJSON();
    uploadRequests.push(requestBody);
    uploadCount += 1;
    const extension = requestBody.mimeType === 'image/png' ? 'png' : 'jpg';
    const storagePath = 'image-' + uploadCount + '.' + extension;
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        uploadUrl: 'https://storage-test.example/upload/' + storagePath + '?token=mock-signed-token',
        publicUrl: imageBase + storagePath,
        storagePath: 'posts/' + storagePath,
      }),
    });
  });
  await context.route('https://storage-test.example/upload/**', async route => {
    uploadTransfers.push({
      method: route.request().method(),
      contentType: route.request().headers()['content-type'],
      bytes: (await route.request().postDataBuffer())?.length || 0,
    });
    if (failStorageTransfer) {
      await route.fulfill({ status: 503, body: 'Simulated storage upload failure' });
      return;
    }
    await route.fulfill({ status: 200, body: '' });
  });

  await context.route(imageBase + '**', route => route.fulfill({
    status: 200,
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.addInitScript(() => {
    localStorage.removeItem('eduken_auth_session');
    sessionStorage.removeItem('eduken_admin_oauth_pending');
  });
  await page.goto('/admin#access_token=synthetic-admin-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.admin-shell')).toBeVisible();
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByLabel('Title').fill('Automated EDUKEN image publishing test');
  await page.getByLabel('Category').fill('Scholarship');
  await page.locator('.admin-content-image__dropzone input[type="file"]').setInputFiles({
    name: 'eduken-test.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.locator('.admin-content-image__preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Publish Item' }).click();
  await expect(page.getByRole('dialog', { name: /Your update is ready to share/i })).toBeVisible();
  expect(uploadRequests).toHaveLength(1);
  expect(uploadRequests[0]).toMatchObject({ filename: 'eduken-test.png', mimeType: 'image/png' });
  expect(uploadTransfers).toHaveLength(1);
  expect(uploadTransfers[0]).toMatchObject({ method: 'PUT', contentType: 'image/png' });
  expect(uploadTransfers[0].bytes).toBeGreaterThan(0);
  expect(createPayloads).toHaveLength(1);
  expect(createPayloads[0].imageUrl).toBe(imageBase + 'image-1.png');
  expect(createPayloads[0].is_published).toBe(true);
  expect(savedItem.is_published).toBe(true);

  const publicPage = await context.newPage();
  await publicPage.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  await expect(publicPage.locator('.public-content-image--opportunity').first()).toBeVisible();
  await expect(publicPage.locator('.public-content-image--opportunity').first()).toHaveAttribute('src', imageBase + 'image-1.png');
  await publicPage.close();

  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.locator('.admin-content-image__dropzone input[type="file"]').setInputFiles({
    name: 'eduken-replacement.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  });
  await page.getByRole('button', { name: 'Publish Changes' }).click();
  await expect(page.getByRole('dialog', { name: /Your update is ready to share/i })).toBeVisible();
  expect(uploadRequests).toHaveLength(2);
  expect(uploadTransfers).toHaveLength(2);
  expect(updatePayloads.at(-1).imageUrl).toBe(imageBase + 'image-2.jpg');
  expect(savedItem.image_url).toBe(imageBase + 'image-2.jpg');

  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.getByRole('button', { name: 'Remove image' }).click();
  await expect(page.locator('.admin-content-image__preview')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText(/Changes saved successfully/i)).toBeVisible();
  expect(updatePayloads.at(-1).imageUrl).toBeNull();
  expect(savedItem.image_url).toBeNull();
  expect(savedItem.is_published).toBe(true);

  // A failed Storage transfer must stop before the post is created or published.
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByLabel('Title').fill('EDUKEN image upload failure test');
  await page.locator('.admin-content-image__dropzone input[type="file"]').setInputFiles({
    name: 'eduken-failed-upload.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=', 'base64'),
  });
  failStorageTransfer = true;
  await page.getByRole('button', { name: 'Publish Item' }).click();
  await expect(page.getByText(/Could not save this item: Image upload failed\. Your post has not been saved/i)).toBeVisible();
  expect(uploadRequests).toHaveLength(3);
  expect(uploadTransfers).toHaveLength(3);
  expect(createPayloads).toHaveLength(1);
});
