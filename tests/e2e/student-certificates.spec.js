import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const award = {
  certificate_id: 'EDUKEN-CBT-2026-20261207-1',
  certificate_name_snapshot: 'Ada Example',
  week_start: '2026-12-07',
  week_end: '2026-12-13',
  award_rank: 1,
  score: 164,
  total: 180,
  percentage: 91.11,
  status: 'approved',
};

function studentSession() {
  return {
    access_token: 'certificate-student-token',
    refresh_token: 'certificate-student-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'certificate-student',
      email: 'certificate-student@example.test',
      app_metadata: { provider: 'google', providers: ['google'] },
      identities: [{ provider: 'google' }],
    },
  };
}

async function prepareCertificateStudent(page, profile = {
  username: 'certificate-winner',
  certificate_name: 'Ada Example',
  certificate_name_confirmed_at: '2026-12-14T12:00:00.000Z',
}, certificates = [award]) {
  await page.addInitScript(session => {
    window.localStorage.setItem('eduken_auth_session', JSON.stringify(session));
  }, studentSession());

  const routes = [
    ['**/functions/v1/eduken-api/api/cbt/student-profile', { profile }],
    ['**/functions/v1/eduken-api/api/cbt/certificates', { certificates }],
    ['**/functions/v1/eduken-api/api/cbt/notifications', { notifications: [] }],
    ['**/functions/v1/eduken-api/api/cbt/weekly-champions', { champions: [] }],
    ['**/functions/v1/eduken-api/api/cbt/arena/champions', { champions: [] }],
    ['**/functions/v1/eduken-api/api/cbt/leaderboard**', { items: [], participantCount: 0 }],
  ];

  for (const [url, body] of routes) {
    await page.route(url, route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    }));
  }
}

test('student can find the certificate area directly from the CBT hero', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const shortcut = page.locator('.cbt-hero-actions').getByRole('link', { name: /My Certificates & Achievements/i });
  await expect(shortcut).toBeVisible();
  await shortcut.click();

  const portal = page.locator('#student-certificates-access');
  await expect(portal.getByRole('heading', { name: 'My Certificates & Achievements' })).toBeVisible();
  await expect(portal.locator('.certificate-help-steps')).toBeVisible();
  await expect(portal).toContainText('Certificate name confirmed');
});

test('signed-in student without a username is shown how to unlock the certificate portal', async ({ page }) => {
  await prepareCertificateStudent(page, null, []);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.locator('.cbt-hero-actions').getByRole('link', { name: /My Certificates & Achievements/i }).click();

  const portal = page.locator('#student-certificates-access');
  await expect(portal).toContainText('First, create your free EDUKEN student username.');
  await expect(portal.getByRole('link', { name: /Go to student sign-in and setup/i })).toHaveAttribute('href', '#cbt-top');
  await expect(portal.locator('#certificate-full-name')).toHaveCount(0);
});

test('a verified profile name recovers an already-open award with a stale empty name snapshot', async ({ page }) => {
  const olderAward = { ...award, certificate_name_snapshot: '' };
  await prepareCertificateStudent(page, {
    username: 'certificate-winner',
    certificate_name: 'Ada Example',
    certificate_name_confirmed_at: '2026-12-14T12:00:00.000Z',
  }, [olderAward]);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await card.getByRole('button', { name: 'Open certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  const artwork = dialog.locator('img.eduken-certificate-artwork');
  await expect(artwork).toBeVisible();
  await expect(artwork).toHaveAttribute('alt', /Ada Example/);
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  const pdfPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PDF' }).click();
  const pdf = await pdfPromise;
  const pdfPath = await pdf.path();
  expect(pdfPath).toBeTruthy();
  const pdfBytes = await readFile(pdfPath);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
});

test('eligible student can preview and download the approved certificate as PDF and PNG', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.setViewportSize({ width: 390, height: 844 });

  const externalQrRequests = [];
  page.on('request', request => {
    if (request.url().includes('api.qrserver.com')) externalQrRequests.push(request.url());
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const achievements = page.getByRole('heading', { name: 'My Certificates & Achievements' });
  await expect(achievements).toBeVisible();

  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await card.getByRole('button', { name: 'Open certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  await expect(dialog.locator('img.eduken-certificate-artwork')).toBeVisible();
  await expect(dialog.locator('img.eduken-certificate-artwork')).toHaveAttribute('alt', /Ada Example/);

  const pdfDownloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PDF' }).click();
  const pdfDownload = await pdfDownloadPromise;
  expect(pdfDownload.suggestedFilename()).toBe('EDUKEN-Certificate-' + award.certificate_id + '.pdf');
  const pdfPath = await pdfDownload.path();
  expect(pdfPath).toBeTruthy();
  const pdfBytes = await readFile(pdfPath);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdfBytes.toString('latin1')).toContain('%%EOF');

  const pngDownloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download Image (PNG)' }).click();
  const pngDownload = await pngDownloadPromise;
  expect(pngDownload.suggestedFilename()).toBe('EDUKEN-Certificate-' + award.certificate_id + '.png');
  const pngPath = await pngDownload.path();
  expect(pngPath).toBeTruthy();
  const pngBytes = await readFile(pngPath);
  expect(pngBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

  expect(externalQrRequests).toEqual([]);
});

test('certificate cards and public verification do not expose competition scores', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.route('**/functions/v1/eduken-api/api/cbt/certificate/verify/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ valid: true, certificate: {
      certificate_id: award.certificate_id,
      week_start: award.week_start,
      week_end: award.week_end,
      award_rank: award.award_rank,
      status: 'approved',
      issued_at: null,
    } }),
  }));

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('164/180');
  await expect(card).not.toContainText('91.11%');

  await page.goto('/verify/certificate/' + encodeURIComponent(award.certificate_id), { waitUntil: 'domcontentloaded' });
  const verification = page.locator('.certificate-verification-card');
  await expect(verification.getByRole('heading', { name: 'Certificate verified' })).toBeVisible();
  await expect(verification).not.toContainText('Result');
  await expect(verification).not.toContainText('164/180');
  await expect(verification).not.toContainText('91.11%');
});

test('certificate preview shows a useful error and retry succeeds when the artwork request fails once', async ({ page }) => {
  await prepareCertificateStudent(page);
  let artworkRequests = 0;
  await page.route('**/eduken-certificate-template.png', async route => {
    artworkRequests += 1;
    if (artworkRequests === 1) {
      await route.fulfill({ status: 503, contentType: 'text/plain', body: 'Temporary artwork failure' });
      return;
    }
    await route.continue();
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'My Certificates & Achievements' })).toBeVisible();
  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await card.getByRole('button', { name: 'Open certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  await expect(dialog.getByRole('alert')).toContainText("We couldn't prepare this certificate preview.");
  await expect(dialog.getByRole('alert')).toContainText('EDUKEN certificate artwork could not be loaded');
  await dialog.getByRole('button', { name: 'Retry preview' }).click();
  await expect(dialog.locator('img.eduken-certificate-artwork')).toBeVisible();
  expect(artworkRequests).toBeGreaterThanOrEqual(2);
});


test('a PNG download error remains visible over the preview and the student can retry the download', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.addInitScript(() => {
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    let failOnce = true;
    HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
      if (failOnce) {
        failOnce = false;
        callback(null);
        return;
      }
      originalToBlob.call(this, callback, type, quality);
    };
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'My Certificates & Achievements' })).toBeVisible();
  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await card.getByRole('button', { name: 'Open certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  await expect(dialog.locator('img.eduken-certificate-artwork')).toBeVisible();
  await dialog.getByRole('button', { name: 'Download Image (PNG)' }).click();
  await expect(dialog.getByRole('alert')).toContainText('The certificate download could not be completed.');
  await expect(dialog.locator('img.eduken-certificate-artwork')).toBeVisible();

  const retryDownloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download Image (PNG)' }).click();
  const download = await retryDownloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});


test('signed-in owner can run a test certificate preview and download both formats without issuing an award', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.route('**/functions/v1/eduken-api/api/admin/cbt/weekly-recognition/candidates', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ candidates: [] }),
  }));
  const certificateWrites = [];
  page.on('request', request => {
    if (request.url().includes('/api/cbt/') && request.method() !== 'GET') {
      certificateWrites.push(request.method() + ' ' + request.url());
    }
  });

  await page.goto('/cbt?certificateTest=1', { waitUntil: 'domcontentloaded' });
  const testPanel = page.locator('.certificate-test-tools');
  await expect(testPanel).toBeVisible();
  const testNameInput = testPanel.locator('#certificate-test-name');
  await expect(testNameInput).toHaveValue('');
  await testNameInput.fill('EDUKEN Owner Test');
  await expect(testPanel).toContainText('certificate-winner');
  await testPanel.getByRole('button', { name: 'Generate test certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  await expect(dialog.locator('img.eduken-certificate-artwork')).toBeVisible();
  await expect(dialog.locator('img.eduken-certificate-artwork')).toHaveAttribute('alt', /EDUKEN Owner Test/);
  await expect(dialog).toContainText('TEST PREVIEW — NOT AN OFFICIAL AWARD');

  const pdfPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PDF' }).click();
  const pdf = await pdfPromise;
  expect(pdf.suggestedFilename()).toBe('EDUKEN-Certificate-EDUKEN-TEST-PREVIEW.pdf');
  const pdfPath = await pdf.path();
  const pdfBytes = await readFile(pdfPath);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdfBytes.toString('latin1')).toContain('%%EOF');

  const pngPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download Image (PNG)' }).click();
  const png = await pngPromise;
  expect(png.suggestedFilename()).toBe('EDUKEN-Certificate-EDUKEN-TEST-PREVIEW.png');
  const pngPath = await png.path();
  const pngBytes = await readFile(pngPath);
  expect(pngBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(certificateWrites).toEqual([]);

  await page.goto('/verify/certificate/EDUKEN-TEST-PREVIEW', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Certificate not verified' })).toBeVisible();
  await expect(page.locator('.certificate-verification-card')).toContainText('not an official EDUKEN award');
});

test('certificate self-test tools stay hidden for students without admin access', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.route('**/functions/v1/eduken-api/api/admin/cbt/weekly-recognition/candidates', route => route.fulfill({
    status: 403,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Admin access required.' }),
  }));
  await page.goto('/cbt?certificateTest=1', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'My Certificates & Achievements' })).toBeVisible();
  await expect(page.locator('.certificate-test-tools')).toHaveCount(0);
});


test('mobile certificate preview keeps Close, PDF and PNG controls fully visible and tappable', async ({ page }) => {
  await prepareCertificateStudent(page);
  await page.setViewportSize({ width: 360, height: 780 });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const card = page.locator('.student-certificate-card').filter({ hasText: award.certificate_id });
  await card.getByRole('button', { name: 'Open certificate' }).click();

  const dialog = page.getByRole('dialog', { name: 'EDUKEN certificate preview' });
  const close = dialog.getByRole('button', { name: 'Close certificate preview' });
  const pdf = dialog.getByRole('button', { name: 'Download PDF' });
  const png = dialog.getByRole('button', { name: 'Download Image (PNG)' });

  await expect(close).toBeVisible();
  await expect(pdf).toBeVisible();
  await expect(png).toBeVisible();

  const dialogBox = await dialog.boundingBox();
  const closeBox = await close.boundingBox();
  const pdfBox = await pdf.boundingBox();
  const pngBox = await png.boundingBox();
  expect(dialogBox && closeBox && pdfBox && pngBox).toBeTruthy();
  for (const box of [closeBox, pdfBox, pngBox]) {
    expect(box.x).toBeGreaterThanOrEqual(dialogBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
    expect(box.y).toBeGreaterThanOrEqual(dialogBox.y);
    expect(box.y + box.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
    expect(box.height).toBeGreaterThanOrEqual(42);
  }
  expect(pdfBox.x).toBeLessThan(pngBox.x);
  await close.click();
  await expect(dialog).toHaveCount(0);
});
