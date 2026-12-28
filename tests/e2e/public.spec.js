import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { isAllowedServiceRequestStatus, validateServiceRequestBody } from '../../supabase/functions/eduken-api/service-request-validation.mjs';
import { CBT_SUBJECT_PAGES } from '../../src/lib/cbt-subject-pages';

const supabaseTestUrl = String(process.env.VITE_SUPABASE_URL || 'https://pphxltbkwygqjtjgkhxu.supabase.co').replace(/\/+$/, '');

test('admin date editor parses ISO and human-readable deadlines for the native picker', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  expect(app).toContain('raw.match(/^(\\d{4}-\\d{2}-\\d{2})/)');
  expect(app).toContain('raw.match(/\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+([A-Za-z]+)\\s+(\\d{4})\\b/i)');
  expect(app).not.toContain('raw.match(/^(\\\\d{4}-\\\\d{2}-\\\\d{2})/)');
  expect(app).not.toContain('raw.match(/\\\\b(\\\\d{1,2})(?:st|nd|rd|th)?\\\\s+([A-Za-z]+)\\\\s+(\\\\d{4})\\\\b/i)');
});

const publicContentUrl = `${supabaseTestUrl}/functions/v1/eduken-api/public-content`;
const publicContentApiUrl = 'https://pphxltbkwygqjtjgkhxu.supabase.co/functions/v1/eduken-api/public-content';

test('live homepage loads and renders EDUKEN content', async ({ page }) => {
  const uncaughtErrors = [];
  page.on('pageerror', error => uncaughtErrors.push(error.message));

  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(response, 'homepage should return a document response').not.toBeNull();
  expect(response.status(), 'homepage should return HTTP 200').toBe(200);
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.locator('body')).toContainText(/EDUKEN/i);
  expect(uncaughtErrors, 'page should not throw uncaught JavaScript errors').toEqual([]);
});

test('all CBT subject guides expose subject-specific SEO metadata and structured data', async ({ page }) => {
  expect(CBT_SUBJECT_PAGES).toHaveLength(11);

  for (const { slug, displayName, seoTitle } of CBT_SUBJECT_PAGES) {
    const response = await page.goto(`/cbt/${slug}`, { waitUntil: 'domcontentloaded' });
    expect(response, `${displayName} guide should return a document response`).not.toBeNull();
    expect(response.status(), `${displayName} guide should return HTTP 200`).toBe(200);
    await expect(page).toHaveTitle(seoTitle);
    await expect(page.locator('h1')).toContainText(`JAMB ${displayName} CBT Practice`);

    const canonicalUrl = new URL(`/cbt/${slug}`, page.url()).toString();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonicalUrl);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description).toBeTruthy();
    expect(description).not.toBe('Find educational updates, admissions guidance, scholarships, jobs, internships, JAMB services and CBT practice with EDUKEN CONSULT.');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', seoTitle);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonicalUrl);
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', seoTitle);

    const pageSchema = await page.locator('#eduken-page-schema').textContent();
    expect(JSON.parse(pageSchema || '{}')).toMatchObject({ '@type': 'WebPage', url: canonicalUrl });
    const faqSchema = await page.locator('#eduken-cbt-subject-faq-schema').textContent();
    expect(JSON.parse(faqSchema || '{}')).toMatchObject({ '@type': 'FAQPage' });
    const breadcrumbSchema = await page.locator('#eduken-cbt-subject-breadcrumb-schema').textContent();
    expect(JSON.parse(breadcrumbSchema || '{}')).toMatchObject({ '@type': 'BreadcrumbList' });
  }
});

test('opportunity WhatsApp sharing uses a category heading, bold title, saved location and branded read-more link', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  const shareStart = app.indexOf('const shareOpportunityOnWhatsApp = (item: Item) => {');
  const shareEnd = app.indexOf('const shareUpdateOnWhatsApp = (item: Item) => {', shareStart);
  expect(shareStart).toBeGreaterThanOrEqual(0);
  expect(shareEnd).toBeGreaterThan(shareStart);
  const share = app.slice(shareStart, shareEnd);
  expect(share).toContain("const category = String(item.category || '').trim()");
  expect(share).toContain("'💼 *JOB OPPORTUNITIES*'");
  expect(share).toContain("'🎓 *SCHOLARSHIPS & GRANTS*'");
  expect(share).toContain("'🎓 *ADMISSION OPPORTUNITIES*'");
  expect(share).toContain("'🌍 *REMOTE OPPORTUNITIES*'");
  expect(share).toContain("'📢 *' + title + '*'");
  expect(share).toContain("const location = String(item.location || '')");
  expect(share).toContain("'📍 Location: ' + location");
  expect(share).toContain("'🔗 *READ FULL DETAILS & APPLY 👇*'");
  expect(share).toContain("'🎓 *EDUKEN CONSULT*'");
  expect(app).toContain("      'location',");
});

test('isolated preview uses test service catalogue while preserving live public education content', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  const apiClient = readFileSync(new URL('../../src/lib/api.ts', import.meta.url), 'utf8');

  expect(apiClient).toContain('export const usesIsolatedTestBackend = ALLOW_TEST_WRITES;');
  expect(app).toContain('if (usesIsolatedTestBackend)');
  expect(app).toContain("const testContent = await api.get('/public-content');");
  expect(app).toContain('const previewTestService');
  expect(app).toContain('live.services = [previewTestService];');
  expect(app).toContain('the checkout API still validates');
  expect(app).toContain('const testServices = Array.isArray(testContent.data?.services) ? testContent.data.services : [];');
  expect(app).toContain('service visible if public catalogue loading fails');
});

test('wallet callback keeps its reference available for verification after sign-in', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  const hub = readFileSync(new URL('../../src/PlatformHub.tsx', import.meta.url), 'utf8');

  expect(app).toContain("eduken_pending_wallet_deposit_reference");
  expect(app).toContain("window.sessionStorage.setItem(pendingWalletDepositKey, returnedReference)");
  expect(hub).toContain("eduken_pending_wallet_deposit_reference");
  expect(hub).toContain("api.post('/api/wallet/deposit/verify', { reference: pendingReference })");
  expect(hub).toContain("window.sessionStorage.removeItem(pendingWalletDepositKey)");
});

test('wallet notification retries repair missing outbox rows without resetting delivered rows', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const webhookWallet = handler.slice(
    handler.indexOf('if (existingPayment.payment_type === "wallet_deposit")'),
    handler.indexOf('if (existingPayment.status === "Paid")', handler.indexOf('if (existingPayment.payment_type === "wallet_deposit")')),
  );
  const walletVerify = handler.slice(
    handler.indexOf('if (path === "/api/wallet/deposit/verify" && req.method === "POST")'),
    handler.indexOf('if (path === "/api/wallet/pay-service" && req.method === "POST")'),
  );
  const walletPay = handler.slice(
    handler.indexOf('if (path === "/api/wallet/pay-service" && req.method === "POST")'),
    handler.indexOf('if (path === "/api/payments/initialize-guest" && req.method === "POST")'),
  );
  const walletRefund = handler.slice(
    handler.indexOf('if (path === "/api/admin/wallet/refund" && req.method === "POST")'),
    handler.indexOf('if (path === "/api/admin/system-settings")'),
  );

  expect(webhookWallet).toContain('await sendPaymentNotifications(existingPayment.user_id, reference, Number(existingPayment.amount), "deposit")');
  expect(walletVerify).toContain('await sendPaymentNotifications(user.id, reference, Number(payment.amount), "deposit")');
  expect(walletPay).toContain('await sendPaymentNotifications(user.id, String(result?.payment_reference || paymentReference), Number(result?.amount || 0), "service_payment")');
  expect(walletRefund).toContain('await sendPaymentNotifications(');
  expect(walletPay).not.toContain('result?.reused !== true');
  expect(walletRefund).not.toContain('refund?.reused !== true');
});

test('payment notification delivery retries durable pending rows with stable idempotency keys', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const start = handler.indexOf('async function deliverPendingPaymentNotifications(');
  const end = handler.indexOf('async function sendPaymentNotifications(', start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const delivery = handler.slice(start, end);
  const enqueueStart = end;
  const enqueueEnd = handler.indexOf('async function sendServicePaymentNotifications(', enqueueStart);
  expect(enqueueEnd).toBeGreaterThan(enqueueStart);
  const enqueue = handler.slice(enqueueStart, enqueueEnd);
  expect(delivery).toContain('for (let attempt = 1; attempt <= attemptsThisInvocation; attempt++)');
  expect(delivery).toContain('attempt * 500');
  expect(handler).toContain('async function paymentNotificationIdempotencyKey(');
  expect(handler).toContain('recipient.trim().toLowerCase()');
  expect(handler).toContain('const identity = [reference, kind, role, recipient.trim().toLowerCase()]');
  expect(enqueue).toContain('await paymentNotificationIdempotencyKey(reference, kind, message.role, message.to)');
  expect(delivery).toContain('if (!messageId) throw new Error("Transactional email provider returned no message ID.")');
  expect(delivery).toContain('after bounded retries');
  expect(delivery).toContain('if (!delivered)');
  expect(delivery).toContain('.eq("status", "pending")');
  expect(delivery).toContain('.lt("attempt_count", 9)');
  expect(delivery).toContain('.eq("attempt_count", attemptsAlreadyUsed + attempt - 1)');
  expect(delivery).toContain('.select("id").maybeSingle()');
  expect(delivery).toContain('if (!claimedAttempt)');
  expect(delivery).toContain("capped at nine total");
  expect(delivery).toContain("const attemptsRemaining = Math.max(0, 9 - attemptsAlreadyUsed)");
  expect(delivery).toContain("const attemptsThisInvocation = Math.min(3, attemptsRemaining)");
  expect(delivery).toContain('.lt("attempt_count", 9)');
  expect(enqueue).toContain('onConflict: "idempotency_key", ignoreDuplicates: true');
  expect(handler).toContain('payment_notification_deliveries');
});

test('scheduled payment notification processor is secret-protected and retries only pending rows', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const start = handler.indexOf('if (path === "/api/internal/payment-notifications/process" && req.method === "POST")');
  const end = handler.indexOf('if (path === "/api/payments/webhook" && req.method === "POST")', start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const route = handler.slice(start, end);
  expect(route).toContain('Deno.env.get("PAYMENT_NOTIFICATIONS_CRON_SECRET")');
  expect(route).toContain('cronSecret.length < 32');
  expect(route).toContain('req.headers.get("Authorization") !== "Bearer " + cronSecret');
  expect(route).toContain('.from("payment_notification_deliveries")');
  expect(route).toContain('.eq("status", "pending")');
  expect(route).toContain('.limit(25)');
  expect(route).toContain('batch.size < 3');
  expect(route).toContain('await deliverPendingPaymentNotifications(reference, kind)');
  expect(route).toContain('pending_remaining');
});

test('scheduled payment notification retry workflow is dormant without secrets and validates its endpoint', () => {
  const workflow = readFileSync('.github/workflows/payment-notification-retry.yml', 'utf8');
  expect(workflow).toContain('cron: "*/15 * * * *"');
  expect(workflow).toContain('secrets.EDUKEN_PAYMENT_NOTIFICATIONS_PROCESS_URL');
  expect(workflow).toContain('secrets.EDUKEN_PAYMENT_NOTIFICATIONS_CRON_SECRET');
  expect(workflow).toContain('configured=false');
  expect(workflow).toContain('https');
  expect(workflow).toContain('expected_host = "wpktzogarfqrgkirzdpy.supabase.co"');
  expect(workflow).not.toContain('expected_host = "pphxltbkwygqjtjgkhxu.supabase.co"');
  expect(workflow).toContain('/functions/v1/eduken-api/api/internal/payment-notifications/process');
  expect(workflow).toContain('CRON_SECRET must be at least 32 characters');
  expect(workflow).toContain('Authorization: Bearer $CRON_SECRET');
  expect(workflow).toContain('curl --fail-with-body');
});

test('settled service verification retries repair missing outbox rows without duplicating delivered receipts', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const guest = handler.slice(
    handler.indexOf('if (path === "/api/payments/verify-guest" && req.method === "POST")'),
    handler.indexOf('if (path === "/api/payments/verify" && req.method === "POST")'),
  );
  const authenticated = handler.slice(
    handler.indexOf('if (path === "/api/payments/verify" && req.method === "POST")'),
    handler.indexOf('if (path === "/api/payments" && req.method === "GET")'),
  );

  const guestAlreadyPaid = guest.slice(
    guest.indexOf('if (existingPayment.status === "Paid")'),
    guest.indexOf('const secret = Deno.env.get("PAYSTACK_SECRET_KEY")'),
  );
  const authenticatedAlreadyPaid = authenticated.slice(
    authenticated.indexOf('if (existingPayment.status === "Paid")'),
    authenticated.indexOf('const response = await fetch("https://api.paystack.co/transaction/verify/"'),
  );

  expect(guestAlreadyPaid).toContain('await sendPaymentNotifications(request.user_id || existingPayment.user_id || null, reference, Number(existingPayment.amount), "service_payment", request.email || null)');
  expect(authenticatedAlreadyPaid).toContain('await sendServicePaymentNotifications(existingPayment)');
  expect(guestAlreadyPaid).not.toContain('sendEmailAlertMessage');
  expect(authenticatedAlreadyPaid).not.toContain('sendEmailAlertMessage');
  expect(guestAlreadyPaid).toContain('update({ status: "Paid" })');
  expect(authenticatedAlreadyPaid).toContain('update({ status: "Paid" })');
  expect(guest).toContain('await sendPaymentNotifications(request.user_id || existingPayment.user_id || null, reference, Number(existingPayment.amount), "service_payment", request.email || null)');
  expect(authenticated).toContain('await sendServicePaymentNotifications(existingPayment)');
  expect(guest).not.toContain('if (payment) await sendPaymentNotifications(');
  expect(authenticated).not.toContain('if (payment) await sendServicePaymentNotifications(existingPayment)');
});

test('service payment webhook retries repair missing outbox rows without duplicating delivered receipts', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const webhook = handler.slice(
    handler.indexOf('if (path === "/api/payments/webhook" && req.method === "POST")'),
    handler.indexOf('if (req.method === "GET" && (path === "/public-content"'),
  );
  const alreadyPaid = webhook.slice(
    webhook.indexOf('if (existingPayment.status === "Paid")'),
    webhook.indexOf('const { data: payment, error: updateError }'),
  );
  const firstSettlement = webhook.slice(
    webhook.indexOf('const { data: payment, error: updateError }'),
    webhook.indexOf('return json({ ok: true, paid: true, reused: !payment });'),
  );

  expect(alreadyPaid).toContain('await sendServicePaymentNotifications(existingPayment)');
  expect(alreadyPaid).not.toContain('sendEmailAlertMessage');
  expect(firstSettlement).toContain('await sendServicePaymentNotifications(existingPayment)');
  expect(firstSettlement).not.toContain('if (payment) await sendServicePaymentNotifications(existingPayment)');
});

test('customer workspace exposes the optional EDUKEN wallet without replacing public education content', async ({ page }) => {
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

  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });
  const workspace = page.locator('.platform-hub');
  await expect(workspace.getByRole('heading', { name: 'Your student workspace.' })).toBeVisible();
  await expect(workspace.getByRole('heading', { name: 'EDUKEN Wallet' })).toBeVisible();
  await expect(workspace.getByRole('heading', { name: 'Saved Opportunities' })).toBeVisible();
  await expect(workspace.getByRole('heading', { name: 'Application Tracker' })).toBeVisible();
  await expect(workspace.getByRole('heading', { name: 'Smart Alerts' })).toBeVisible();
  await expect(workspace.getByText(/Your automatic student notification inbox/i)).toBeVisible();
  await expect(workspace.getByRole('button', { name: /Sign in to get a wallet/i })).toBeVisible();
  await page.goto('/admissions', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Find your next admission opportunity.' })).toBeVisible();
});

test('homepage exposes the aggregate calculator from the primary navigation and hero', async ({ page }) => {
  await page.route(publicContentUrl, route =>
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

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const navigationLink = page.locator('#desktop-primary-navigation a[href="/aggregate-calculator"]');
  const heroLink = page.locator('.hero-actions a[href="/aggregate-calculator"]');
  await expect(navigationLink).toContainText('Aggregate Calculator');
  await expect(navigationLink).toBeVisible();
  await expect(heroLink).toContainText('Calculate Aggregate');
  await expect(heroLink).toBeVisible();
});

test('verified admission and update cards display the prominent EDUKEN badge', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [{
          id: 'verified-admission-fixture',
          school: 'Verified Admission Fixture',
          programme: 'Test programme',
          category: 'Admission',
          deadline: 'See details',
          is_published: true,
          verified: true,
        }],
        updates: [{
          id: 'verified-update-fixture',
          title: 'Verified Update Fixture',
          category: 'Education',
          content: 'A safe fixture to verify badge rendering.',
          created_at: '2026-10-15T00:00:00.000Z',
          is_published: true,
          verified: true,
        }],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const admissionBadge = page.locator('#admission-verified-admission-fixture .verified-pill');
  await expect(admissionBadge).toContainText('Verified by EDUKEN');
  await expect(admissionBadge.locator('svg')).toBeVisible();

  const updateCard = page.locator('.newsroom-card').filter({
    has: page.getByRole('heading', { name: 'Verified Update Fixture' }),
  });
  const updateBadge = updateCard.locator('.verified-pill');
  await expect(updateBadge).toContainText('Verified by EDUKEN');
  await expect(updateBadge.locator('svg')).toBeVisible();

  const badgeStyle = await admissionBadge.evaluate(element => {
    const style = window.getComputedStyle(element);
    return { fontWeight: Number(style.fontWeight), borderWidth: style.borderTopWidth };
  });
  expect(badgeStyle.fontWeight, 'verification label should be bold').toBeGreaterThanOrEqual(700);
  expect(badgeStyle.borderWidth, 'verification badge should have a thick visible border').toBe('2px');
});

test('public content API returns the expected data structure', async ({ request }) => {
  // This is a read-only GET against the live public endpoint; no writes or private records are requested.
  const response = await request.get(publicContentApiUrl, {
    headers: { apikey: 'sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p' },
    timeout: 20_000,
  });

  expect(response.status(), 'public content API should return HTTP 200').toBe(200);
  const content = await response.json();
  for (const key of ['opportunities', 'admissions', 'updates', 'faqs', 'services']) {
    expect(content, `API response should include ${key}`).toHaveProperty(key);
    expect(Array.isArray(content[key]), `${key} should be an array`).toBe(true);
  }
});

test('opportunity deep links open the matching article from the URL fragment', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [{
          id: 'playwright-opportunity',
          slug: 'playwright-deep-link-check',
          title: 'Playwright Deep Link Check',
          category: 'Scholarship',
          description: 'A safe test-only opportunity fixture.',
          content: 'This fixture verifies direct article links.',
          deadline: 'See details',
          is_published: true,
        }],
        admissions: [],
        updates: [],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/#opportunity/playwright-deep-link-check', {
    waitUntil: 'domcontentloaded',
  });

  await expect(page.getByRole('heading', {
    level: 1,
    name: 'Playwright Deep Link Check',
  })).toBeVisible();
  await expect(page.locator('.article-page')).toContainText(
    'A safe test-only opportunity fixture.',
  );
  await page.getByRole('button', { name: /Back to Opportunity Hub/i }).click();
  await expect(page).toHaveURL(/#opportunities$/);
});

test('admission deep links scroll directly to the matching published admission post', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [{
          id: 'admission-deep-link-check',
          school: 'Playwright Admission Deep Link Check',
          course: 'Linguistics',
          type: 'Undergraduate admission',
          details: 'A safe test-only admission post.',
          deadline: '31 January 2027',
          is_published: true,
        }],
        updates: [],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/#admission/admission-deep-link-check', {
    waitUntil: 'domcontentloaded',
  });

  const card = page.locator('#admission-admission-deep-link-check');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Playwright Admission Deep Link Check');
  await expect(card).toContainText('Linguistics');
  await expect(card).toContainText('31 January 2027');
  await expect(page).toHaveURL(/#admission\/admission-deep-link-check$/);
});

test('malformed admission deep links do not crash public page rendering', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/#admission/%E0%A4%A', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Navigate admissions with clarity.' })).toBeVisible();
  expect(pageErrors, 'malformed URL fragments must not throw during hash parsing').toEqual([]);
});

test('JAMB catalogue setup warning waits for a successful content load', async ({ page }) => {
  let markRequestStarted;
  const requestStarted = new Promise(resolve => { markRequestStarted = resolve; });
  let releaseResponse;
  const delayedResponse = new Promise(resolve => { releaseResponse = resolve; });

  await page.route('**/functions/v1/eduken-api/public-content', async route => {
    markRequestStarted();
    await delayedResponse;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [],
      }),
    });
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await requestStarted;
  await expect(page.locator('.jamb-catalogue-empty')).toHaveCount(0);

  releaseResponse();
  await expect(page.locator('.jamb-catalogue-empty')).toContainText(
    'The JAMB catalogue has not been set up yet.',
  );
});

test('JAMB services section displays a compact official JAMB logo', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const logo = page.locator('.jamb-section-logo');
  await expect(logo).toHaveAttribute('alt', 'Official Joint Admissions and Matriculation Board (JAMB) logo');
  await expect(logo).toHaveAttribute('src', 'https://centres.jamb.gov.ng/assets/images/icon/jamblogo.png');
  const logoWidth = await logo.evaluate(element => Number.parseFloat(getComputedStyle(element).width));
  expect(logoWidth, 'JAMB logo should be compact rather than a large banner').toBeGreaterThanOrEqual(50);
  expect(logoWidth, 'JAMB logo should not dominate the section heading').toBeLessThanOrEqual(80);
  const logoHeight = await logo.evaluate(element => Number.parseFloat(getComputedStyle(element).height));
  expect(logoHeight, 'compact JAMB logo must remain visible').toBeGreaterThanOrEqual(40);
});

test('failed public-content load does not falsely report an unconfigured JAMB catalogue', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary test failure' }) }),
  );

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.jamb-catalogue-empty')).toHaveCount(0);
  await expect(page.getByText('Unable to load live content. Please refresh.')).toBeVisible();
});

test('service request dialog validates required fields without sending a request', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [{
          id: 'playwright-service-request-check',
          name: 'Playwright Service Request Check',
          category: 'Test fixture',
          description: 'A safe fixture for form validation coverage.',
          price: null,
          is_published: true,
        }],
      }),
    }),
  );

  const submittedRequests = [];
  page.on('request', request => {
    if (
      request.method() === 'POST' &&
      request.url().includes('/api/service-requests')
    ) submittedRequests.push(request.url());
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const serviceCard = page.locator('.general-service-card').filter({
    has: page.getByText('Playwright Service Request Check', { exact: true }),
  });
  await expect(serviceCard).toHaveCount(1);
  await expect(page.locator('.service-row')).toHaveCount(0);
  await expect(page.locator('.general-service-grid')).toBeVisible();
  await serviceCard.getByRole('button', { name: 'Request this service', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Sign in to EDUKEN' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/same Google account across EDUKEN CONSULT and CBT/i);
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Playwright Service Request Check' })).toHaveCount(0);
  expect(submittedRequests, 'an unsigned visitor must not submit a service request').toEqual([]);

  await dialog.getByRole('button', { name: 'Close customer sign-in' }).click();
  await expect(dialog).toHaveCount(0);
  expect(submittedRequests, 'closing the sign-in prompt must not submit a request').toEqual([]);
});

test('preview safety mode blocks email alert subscriptions without sending a request', async ({ page }) => {
  test.skip(process.env.VITE_ENABLE_TEST_WRITES === 'true', 'Run this safety check in the dedicated read-only browser pass.');
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [], admissions: [], updates: [], faqs: [], services: [],
      }),
    }),
  );

  let requestReachedApi = false;
  await page.route('**/functions/v1/eduken-api/api/email-alerts/subscribe', async route => {
    requestReachedApi = true;
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Mock subscription accepted.' }),
    });
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill('playwright@example.com');
  await page.getByLabel('Scholarships & grants').uncheck();
  await page.getByLabel('Jobs & internships').uncheck();
  await page.getByLabel('Remote opportunities').check();
  await page.getByRole('button', { name: /Subscribe to free email alerts/i }).click();

  await expect(page.getByRole('region', { name: 'Get important opportunities' }).getByRole('status')).toBeVisible();
  expect(requestReachedApi, 'preview safety must stop writes before the API request').toBe(false);
});

test('opening an email verification link requires an explicit user confirmation', async ({ page }) => {
  test.skip(process.env.VITE_ENABLE_TEST_WRITES === 'true', 'Run this safety check in the dedicated read-only browser pass.');
  const token = 'a'.repeat(64);
  let requestReachedApi = false;
  await page.route('**/functions/v1/eduken-api/api/email-alerts/verify', async route => {
    requestReachedApi = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Mock verification accepted.' }),
    });
  });

  await page.goto('/?email_alert_verify=' + token + '#admissions', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('dialog')).toContainText('Confirm your email alerts?');
  expect(requestReachedApi, 'opening a link alone must not verify a subscription').toBe(false);
  expect(page.url()).not.toContain('email_alert_verify');
  expect(page.url()).not.toContain(token);
  expect(page.url()).toMatch(/#admissions$/);

  await page.getByRole('button', { name: 'Confirm email alerts' }).click();
  await expect(page.getByRole('region', { name: 'Get important opportunities' }).getByRole('status')).toBeVisible();
  expect(requestReachedApi, 'preview safety must stop writes before the API request').toBe(false);
});

test('opening an email unsubscribe link requires an explicit user confirmation', async ({ page }) => {
  test.skip(process.env.VITE_ENABLE_TEST_WRITES === 'true', 'Run this safety check in the dedicated read-only browser pass.');
  const token = 'b'.repeat(64);
  let requestReachedApi = false;
  await page.route('**/functions/v1/eduken-api/api/email-alerts/unsubscribe', async route => {
    requestReachedApi = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Mock unsubscribe accepted.' }),
    });
  });

  await page.goto('/?email_alert_unsubscribe=' + token + '#admissions', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('dialog')).toContainText('Unsubscribe from email alerts?');
  expect(requestReachedApi, 'opening a link alone must not unsubscribe a subscriber').toBe(false);
  expect(page.url()).not.toContain('email_alert_unsubscribe');
  expect(page.url()).not.toContain(token);
  expect(page.url()).toMatch(/#admissions$/);

  await page.getByRole('button', { name: 'Yes, unsubscribe' }).click();
  await expect(page.getByRole('region', { name: 'Get important opportunities' }).getByRole('status')).toBeVisible();
  expect(requestReachedApi, 'preview safety must stop writes before the API request').toBe(false);
});

test('O’Level readiness counts distinct subjects rather than duplicate entries', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });

  const addSubject = page.getByRole('button', { name: '+ Add O’Level subject' });
  for (let index = 0; index < 5; index += 1) await addSubject.click();

  const rows = page.locator('.aggregate-extra-grade-row');
  for (let index = 0; index < 5; index += 1) {
    await rows.nth(index).getByLabel(new RegExp(`Subject ${index + 1}`)).fill(index < 5 ? 'English Language' : 'Mathematics');
    await rows.nth(index).getByLabel('Grade').selectOption('C6');
  }

  await expect(page.locator('.aggregate-assessment-stat').filter({ hasText: 'Credit grades entered' }).locator('strong')).toHaveText('1');
  await expect(page.getByText('Five credit grades not yet recorded')).toBeVisible();
  await expect(page.getByText('English Language credit recorded')).toBeVisible();
  await expect(page.getByText('Mathematics credit not confirmed')).toBeVisible();
  await expect(page.getByText(/duplicate subject entries were found/i)).toBeVisible();
});

test('O’Level readiness normalizes English and Mathematics aliases before deduplicating', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });

  const addSubject = page.getByRole('button', { name: '+ Add O’Level subject' });
  for (let index = 0; index < 5; index += 1) await addSubject.click();

  const rows = page.locator('.aggregate-extra-grade-row');
  const entries = [
    ['English', 'C6'],
    ['English Language', 'C5'],
    ['Math', 'C6'],
    ['Maths', 'B3'],
    ['Biology', 'A1'],
  ];

  for (const [index, [subject, grade]] of entries.entries()) {
    await rows.nth(index).getByLabel(new RegExp(`Subject ${index + 1}`)).fill(subject);
    await rows.nth(index).getByLabel('Grade').selectOption(grade);
  }

  await expect(page.locator('.aggregate-assessment-stat').filter({ hasText: 'Credit grades entered' }).locator('strong')).toHaveText('3');
  await expect(page.getByText('English Language credit recorded')).toBeVisible();
  await expect(page.getByText('Mathematics credit recorded')).toBeVisible();
  await expect(page.getByText('Five credit grades not yet recorded')).toBeVisible();
  await expect(page.getByText(/2 duplicate subject entries were found/i)).toBeVisible();
});

test('O’Level duplicate subject keeps the best grade without inflating the distinct-subject count', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  const addSubject = page.getByRole('button', { name: '+ Add O’Level subject' });
  for (let index = 0; index < 6; index += 1) await addSubject.click();

  const rows = page.locator('.aggregate-extra-grade-row');
  const entries = [
    ['English', 'D7'],
    ['English Language', 'C6'],
    ['Mathematics', 'C6'],
    ['Biology', 'C6'],
    ['Chemistry', 'C6'],
    ['Physics', 'C6'],
  ];
  for (const [index, [subject, grade]] of entries.entries()) {
    await rows.nth(index).getByLabel(new RegExp(`Subject ${index + 1}`)).fill(subject);
    await rows.nth(index).getByLabel('Grade').selectOption(grade);
  }

  await expect(page.locator('.aggregate-assessment-stat').filter({ hasText: 'Credit grades entered' }).locator('strong')).toHaveText('5');
  await expect(page.getByText('Five or more credit grades entered')).toBeVisible();
  await expect(page.getByText('English Language credit recorded')).toBeVisible();
  await expect(page.getByText(/1 duplicate subject entry was found/i)).toBeVisible();
});

test('homepage remains usable at a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.locator('body')).toContainText(/EDUKEN/i);

  const dimensions = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    pageWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.pageWidth,
    `mobile page should not overflow horizontally: ${JSON.stringify(dimensions)}`,
  ).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
});

test('mobile navigation opens and closes accessibly', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const originalBodyOverflow = await page.locator('body').evaluate(element => element.style.overflow);
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(page.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => page.locator('body').evaluate(element => element.style.overflow)).toBe('hidden');

  const navigation = page.locator('#primary-navigation');
  await expect(navigation).toBeVisible();
  await navigation.getByRole('link', { name: 'Admissions' }).click();
  await expect.poll(() => page.locator('body').evaluate(element => element.style.overflow)).toBe(originalBodyOverflow);
  await expect(page).toHaveURL(/\/admissions$/);
  // Shared navigation remains mounted on every public route; the drawer closes after navigation.
  await expect(page.locator('#primary-navigation')).toHaveCount(1);
  await expect(page.locator('#primary-navigation')).toBeHidden();
});

test('global search results can be cleared accessibly', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const search = page.getByRole('textbox', { name: 'Search all EDUKEN content' });
  await expect(search).toBeVisible();
  await search.fill('playwright-no-match-check');

  await expect(page.getByRole('region', { name: 'Search results' })).toBeVisible();
  const clear = page.getByRole('button', { name: 'Clear search' });
  await expect(clear).toBeVisible();
  await clear.click();

  await expect(search).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Search results' })).toHaveCount(0);
});

test('global search excludes placeholder updates but keeps real updates searchable', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [
          {
            id: 'placeholder-update-search-check',
            title: 'Updates will appear here',
            body: 'Use the EDUKEN admin dashboard to publish clear, useful updates.',
            category: 'Placeholder',
            date: '2026-10-14',
            is_published: true,
          },
          {
            id: 'playwright-real-update-search-check',
            title: 'Playwright Searchable Update',
            body: 'A safe published update fixture for global-search regression coverage.',
            category: 'Test fixture',
            date: '2026-10-14',
            is_published: true,
          },
        ],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const search = page.getByRole('textbox', { name: 'Search all EDUKEN content' });
  const results = page.getByRole('region', { name: 'Search results' });

  await search.fill('will appear here');
  await expect(results).toBeVisible();
  await expect(results).not.toContainText('Updates will appear here');

  await search.fill('Playwright Searchable Update');
  await expect(results).toContainText('Playwright Searchable Update');
});

test('admin APIs reject unauthenticated reads and writes', async ({ request }) => {
  const base = 'https://pphxltbkwygqjtjgkhxu.supabase.co/functions/v1/eduken-api';
  const headers = { apikey: 'sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p' };

  // These requests intentionally omit a user session. The API must reject
  // them before any database read/write can occur.
  const checks = [
    ['GET', '/api/admin/content/opportunities'],
    ['POST', '/api/admin/content/opportunities'],
    ['PUT', '/api/admin/content/opportunities/playwright-unauthenticated-test'],
    ['DELETE', '/api/admin/content/opportunities/playwright-unauthenticated-test'],
    ['GET', '/api/admin/consultations'],
    ['PUT', '/api/admin/consultations/playwright-unauthenticated-test'],
  ];

  for (const [method, path] of checks) {
    const response = await request.fetch(base + path, {
      method,
      headers: { ...headers, 'content-type': 'application/json' },
      data: method === 'POST' || method === 'PUT' ? { title: 'Playwright unauthenticated test' } : undefined,
      timeout: 20_000,
    });
    expect(
      response.status(),
      `${method} ${path} should reject requests without an authenticated admin session`,
    ).toBe(401);
  }
});


test('service request API keeps private endpoints protected without creating records', async ({ request }) => {
  const base = 'https://pphxltbkwygqjtjgkhxu.supabase.co/functions/v1/eduken-api';
  const headers = {
    apikey: 'sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p',
    'content-type': 'application/json',
  };

  // Keep live production checks read-only or unauthorized. Payload validation
  // is covered locally by the pure validator tests below; never send malformed
  // service-request submissions to the production Edge Function.
  const privateRead = await request.get(base + '/api/service-requests', {
    headers: { apikey: headers.apikey },
    timeout: 20_000,
  });
  expect(privateRead.status(), 'customer request history must require sign-in').toBe(401);

  const adminList = await request.get(base + '/api/admin/service-requests', {
    headers: { apikey: headers.apikey },
    timeout: 20_000,
  });
  expect(adminList.status(), 'service request administration must require an authorized admin').toBe(401);

  const adminUpdate = await request.put(base + '/api/admin/service-requests/00000000-0000-0000-0000-000000000000', {
    headers,
    data: { status: 'Completed' },
    timeout: 20_000,
  });
  expect(adminUpdate.status(), 'service request status changes must require an authorized admin').toBe(401);
});

test('wallet reads and spending require customer auth; refunds require admin auth', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeBlock = (start, end) => handler.slice(handler.indexOf(start), handler.indexOf(end));

  const walletRead = routeBlock(
    'if (path === "/api/wallet" && req.method === "GET")',
    'if (path === "/api/wallet/deposit/initialize" && req.method === "POST")',
  );
  expect(walletRead.indexOf('await requireGoogleUser(req)')).toBeGreaterThanOrEqual(0);
  expect(walletRead.indexOf('await requireGoogleUser(req)')).toBeLessThan(walletRead.indexOf('db.from("customer_wallets")'));

  const walletSpend = routeBlock(
    'if (path === "/api/wallet/pay-service" && req.method === "POST")',
    'if (path === "/api/payments/initialize-guest" && req.method === "POST")',
  );
  expect(walletSpend.indexOf('await requireGoogleUser(req)')).toBeGreaterThanOrEqual(0);
  expect(walletSpend.indexOf('await requireGoogleUser(req)')).toBeLessThan(walletSpend.indexOf('db.rpc("pay_service_from_customer_wallet"'));

  const refund = routeBlock(
    'if (path === "/api/admin/wallet/refund" && req.method === "POST")',
    'if (path === "/api/admin/system-settings")',
  );
  expect(refund.indexOf('await requireAdmin(req)')).toBeGreaterThanOrEqual(0);
  expect(refund.indexOf('await requireAdmin(req)')).toBeLessThan(refund.indexOf('req.json()'));
  expect(refund.indexOf('await requireAdmin(req)')).toBeLessThan(refund.indexOf('db.from("payments")'));
});

test('service request validator rejects invalid payloads before database writes', async () => {
  const valid = { customerName: '  Ada Example  ', whatsapp: '  08012345678 ', details: '  Please advise  ', email: ' ada@example.com ' };
  const result = validateServiceRequestBody(valid);
  expect(result.error).toBeUndefined();
  expect(result.data).toEqual({
    customerName: 'Ada Example',
    whatsapp: '08012345678',
    details: 'Please advise',
    email: 'ada@example.com',
    serviceId: null,
    quantity: 1,
  });

  for (const payload of [
    null,
    [],
    {},
    { customerName: 42, whatsapp: '08012345678', details: 'Request' },
    { customerName: 'Ada', whatsapp: false, details: 'Request' },
    { customerName: 'Ada', whatsapp: '08012345678', details: ['Request'] },
    { customerName: '   ', whatsapp: '08012345678', details: 'Request' },
    { customerName: 'Ada', whatsapp: '08012345678', details: '   ' },
    { customerName: 'A'.repeat(121), whatsapp: '08012345678', details: 'Request' },
    { customerName: 'Ada', whatsapp: '0'.repeat(41), details: 'Request' },
    { customerName: 'Ada', whatsapp: '08012345678', details: 'D'.repeat(4001) },
    { customerName: 'Ada', whatsapp: '08012345678', details: 'Request', email: 'x'.repeat(201) + '@example.com' },
    { customerName: 'Ada', whatsapp: '08012345678', details: 'Request', email: 'not-an-email' },
    { customerName: 'Ada', whatsapp: '08012345678', details: 'Request', serviceId: 123 },
  ]) {
    expect(validateServiceRequestBody(payload).error, 'payload must be rejected: ' + JSON.stringify(payload).slice(0, 120)).toBeTruthy();
  }
});

test('service request statuses use an explicit allowlist', async () => {
  for (const status of ['New Requests', 'Contacted', 'In Progress', 'Completed', 'Cancelled']) {
    expect(isAllowedServiceRequestStatus(status)).toBe(true);
  }
  for (const status of ['Paid', 'Admin', 'anything', '', null, 7, {}]) {
    expect(isAllowedServiceRequestStatus(status)).toBe(false);
  }
});

test('email delivery rechecks current subscription consent immediately before sending', async () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const workerStart = source.indexOf('if (path === "/api/internal/email-alerts/process" && req.method === "POST")');
  const consentRecheckAt = source.indexOf('const { data: latestSubscription, error: latestSubscriptionError }', workerStart);
  const sendAt = source.indexOf('const providerMessageId = await sendEmailAlertMessage(', workerStart);
  expect(workerStart).toBeGreaterThanOrEqual(0);
  expect(consentRecheckAt).toBeGreaterThan(workerStart);
  expect(sendAt).toBeGreaterThan(consentRecheckAt);
  const recheck = source.slice(consentRecheckAt, sendAt);
  expect(recheck).toContain('latestSubscription.is_active');
  expect(recheck).toContain('latestSubscription.verified_at');
  expect(recheck).toContain('latestSubscription.topics.includes(topic)');
  expect(recheck).toContain('status: "cancelled"');
});

test('service request route validates before inserting into the database', async () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeStart = source.indexOf('if (path === "/api/service-requests" && req.method === "POST")');
  const validationAt = source.indexOf('validateServiceRequestBody(b)', routeStart);
  const insertAt = source.indexOf('.from("service_requests").insert({', routeStart);
  expect(routeStart).toBeGreaterThanOrEqual(0);
  expect(validationAt).toBeGreaterThan(routeStart);
  expect(insertAt).toBeGreaterThan(validationAt);
  expect(source).toContain('isAllowedServiceRequestStatus(b.status)');
});

test('admin service request status changes are guarded and paid requests follow fulfilment-only transitions', async () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const adminStart = handler.indexOf('const adminRequests = path.match(');
  const adminEnd = handler.indexOf('if (path === "/api/admin/payments" && req.method === "GET")', adminStart);
  expect(adminStart).toBeGreaterThanOrEqual(0);
  expect(adminEnd).toBeGreaterThan(adminStart);

  const adminRoute = handler.slice(adminStart, adminEnd);
  const requireAdminAt = adminRoute.indexOf('await requireAdmin(req)');
  const statusValidationAt = adminRoute.indexOf('isAllowedServiceRequestStatus(b.status)');
  const paymentLookupAt = adminRoute.indexOf('db.from("payments")');
  const paidTransitionGuardAt = adminRoute.indexOf('paymentConfirmed && !["In Progress", "Completed"].includes(b.status)');
  const completedGuardAt = adminRoute.indexOf('existing.status === "Completed"');
  const updateAt = adminRoute.indexOf('.update({ status: b.status })');
  const compareAndSetAt = adminRoute.indexOf('.eq("status", existing.status)', updateAt);
  expect(requireAdminAt).toBeGreaterThanOrEqual(0);
  expect(statusValidationAt).toBeGreaterThan(requireAdminAt);
  expect(paymentLookupAt).toBeGreaterThan(statusValidationAt);
  expect(paidTransitionGuardAt).toBeGreaterThan(paymentLookupAt);
  expect(completedGuardAt).toBeGreaterThan(paidTransitionGuardAt);
  expect(updateAt).toBeGreaterThan(completedGuardAt);
  expect(compareAndSetAt).toBeGreaterThan(updateAt);
  expect(adminRoute).toContain('A payment-confirmed request can only move to In Progress or Completed.');
  expect(adminRoute).toContain('Completed service requests cannot be moved backwards.');
  expect(adminRoute).toContain('status changed while you were updating it');

  const validator = readFileSync('supabase/functions/eduken-api/service-request-validation.mjs', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  expect(validator).toMatch(/"Completed",\s*"Cancelled"/);
  expect(validator).not.toContain('"Paid"');
  expect(app).toContain("disabled={item.status === 'Completed'}");
  expect(app).toContain("item.status !== 'Paid' && !['In Progress', 'Completed'].includes(item.status)");
  expect(app).toContain('<option>In Progress</option><option>Completed</option>');
});

test('authenticated payment initialization uses saved quantity and refuses already-paid requests', async () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeStart = source.indexOf('if (path === "/api/payments/initialize" && req.method === "POST")');
  const routeEnd = source.indexOf('if (path === "/api/payments/verify" && req.method === "POST")', routeStart);
  expect(routeStart).toBeGreaterThanOrEqual(0);
  expect(routeEnd).toBeGreaterThan(routeStart);
  const route = source.slice(routeStart, routeEnd);
  expect(route).toContain('status,quantity,services(name,price,is_published,is_available,is_catalog_item)');
  expect(route).toContain('request.status === "Paid"');
  expect(route).toContain('.eq("service_request_id", request.id).eq("status", "Paid").maybeSingle()');
  expect(route).toContain('Number(service?.price) * quantity');
  expect(route).toContain('quantity > 1 && service?.is_catalog_item !== true');
  expect(route).toContain('.eq("service_request_id", request.id).eq("status", "Pending").maybeSingle()');
  expect(route).not.toContain('.eq("service_request_id", request.id).eq("user_id", user.id).eq("status", "Pending")');
});

test('guest payment initialization validates saved quantity and catalogue eligibility', async () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeStart = source.indexOf('if (path === "/api/payments/initialize-guest" && req.method === "POST")');
  const routeEnd = source.indexOf('if (path === "/api/payments/verify-guest" && req.method === "POST")', routeStart);
  expect(routeStart).toBeGreaterThanOrEqual(0);
  expect(routeEnd).toBeGreaterThan(routeStart);
  const route = source.slice(routeStart, routeEnd);
  expect(route).toContain('services(name,price,is_published,is_available,is_catalog_item)');
  expect(route).toContain('request.status === "Paid"');
  expect(route).toContain('Number.isInteger(quantity)');
  expect(route).toContain('quantity < 1 || quantity > 100');
  expect(route).toContain('quantity > 1 && service?.is_catalog_item !== true');
  expect(route).toContain('Number(service?.price) * quantity');
});

test('database hardening migration removes direct client access to consultation submissions', async () => {
  const migration = readFileSync(
    'supabase/migrations/20261014135746_harden_public_table_grants.sql',
    'utf8',
  );
  expect(migration).toContain('revoke all privileges on all tables in schema public from public, anon, authenticated;');
  expect(migration).toContain('drop policy if exists "Anyone can submit a consultation" on public.consultations;');
  expect(migration).toContain('do not grant direct client inserts');
});

test('public header exposes the EDUKEN student workspace but not admin access', async ({ page }) => {
  const authorizeEndpoint = `${supabaseTestUrl}/auth/v1/authorize`;

  // The student workspace is the public account destination; admin access stays private.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const menuButton = page.getByRole('button', { name: 'Open navigation' });
  if (await menuButton.isVisible()) await menuButton.click();
  const studentWorkspaceLink = page.locator('a[href="/my-eduken"]:visible').first();
  await expect(studentWorkspaceLink).toBeVisible();
  await expect(studentWorkspaceLink).toHaveAttribute('href', '/my-eduken');
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);

  // Intercept the OAuth hand-off so this test never signs into a real account.
  await page.route(authorizeEndpoint + '**', route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: JSON.stringify({ url: 'https://oauth.example.test/authorize?provider=google' }),
    }),
  );

  // Direct access shows only the private admin sign-in screen, not the public website.
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/?$/);
  await expect(page.getByRole('dialog', { name: /Admin sign in/i })).toBeVisible();
  await expect(page.locator('.site')).toHaveCount(0);
  await expect(page.locator('.admin-shell')).toHaveCount(0);

  const siteOrigin = new URL(page.url()).origin;
  const authRequest = page.waitForRequest(
    request => request.url().startsWith(authorizeEndpoint),
  );
  await page.getByRole('button', { name: /Continue with Google/i }).click();
  const authUrl = new URL((await authRequest).url());
  expect(authUrl.searchParams.get('provider')).toBe('google');
  expect(authUrl.searchParams.get('redirect_to')).toBe(siteOrigin + '/admin');
});



test('customer Google sign-in on the public homepage never opens the admin dashboard', async ({ page }) => {
  const startupErrors = [];
  page.on('pageerror', error => startupErrors.push(error.stack || error.message));
  page.on('console', message => {
    if (message.type() === 'error') startupErrors.push(message.text());
  });
  await page.route('**/auth/v1/user', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: 'test-admin-user', email: 'timmyjoe385@gmail.com', app_metadata: { provider: 'google' } }),
  }));
  await page.route('**/functions/v1/eduken-api/public-content', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
  }));
  await page.route('**/functions/v1/eduken-api/api/admin/session', route => {
    throw new Error('Public customer OAuth must not request the admin session endpoint.');
  });
  await page.route('**/functions/v1/eduken-api/api/me', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: { email: 'timmyjoe385@gmail.com' } }),
  }));
  await page.addInitScript(() => {
    localStorage.removeItem('eduken_auth_session');
  });
  await page.goto('/#access_token=synthetic-customer-token&refresh_token=synthetic-refresh-token&expires_in=3600&token_type=bearer', { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('.site')).toBeVisible({ timeout: 15_000 });
  } catch (error) {
    const startupFallback = await page.locator('[role="alert"]').innerText().catch(() => 'No startup fallback was rendered.');
    throw new Error(`Public OAuth callback failed to render the homepage.\nStartup fallback: ${startupFallback}\nBrowser errors: ${startupErrors.join('\n') || 'none'}\nOriginal failure: ${error instanceof Error ? error.message : String(error)}`);
  }
  await expect(page.locator('.admin-shell')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /Admin sign in/i })).toHaveCount(0);
});

test('public header links to the student workspace without exposing generic sign-in', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [], admissions: [], updates: [], faqs: [], services: [],
      }),
    }),
  );

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const menuButton = page.getByRole('button', { name: 'Open navigation' });
  if (await menuButton.isVisible()) await menuButton.click();
  await expect(page.locator('a[href="/my-eduken"]:visible').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: /Sign in to get a wallet/i })).toBeVisible();
});

test('customer sign-in offers Google only and does not expose password sign-in', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
    }),
  );

  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Sign in to get a wallet/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign in to EDUKEN' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(dialog.getByLabel('Email address')).toHaveCount(0);
  await expect(dialog.getByLabel('Password')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: /sign in securely/i })).toHaveCount(0);
});

test('public AI assistant rejects oversized questions before provider work', async () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  expect(handler).toContain('typeof b?.question !== "string"');
  expect(handler).toContain('if (question.length > 2000)');
  expect(handler).toContain('Question must be 2000 characters or fewer.');
  expect(handler).toContain('A valid JSON request body is required.');
  expect(
    handler.indexOf('if (question.length > 2000)'),
    'length guard must run before the AI provider call',
  ).toBeLessThan(handler.indexOf('return json({ answer: await aiAnswer(question) });'));
});


test('published admission placeholders stay hidden while real admissions remain visible', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [
          {
            id: 'placeholder-universities',
            title: 'Nigerian Universities',
            school: 'Nigerian Universities',
            programme: 'Admission information',
            category: 'University',
            description: '',
            application_url: null,
            deadline: null,
            is_published: true,
          },
          {
            id: 'placeholder-polytechnics',
            title: 'Polytechnics',
            school: 'Polytechnics',
            programme: 'Application information',
            category: 'Polytechnic',
            description: '',
            application_url: null,
            deadline: null,
            is_published: true,
          },
          {
            id: 'placeholder-colleges',
            title: 'Colleges of Education',
            school: 'Colleges of Education',
            programme: 'Programme information',
            category: 'College of Education',
            description: '',
            application_url: null,
            deadline: null,
            is_published: true,
          },
          {
            id: 'specific-admission-without-link-yet',
            title: 'Nigerian Universities',
            school: 'Nigerian Universities',
            programme: 'Computer Science',
            category: 'University',
            description: 'Specific Computer Science admission details are available, but the official application link has not been published yet.',
            application_url: null,
            deadline: null,
            is_published: true,
          },
          {
            id: 'playwright-real-admission',
            title: 'Playwright Test University',
            school: 'Playwright Test University',
            programme: 'Computer Science',
            category: 'University',
            description: 'A clearly identified test-only admission record.',
            application_url: 'https://example.com/apply',
            deadline: '2026-12-31',
            is_published: true,
          },
        ],
        updates: [],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/#admissions', { waitUntil: 'domcontentloaded' });
  const admissions = page.locator('#admissions');
  await expect(admissions.getByRole('heading', { name: 'Playwright Test University' })).toBeVisible();
  const specificAdmission = admissions.getByRole('heading', { name: 'Nigerian Universities', exact: true });
  await expect(specificAdmission).toBeVisible();
  await expect(specificAdmission).toHaveCount(1);

  await expect(admissions).not.toContainText('Polytechnics');
  await expect(admissions).not.toContainText('Colleges of Education');
  await expect(admissions).not.toContainText('No matching published admission records yet');
});

test('public opportunity content omits internal notification preferences', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const publicContent = handler.slice(
    handler.indexOf('async function publicContent()'),
    handler.indexOf('async function scoped('),
  );
  expect(handler).toContain('const publicOpportunity =');
  expect(handler).toContain('["notifyOnPublish", "notify_on_publish", "notifyBrowserPush", "notify_browser_push"].includes(key)');
  expect(publicContent).toContain('map(publicOpportunity)');
  expect(publicContent).not.toContain('map(toOpportunity)');
});

test('database hardening migration removes broad client grants and unsafe direct-submit policies', () => {
  const migration = readFileSync(
    'supabase/migrations/20261014135746_harden_public_table_grants.sql',
    'utf8',
  );
  expect(migration).toContain('revoke all privileges on all tables in schema public from public, anon, authenticated;');
  expect(migration).toContain('revoke select (notify_on_publish) on table public.opportunities from public, anon, authenticated;');
  expect(migration).toContain('grant select (');
  expect(migration).not.toMatch(/^\\s*grant select on table\\b/im);
  expect(migration).toContain('alter default privileges for role postgres in schema public');
  expect(migration).toContain('drop policy if exists "Anyone can submit a consultation" on public.consultations;');
  expect(migration).toContain('drop policy if exists "Users can create service requests" on public.service_requests;');
  expect(migration).toContain('supabase_admin');
  expect(migration).toContain('cannot alter that role\'s defaults');
});

test('public catalogue queries select only reviewed public fields', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const publicContent = handler.slice(
    handler.indexOf('async function publicContent()'),
    handler.indexOf('async function scoped('),
  );
  expect(publicContent).toContain(
    'db.from("opportunities").select("id, title, slug, category, description, organization, location, deadline, application_url, official_source, is_published, created_at, updated_at, verified, featured, urgent, content, eligibility, benefits, how_to_apply")',
  );
  expect(publicContent).toContain(
    'db.from("admissions").select("id, title, slug, school, programme, category, description, deadline, application_url, official_source, is_published, created_at, updated_at, verified, featured, urgent")',
  );
  expect(publicContent).toContain(
    'db.from("updates").select("id, title, slug, category, content, source, source_url, is_published, created_at, updated_at, verified, featured, urgent")',
  );
  expect(publicContent).toContain(
    'db.from("faqs").select("id, question, answer, category, created_at, updated_at")',
  );
  expect(publicContent).toContain(
    'db.from("services").select("id, name, category, description, requirements, price, is_available, is_catalog_item, is_published, created_at, updated_at")',
  );
  expect(publicContent).not.toContain('db.from("opportunities").select("*")');
  expect(publicContent).not.toContain('db.from("admissions").select("*")');
  expect(publicContent).not.toContain('db.from("updates").select("*")');
  expect(publicContent).not.toContain('db.from("faqs").select("*")');
  expect(publicContent).not.toContain('db.from("services").select("*")');
});


test('aggregate calculator scores only the five FUHSI core subjects and clears extra grades', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' })).toBeVisible();

  await page.getByLabel('Institution / formula').selectOption('fuhsi');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('300');

  const coreGrades = ['A1', 'B2', 'B3', 'C4', 'C5'];
  for (const [index, grade] of coreGrades.entries()) {
    await page.locator('.aggregate-field').filter({ has: page.locator('span', { hasText: ['English Language', 'Mathematics', 'Physics', 'Chemistry', 'Biology'][index] }) })
      .locator('select').selectOption(grade);
  }

  await page.getByRole('button', { name: /Add another grade/i }).click();
  await page.locator('.aggregate-extra-grade-row input').fill('Economics');
  await page.locator('.aggregate-extra-grade-row select').selectOption('A1');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();

  const result = page.locator('.aggregate-result');
  await expect(result).toContainText('75.00');
  await expect(page.locator('.aggregate-extra-grades')).toContainText('Additional grades are kept temporarily');
  await expect(page.locator('.aggregate-extra-grade-row')).toHaveCount(1);

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.locator('.aggregate-extra-grade-row')).toHaveCount(0);
  await expect(page.locator('.aggregate-result')).toHaveCount(0);
  await expect(page.getByLabel('JAMB UTME score (out of 400)')).toHaveValue('');
});

test('aggregate calculator directory search and mobile layout work', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'Search university directory' }).fill('University of Benin');
  await expect(page.locator('.aggregate-directory-list')).toContainText('University of Benin (UNIBEN)');
  await expect(page.locator('.aggregate-directory-list')).not.toContainText('University of Lagos (UNILAG)');

  const dimensions = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    pageWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.pageWidth,
    `aggregate calculator should not overflow horizontally on mobile: ${JSON.stringify(dimensions)}`,
  ).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
});


test('aggregate calculator applies the added provisional school-specific formulas', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('unilag');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Post-UTME score (out of 100)').fill('80');
  await page.getByLabel('O’Level contribution (out of 20)').fill('15');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('79.00');
  await expect(page.locator('.aggregate-result')).toContainText('not confirmed as the university’s official 2026/2027 formula');

  await expect(page.getByLabel('Institution / formula').locator('option[value="ui-estimate"]')).toContainText('unverified estimate');
  await page.getByRole('textbox', { name: 'Search university directory' }).fill('University of Ibadan');
  await expect(page.locator('.aggregate-directory-list')).toContainText('aggregate formula and score conversion are not published on the page reviewed');

  await expect(page.getByLabel('Institution / formula').locator('option[value="oau-estimate"]')).toContainText('unverified estimate');
  await expect(page.getByLabel('Institution / formula')).toHaveValue('unilag');
  await expect(page.locator('.aggregate-result')).toContainText('79.00');

  await page.getByLabel('Institution / formula').selectOption('uniben');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Post-UTME score (out of 100)').fill('80');
  await page.getByRole('button', { name: /Add O’Level subject/i }).click();
  await page.locator('.aggregate-extra-grade-row input').fill('Economics');
  await page.locator('.aggregate-extra-grade-row select').selectOption('A1');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('80.00');

  await page.getByLabel('Institution / formula').selectOption('custom');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Post-UTME score (out of 100)').fill('80');
  await page.locator('#aggregate-jw').fill('50');
  await page.locator('#aggregate-pw').fill('30');
  await page.locator('#aggregate-ow').fill('20');
  await page.getByLabel('O’Level score / contribution (out of 100)').fill('80');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('80.00');
});

test('aggregate calculator rejects out-of-range scores and invalid custom weights', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  const calculate = page.getByRole('button', { name: /Calculate aggregate/i });

  await page.getByLabel('JAMB UTME score (out of 400)').fill('401');
  await expect(page.getByRole('alert')).toContainText('whole-number UTME score from 0 to 400');
  await expect(calculate).toBeDisabled();
  await page.getByLabel('JAMB UTME score (out of 400)').fill('250.5');
  await expect(calculate).toBeDisabled();

  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Institution / formula').selectOption('uniben');
  await page.getByLabel('Post-UTME score (out of 100)').fill('101');
  await expect(page.getByRole('alert')).toContainText('Post-UTME score from 0 to 100');
  await expect(calculate).toBeDisabled();

  await page.getByLabel('Institution / formula').selectOption('custom');
  await page.getByLabel('Post-UTME score (out of 100)').fill('80');
  await page.locator('#aggregate-jw').fill('0');
  await page.locator('#aggregate-pw').fill('0');
  await page.locator('#aggregate-ow').fill('0');
  await expect(page.getByRole('alert')).toContainText('combined total greater than zero');
  await expect(calculate).toBeDisabled();

  await page.locator('#aggregate-jw').fill('50');
  await page.locator('#aggregate-pw').fill('30');
  await page.locator('#aggregate-ow').fill('20');
  await page.getByLabel('O’Level score / contribution (out of 100)').fill('101');
  await expect(page.getByRole('alert')).toContainText('O’Level score from 0 to 100');
  await expect(calculate).toBeDisabled();

  await page.getByLabel('O’Level score / contribution (out of 100)').fill('80');
  await expect(calculate).toBeEnabled();
  await calculate.click();
  await expect(page.locator('.aggregate-result')).toContainText('80.00');
});


test('admission planner estimates the required Post-UTME score from the selected formula', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('unilorin');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Post-UTME score (out of 100)').fill('60');
  await page.getByLabel('O’Level contribution (out of 20)').fill('15');
  await page.getByLabel('Intended course').fill('Linguistics');
  await page.getByLabel('State of origin (optional)').fill('Niger State');
  await page.getByLabel('Target aggregate (out of 100)').fill('75');
  await expect(page.locator('.aggregate-planner-result')).toContainText('Estimated Post-UTME score needed: 66.7 / 100');
  await expect(page.locator('.aggregate-planner-result')).toContainText('Linguistics');
  await expect(page.locator('.aggregate-planner-result')).toContainText('Niger State');

  await page.getByLabel('Target aggregate (out of 100)').fill('95');
  await expect(page.locator('.aggregate-planner-result')).toContainText('This target is not reachable');
  await page.getByLabel('Institution / formula').selectOption('fuhsi');
  await expect(page.locator('.aggregate-planner-result')).toContainText('not a Post-UTME component');
});


test('O’Level readiness checklist counts named credit grades and resets sitting choice', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Review your O’Level credits' })).toBeVisible();
  await page.getByLabel('Number of O’Level sittings').selectOption('2');
  await page.getByRole('button', { name: /Add O’Level subject/i }).click();
  const rows = page.locator('.aggregate-extra-grade-row');
  const entries = [
    ['English Language', 'C6'],
    ['Mathematics', 'B3'],
    ['Biology', 'A1'],
    ['Chemistry', 'C5'],
    ['Physics', 'D7'],
  ];
  for (const [index, [subject, grade]] of entries.entries()) {
    if (index > 0) await page.getByRole('button', { name: /Add O’Level subject/i }).click();
    await rows.nth(index).locator('input').fill(subject);
    await rows.nth(index).locator('select').selectOption(grade);
  }
  await expect(page.locator('.aggregate-assessment-stat strong')).toHaveText('4');
  await expect(page.locator('.aggregate-assessment-check')).toHaveCount(3);
  await expect(page.locator('.aggregate-assessment-check').nth(0)).toContainText('Five credit grades not yet recorded');
  await expect(page.locator('.aggregate-assessment-check').nth(1)).toContainText('English Language credit recorded');
  await expect(page.locator('.aggregate-assessment-check').nth(2)).toContainText('Mathematics credit recorded');
  await expect(page.locator('.aggregate-assessment-disclaimer')).toContainText('two sittings');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByLabel('Number of O’Level sittings')).toHaveValue('1');
  await expect(page.locator('.aggregate-extra-grade-row')).toHaveCount(0);
});

test('aggregate calculator compares the result with a user-entered departmental cut-off', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('fuhsi');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('300');

  const coreGrades = ['A1', 'B2', 'B3', 'C4', 'C5'];
  for (const [index, grade] of coreGrades.entries()) {
    await page.locator('.aggregate-field').filter({ has: page.locator('span', { hasText: ['English Language', 'Mathematics', 'Physics', 'Chemistry', 'Biology'][index] }) })
      .locator('select').selectOption(grade);
  }

  const cutoff = page.getByLabel('Departmental cut-off mark (optional, out of 100)');
  await expect(cutoff).toBeVisible();
  await cutoff.fill('70');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('At or above the cut-off entered');
  await expect(page.locator('.aggregate-result')).toContainText('5.00 point(s) above');
  await expect(page.locator('.aggregate-result')).toContainText('not a guarantee of admission');

  await cutoff.fill('101');
  await expect(page.getByRole('alert')).toContainText('departmental cut-off from 0 to 100');
  await expect(page.getByRole('button', { name: /Calculate aggregate/i })).toBeDisabled();

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(cutoff).toHaveValue('');
  await expect(page.locator('.aggregate-result')).toHaveCount(0);
});


test('FUHSI official course and catchment cut-offs populate the comparison safely', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('fuhsi');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('300');

  const coreGrades = ['A1', 'B2', 'B3', 'C4', 'C5'];
  for (const [index, grade] of coreGrades.entries()) {
    await page.locator('.aggregate-field').filter({ has: page.locator('span', { hasText: ['English Language', 'Mathematics', 'Physics', 'Chemistry', 'Biology'][index] }) })
      .locator('select').selectOption(grade);
  }

  await page.getByLabel('FUHSI course (2026/2027 official cut-off)').selectOption('Medicine and Surgery (MBBS)');
  const cutoff = page.getByLabel('Departmental cut-off mark (optional, out of 100)');
  await expect(cutoff).toHaveValue('81.3');

  await page.getByLabel('Admission category').selectOption('Lagos');
  await expect(cutoff).toHaveValue('72.2');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('2.80 point(s) above');

  await page.getByLabel('Admission category').selectOption('Merit');
  await expect(cutoff).toHaveValue('81.3');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('Below the cut-off entered');
  await expect(page.locator('.aggregate-result')).toContainText('6.30 point(s) below');

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByLabel('FUHSI course (2026/2027 official cut-off)')).toHaveValue('');
  await expect(cutoff).toHaveValue('');
});


test('aggregate calculator restores the complete original institution list', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  const institution = page.getByLabel('Institution / formula');
  const expected = [
    'University of Lagos (UNILAG)',
    'University of Ibadan (UI)',
    'Obafemi Awolowo University (OAU)',
    'University of Nigeria, Nsukka (UNN)',
    'Ahmadu Bello University (ABU)',
    'University of Ilorin (UNILORIN)',
    'University of Port Harcourt (UNIPORT)',
    'Federal University of Technology, Akure (FUTA)',
    'FUNAAB',
    'FUTMinna',
    'FUTO',
    'UNIZIK',
    'UNICAL',
    'UNIJOS',
    'BUK',
    'UNIMAID',
    'UDUSOK',
    'Lagos State University (LASU)',
    'DELSU',
    'EKSU',
    'RSU',
    'IMSU',
    'AAU',
    'OOU',
    'ESUT',
    'TASUED',
    'KWASU',
    'FUOYE',
    'ABSU',
    'BSU',
    'Yaba College of Technology (YABATECH)',
    'Federal Polytechnic, Ado-Ekiti',
    'Federal Polytechnic, Bauchi',
    'Federal Polytechnic, Bida',
    'Federal Polytechnic, Ilaro',
    'Federal Polytechnic, Nekede',
    'Federal Polytechnic, Offa',
    'Federal Polytechnic, Oko',
    'Kaduna Polytechnic',
    'Auchi Polytechnic',
    'Lagos State Polytechnic / LASPOTECH',
    'Moshood Abiola Polytechnic (MAPOLY)',
    'The Polytechnic, Ibadan',
    'Kwara State Polytechnic',
    'Delta State Polytechnic'
  ];
  for (const label of expected) {
    await expect(institution.locator('option').filter({ hasText: label }).first()).toBeAttached();
    await expect(institution.locator('option').filter({ hasText: label }).first()).not.toBeDisabled();
  }
  await institution.selectOption('fedpolyado');
  await expect(page.getByText(/uses editable general weights only/i)).toBeVisible();
  await expect(page.getByLabel('JAMB UTME score (out of 400)')).toBeVisible();
  await expect(page.getByLabel('Post-UTME score (out of 100)')).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'UTME weight (%)', exact: true })).toBeVisible();
});


test('aggregate calculator applies the official UNILORIN 50:30:20 arithmetic', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('Post-UTME score (out of 100)').fill('80');
  await page.getByLabel(/O’Level contribution \(out of 20\)/).fill('15');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('79.00');
});

test('aggregate calculator preloads KWASU official 70:30 weights without inventing grade conversion', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('kwasu');
  await expect(page.getByRole('spinbutton', { name: 'UTME weight (%)', exact: true })).toHaveValue('70');
  await expect(page.getByLabel('Post-UTME weight (%)')).toHaveValue('0');
  await expect(page.getByLabel('O’Level weight (%)')).toHaveValue('30');
  await expect(page.getByText(/KWASU’s official 2026\/2027 notice confirms 70% UTME\/DE/i)).toBeVisible();
});


test('JAMB-only divide-by-eight model reports a 50-point maximum consistently', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('jambonly');
  await expect(page.getByLabel('Target aggregate (out of 50)')).toHaveAttribute('max', '50');
  await expect(page.getByLabel('Departmental cut-off mark (optional, out of 50)')).toHaveAttribute('max', '50');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('40.00');
  await expect(page.locator('.aggregate-result')).toContainText('/ 50');
});


test('aggregate calculator clear preserves KWASU official weights', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('kwasu');
  await expect(page.getByRole('spinbutton', { name: 'UTME weight (%)', exact: true })).toHaveValue('70');
  await expect(page.getByLabel('O’Level weight (%)')).toHaveValue('30');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('O’Level score / contribution (out of 100)').fill('80');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'UTME weight (%)', exact: true })).toHaveValue('70');
  await expect(page.getByLabel('Post-UTME weight (%)')).toHaveValue('0');
  await expect(page.getByLabel('O’Level weight (%)')).toHaveValue('30');
  await expect(page.getByLabel('O’Level score / contribution (out of 100)')).toHaveValue('');
  await page.getByLabel('JAMB UTME score (out of 400)').fill('320');
  await page.getByLabel('O’Level score / contribution (out of 100)').fill('80');
  await page.getByRole('button', { name: /Calculate aggregate/i }).click();
  await expect(page.locator('.aggregate-result')).toContainText('80.00');
});

test('JAMB-only calculator clear restores its 40-of-50 target and validates 50-point cut-offs', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Institution / formula').selectOption('jambonly');

  const target = page.getByLabel('Target aggregate (out of 50)');
  const cutoff = page.getByLabel('Departmental cut-off mark (optional, out of 50)');
  await expect(target).toHaveValue('40');
  await expect(cutoff).toBeVisible();

  await target.fill('51');
  await expect(page.getByRole('alert')).toContainText('Enter a target from 0 to 50');
  await cutoff.fill('51');
  await expect(page.getByText('Enter a departmental cut-off from 0 to 50.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(target).toHaveValue('40');
  await expect(cutoff).toHaveValue('');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('admin system settings are separate, persisted, and protected by backend authorization', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  const migration = readFileSync('supabase/migrations/20261015130931_admin_system_settings.sql', 'utf8');
  const start = handler.indexOf('if (path === "/api/admin/system-settings")');
  const end = handler.indexOf('const adminContent = path.match', start);
  const route = handler.slice(start, end);
  expect(start).toBeGreaterThan(-1);
  expect(route).toContain('await requireAdmin(req)');
  expect(route).toContain('.upsert({ id: "global", settings: incoming, updated_by: user.id');
  expect(route).toContain('typeof incoming[key] !== "boolean"');
  expect(route).not.toContain('update({ status: "cancelled" }).eq("status", "pending")');
  expect(handler).toContain('if (!systemSettings.deadlineEmailAlertsEnabled)');
  expect(handler).toContain('paused: true, processed: 0');
  expect(handler).toContain('status: "pending",\n              scheduled_for: new Date().toISOString()');
  expect(migration).toContain('alter table public.admin_system_settings enable row level security;');
  expect(migration).toContain('revoke all on table public.admin_system_settings from anon, authenticated;');
  expect(app).toContain("'system-settings'");
  expect(app).toContain("updateSystemSetting('subscriberNotificationsEnabled'");
  expect(app).toContain("updateSystemSetting('deadlineEmailAlertsEnabled'");
  expect(app).toContain("updateSystemSetting('defaultNotifyOnPublish'");
  expect(handler).toContain('error.code === "PGRST205"');
  expect(handler).toContain('deadlineEmailAlertsEnabled: false');
});


test('admissions and updates expose persisted opportunity-style admin controls', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const migration = readFileSync(
    'supabase/migrations/20261015134000_add_admission_update_admin_controls.sql',
    'utf8',
  );
  for (const table of ['admissions', 'updates']) {
    const start = app.indexOf(`    ${table}: [`);
    const end = app.indexOf('\n    ],', start);
    expect(start, `${table} form fields should exist`).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const fields = app.slice(start, end);
    for (const field of ['verified', 'slug', 'featured', 'urgent', 'notifyOnPublish']) {
      expect(fields, `${table} form should include ${field}`).toContain(`'${field}'`);
    }
  }
  expect(handler).toContain('db.from("admissions").select("id, title, slug, school, programme, category, description, deadline, application_url, official_source, is_published, created_at, updated_at, verified, featured, urgent")');
  expect(handler).toContain('db.from("updates").select("id, title, slug, category, content, source, source_url, is_published, created_at, updated_at, verified, featured, urgent")');
  // Public cards need persisted verification/feature flags, but notification preferences stay private.
  expect(handler).not.toContain('notify_on_publish, verified');
  expect(handler).toContain('if (x.notifyOnPublish !== undefined && x.notify_on_publish === undefined)');
  expect(handler).toContain('async function notifyEditorialSubscribers');
  expect(handler).not.toContain('// These controls are not columns in the updates table.');
  expect(migration).toContain('ALTER TABLE public.admissions');
  expect(migration).toContain('ALTER TABLE public.updates');
  for (const column of ['verified', 'slug', 'featured', 'urgent', 'notify_on_publish']) {
    expect(migration).toContain(column);
  }
});


test('JAMB services section keeps the heading clean without external reference or admin notes', async ({ page }) => {
  await page.goto('/#jamb-services', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'JAMB Services' })).toBeVisible();
  await expect(page.locator('.jamb-buycard-note')).toHaveCount(0);
  await expect(page.getByText('Prices and availability are managed by EDUKEN in the admin dashboard.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'BuyCard' })).toHaveCount(0);
  await expect(page.locator('.jamb-catalogue-section')).not.toContainText(/BuyCard/i);
});

test('JAMB service request dialog opens without a blank-screen runtime error', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [], admissions: [], updates: [], faqs: [],
        services: [{
          id: '4d5e6f70-1234-4123-8123-123456789abc',
          name: 'JAMB e-PIN (UTME Without Mock)',
          category: 'JAMB Services',
          description: 'Test-only service fixture.',
          price: 7128,
          is_available: true,
          is_catalog_item: true,
          is_published: true,
        }],
      }),
    }),
  );
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const serviceCard = page.locator('.jamb-service-card').filter({
    has: page.getByRole('heading', { name: 'JAMB e-PIN (UTME Without Mock)' }),
  });
  await expect(serviceCard).toBeVisible();
  await serviceCard.getByRole('button', { name: /Start e-PIN order/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign in to EDUKEN' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /JAMB e-PIN \(UTME Without Mock\)/i })).toHaveCount(0);
  expect(pageErrors, 'opening the JAMB request action must show the Google sign-in gate without a runtime error').toEqual([]);
});

test('admin workspace access is decided by server-side authorization, not a public email allowlist', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const start = handler.indexOf('if (path === "/api/admin/session" && req.method === "GET")');
  const end = handler.indexOf('if (path === "/api/admin/payments" && req.method === "GET")', start);
  const route = handler.slice(start, end);
  expect(start).toBeGreaterThan(-1);
  expect(route).toContain('await requireAdmin(req)');
  expect(route).toContain('return json({ admin: true })');
  expect(app).toContain("api.get('/api/admin/session')");
  expect(app).not.toContain('timmyjoe385@gmail.com');
  expect(app).not.toContain('edukenconsult00@gmail.com');
});

test('admin sign-in stays off the public homepage and /admin remains available after sign-out', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ opportunities: [], admissions: [], updates: [], faqs: [], services: [] }),
    }),
  );
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /Admin sign in/i })).toHaveCount(0);
  await expect(page.locator('.site')).toBeVisible();

  // Direct admin entrance must continue to work when signed out.
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('dialog', { name: 'Admin sign in' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
  await expect(page.locator('.site')).toHaveCount(0);
  await expect(page.locator('.admin-shell')).toHaveCount(0);
});


test('service request form clearly labels and outlines customer detail fields', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [{
          id: 'service-request-form-fixture',
          name: 'Service Request Form Fixture',
          category: 'Consultation',
          description: 'A safe fixture for checking customer request fields.',
          price: 2500,
          is_published: true,
          is_available: true,
          is_catalog_item: false,
          status: 'PUBLISHED',
        }],
      }),
    }),
  );

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const requestButton = page.getByRole('button', { name: /Request this service/i }).last();
  await expect(requestButton).toBeVisible();
  await requestButton.click();

  const dialog = page.getByRole('dialog', { name: 'Sign in to EDUKEN' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/student username and learning progress stay connected to this account/i);
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Service Request Form Fixture/i })).toHaveCount(0);
});


test('Make Payments page shows the request summary without exposing its checkout token in the URL', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('eduken_guest_checkout', JSON.stringify({
      requestId: '123e4567-e89b-42d3-a456-426614174000',
      checkoutToken: 'a'.repeat(64),
      referenceNumber: 'EDK-20261016-AB12CD34',
      serviceName: 'Admission Consultation',
      amount: 2500,
      email: 'student@example.com',
      paymentStatus: 'Not paid',
    }));
  });

  await page.goto('/make-payments', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Make Payments' })).toBeVisible();
  await expect(page.getByText('Admission Consultation')).toBeVisible();
  await expect(page.getByText('EDK-20261016-AB12CD34')).toBeVisible();
  await expect(page.getByText('₦2,500')).toBeVisible();
  await expect(page.getByLabel(/Receipt email/)).toHaveValue('student@example.com');
  await expect(page.getByText(/check your Spam or Junk folder/i)).toBeVisible();
  await expect(page.getByText(/payment status.*verified payment records/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue to Flutterwave' })).toBeVisible();
  expect(page.url()).not.toContain('a'.repeat(64));
});

test('public navigation hides Admin Login while direct /admin keeps the OAuth return path', async ({ page }) => {
  const authorizeEndpoint = `${supabaseTestUrl}/auth/v1/authorize`;

  // Public navigation must not advertise the admin route.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Admin Login' })).toHaveCount(0);

  // Intercept the OAuth hand-off so this test never signs into a real account.
  await page.route(authorizeEndpoint + '**', route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: JSON.stringify({ url: 'https://oauth.example.test/authorize?provider=google' }),
    }),
  );

  // Direct access to the admin sign-in route remains available.
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/?$/);
  await expect(page.getByRole('dialog', { name: /Admin sign in/i })).toBeVisible();

  const siteOrigin = new URL(page.url()).origin;
  const authRequest = page.waitForRequest(
    request => request.url().startsWith(authorizeEndpoint),
  );
  await page.getByRole('button', { name: /Continue with Google/i }).click();
  const authUrl = new URL((await authRequest).url());
  expect(authUrl.searchParams.get('provider')).toBe('google');
  expect(authUrl.searchParams.get('redirect_to')).toBe(siteOrigin + '/admin');
});

test('appearance stays light-only and the removed theme switch is absent', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('eduken-theme', 'dark');
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });

  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveAttribute('data-theme-preference', 'light');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(page.locator('.theme-toggle')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('eduken-theme'))).toBeNull();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(page.locator('.theme-toggle')).toHaveCount(0);
});


test('standalone aggregate calculator applies saved light and dark theme with readable contrast', async ({ page }) => {
  await page.addInitScript(() => {
    // The init script runs again on reload. Set the initial dark preference only
    // once per test page so the later light-mode reload can exercise persistence.
    if (window.sessionStorage.getItem('eduken-theme-test-initialized') !== '1') {
      window.localStorage.setItem('eduken-theme', 'dark');
      window.sessionStorage.setItem('eduken-theme-test-initialized', '1');
    }
  });
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });

  const root = page.locator('html');
  const card = page.locator('.aggregate-card').first();
  const heading = page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveAttribute('data-theme-preference', 'dark');
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await expect(card).toHaveCSS('background-color', 'rgb(13, 32, 56)');
  await expect(heading).toHaveCSS('color', 'rgb(241, 247, 255)');

  await page.evaluate(() => window.localStorage.setItem('eduken-theme', 'light'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveAttribute('data-theme-preference', 'light');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(heading).toHaveCSS('color', 'rgb(23, 63, 49)');
});

test('admin payment records require admin authorization and return only dashboard-safe fields', () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeStart = source.indexOf('if (path === "/api/admin/payments" && req.method === "GET")');
  const routeEnd = source.indexOf('if (path === "/api/admin/system-settings")', routeStart);
  expect(routeStart).toBeGreaterThanOrEqual(0);
  expect(routeEnd).toBeGreaterThan(routeStart);

  const route = source.slice(routeStart, routeEnd);
  const authAt = route.indexOf('await requireAdmin(req)');
  const queryAt = route.indexOf('db.from("payments").select(');
  expect(authAt).toBeGreaterThanOrEqual(0);
  expect(queryAt).toBeGreaterThan(authAt);
  expect(route).toContain('select("id,amount,currency,status,payment_reference,created_at,paid_at,service_requests(reference_number,customer_name)")');
  expect(route).not.toContain('select("*,');
  expect(route).not.toContain('authorization_url');

  const component = readFileSync('src/PaymentsAdmin.tsx', 'utf8');
  expect(component).toContain("api.get('/api/admin/payments')");
  expect(component).toContain('item.payment_reference');
  expect(component).toContain('item.paid_at');
  expect(component).not.toContain('authorization_url');
  expect(component).not.toContain('user_id');
});

test('system health endpoint is admin-protected and reports safe component statuses', () => {
  const handler = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const routeStart = handler.indexOf('if (path === "/api/admin/system-health" && req.method === "GET")');
  const routeEnd = handler.indexOf('if (path === "/api/admin/system-settings")', routeStart);
  expect(routeStart).toBeGreaterThan(-1);
  expect(routeEnd).toBeGreaterThan(routeStart);
  const route = handler.slice(routeStart, routeEnd);
  expect(route).toContain('await requireAdmin(req)');
  expect(route).toContain('Public website');
  expect(route).toContain('Database and API');
  expect(route).toContain('Authentication service');
  expect(route).toContain('Transactional email provider');
  expect(route).toContain('Outage email alerts');
  expect(route).toContain('not_checked');
  expect(route).toContain('Flutterwave payment configuration');
  expect(route).toContain('Deno.env.get("FLUTTERWAVE_MODE")');
  expect(route).toContain('Deno.env.get("FLUTTERWAVE_SECRET_KEY")');
  expect(route).toContain('Deno.env.get("FLUTTERWAVE_WEBHOOK_HASH")');
  expect(route).toContain('isFlutterwaveModeEnabled(mode, secret)');
  expect(route).not.toContain('Deno.env.get("PAYSTACK_MODE")');
  expect(route).not.toContain('console.log');
});

test('scheduled health monitor supports recovery email independently of customer alerts', () => {
  const workflow = readFileSync('.github/workflows/health-check.yml', 'utf8');
  expect(workflow).toContain('cron: "*/15 * * * *"');
  expect(workflow).toContain('Detect recovery after a previous failed health check');
  expect(workflow).toContain('listJobsForWorkflowRun');
  expect(workflow).toContain('const recentRuns = runs.data.workflow_runs');
  expect(workflow).toContain('latestOutage');
  expect(workflow).toContain("step.name === 'Send recovery email' && step.conclusion === 'success'");
  expect(workflow).not.toContain('const previous = runs.data.workflow_runs');
  expect(workflow).toContain("step.conclusion === 'failure'");
  expect(workflow).not.toContain("previous?.conclusion === 'failure'");
  expect(workflow).not.toContain("github.event.inputs.test_email != 'true'");
  expect(workflow).toContain('RECOVERED: EDUKEN CONSULT health checks passed');
  expect(workflow).toContain('ALERT: EDUKEN CONSULT live health check failed');
  expect(workflow).toContain("dawidd6/action-send-mail@v22");
  expect(workflow).toContain("actions/github-script@v8");
  expect(workflow).not.toContain("actions/github-script@v7");
  expect(workflow).not.toContain("dawidd6/action-send-mail@v3");
  expect(workflow).toContain("runs-on: ubuntu-24.04");
  expect(workflow).toContain("This is a test run; no failed step is implied.");
  expect(workflow).toContain("Please open this run to see the failed step and logs:");
  expect(workflow).toContain('secrets.ALERT_EMAIL_TO');
  expect(workflow).not.toContain('/api/email-alerts/subscribe');
});

test('legacy JAMB service rows remain visible without being made available for checkout', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [{
          id: 'legacy-jamb-epin-fixture',
          name: 'JAMB e-PIN (UTME Without Mock)',
          category: 'JAMB Services',
          description: 'Legacy service row fixture.',
          requirements: 'Test fixture only.',
          price: 7128,
          // Simulate a legacy database row that predates availability/catalogue flags.
          is_catalog_item: false,
          is_published: true,
        }],
      }),
    }),
  );

  await page.goto('/#jamb-services', { waitUntil: 'domcontentloaded' });

  const card = page.locator('.jamb-service-card').filter({
    has: page.getByRole('heading', { name: 'JAMB e-PIN (UTME Without Mock)' }),
  });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Unavailable');
  await expect(card.getByRole('button', { name: 'Currently unavailable' })).toBeDisabled();
  await expect(page.locator('.jamb-catalogue-empty')).toHaveCount(0);
});



test('isolated payment webhook fails closed against a forged success event', async ({ request }) => {
  const response = await request.post(
    'https://wpktzogarfqrgkirzdpy.supabase.co/functions/v1/eduken-api/api/payments/webhook',
    {
      headers: {
        'content-type': 'application/json',
        'x-paystack-signature': 'invalid-test-signature',
      },
      data: {
        event: 'charge.success',
        data: {
          reference: 'EDK-PAY-19CC6E47E2824EB2BC',
          amount: 10000,
          currency: 'NGN',
          status: 'success',
        },
      },
      timeout: 20_000,
    },
  );

  // The Supabase gateway may reject a request without a JWT before the
  // webhook handler runs. Otherwise, the handler must reject the bad signature
  // or remain disabled in this isolated test project.
  const body = await response.json();
  console.log(
    `Isolated forged-webhook result: HTTP ${response.status()} — ${String(body.code || body.error || 'no error code')}`,
  );
  expect([401, 503], 'forged webhook must never be accepted').toContain(response.status());
  if (response.status() === 401 && body.code === 'UNAUTHORIZED_NO_AUTH_HEADER') {
    expect(body.code).toBe('UNAUTHORIZED_NO_AUTH_HEADER');
  } else if (response.status() === 401) {
    expect(body.error).toMatch(/signature/i);
  } else {
    expect(body.code).toBe('PAYSTACK_TEST_MODE_REQUIRED');
  }
});

test('public opportunity hub hides expired deadlines but keeps current opportunities', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [
          {
            id: 'expired-opportunity-fixture',
            title: 'Expired Opportunity Fixture',
            category: 'Scholarship',
            description: 'A test-only opportunity whose deadline has passed.',
            deadline: new Date(Date.now() - 15 * 864e5).toISOString(),
            is_published: true,
          },
          {
            id: 'current-opportunity-fixture',
            title: 'Current Opportunity Fixture',
            category: 'Scholarship',
            description: 'A test-only opportunity that remains open.',
            deadline: new Date(Date.now() + 30 * 864e5).toISOString(),
            created_at: new Date(Date.now() - 30 * 864e5).toISOString(),
            is_published: true,
          },
          {
            id: 'new-opportunity-fixture',
            title: 'New Opportunity Fixture',
            category: 'Scholarship',
            description: 'A newly published test-only opportunity.',
            deadline: new Date(Date.now() + 30 * 864e5).toISOString(),
            created_at: new Date(Date.now() - 1 * 864e5).toISOString(),
            is_published: true,
          },
          {
            id: 'closing-opportunity-fixture',
            title: 'Closing Soon Opportunity Fixture',
            category: 'Scholarship',
            description: 'A test-only opportunity closing within fourteen days.',
            deadline: new Date(Date.now() + 7 * 864e5).toISOString(),
            created_at: new Date(Date.now() - 30 * 864e5).toISOString(),
            is_published: true,
          },
        ],
        admissions: [],
        updates: [],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/#opportunities', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.opp-card h3', { hasText: 'Expired Opportunity Fixture' })).toHaveCount(0);
  await expect(page.locator('.opp-card h3', { hasText: 'Current Opportunity Fixture' })).toBeVisible();
  const ongoingCard = page.locator('.opp-card').filter({ has: page.getByRole('heading', { name: 'Current Opportunity Fixture' }) });
  await expect(ongoingCard.locator('.opportunity-status--ongoing')).toContainText('Ongoing');
  const newCard = page.locator('.opp-card').filter({ has: page.getByRole('heading', { name: 'New Opportunity Fixture' }) });
  await expect(newCard.locator('.opportunity-status--new')).toContainText('New');
  const closingCard = page.locator('.opp-card').filter({ has: page.getByRole('heading', { name: 'Closing Soon Opportunity Fixture' }) });
  await expect(closingCard.locator('.opportunity-status--closing-soon')).toContainText('Closing soon');
  const closedArchive = page.locator('.closed-opportunities');
  await expect(closedArchive.getByRole('heading', { name: 'Recently closed opportunities' })).toBeVisible();
  await expect(closedArchive.locator('.closed-opportunity-card')).toContainText('Expired Opportunity Fixture');
  await expect(closedArchive.locator('.opportunity-status--closed')).toContainText('Closed');
});

test('admin content deadline validation and calendar picker are wired for create and edit', async () => {
  const source = readFileSync('supabase/functions/eduken-api/index.ts', 'utf8');
  const deadlineValidation = readFileSync('supabase/functions/eduken-api/content-deadline-validation.mjs', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  expect(deadlineValidation).toContain('export function normalizeContentDeadline(value)');
  expect(deadlineValidation).toContain('(st|nd|rd|th)');
  expect(source).toContain('Enter a valid deadline date, for example 2026-10-21, or leave it blank.');
  expect(source.split('normalizeContentDeadline(b.deadline)')).toHaveLength(3);
  expect(app).toContain('/(^|_)(date|deadline|expires_at|scheduled_at|start_date|end_date|publish_at)(_|$)/i.test(field)');
  expect(app).toContain("'datetime-local' : 'date'");
  expect(app).toContain("aria-label={field.replace(/_/g, ' ') + ' (optional)'}");
});


test('opportunity WhatsApp share includes dynamic category, location, deadline, benefits, application guidance and EDUKEN CTA', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const shareStart = app.indexOf('const shareOpportunityOnWhatsApp = (item: Item) =>');
  const shareEnd = app.indexOf('const shareUpdateOnWhatsApp = (item: Item) =>', shareStart);
  expect(shareStart).toBeGreaterThanOrEqual(0);
  expect(shareEnd).toBeGreaterThan(shareStart);
  const share = app.slice(shareStart, shareEnd);
  expect(share).toContain('💼 *JOB OPPORTUNITIES*');
  expect(share).toContain('📍 Location: ');
  expect(share).toContain('📅 Deadline: ');
  expect(share).toContain('💼 Salary / Benefits: ');
  expect(share).toContain('📝 *HOW TO APPLY*');
  expect(share).toContain('🔗 *READ FULL DETAILS & APPLY 👇*');
  expect(share).toContain("'Your Trusted Plug for Educational Updates, Admissions & Opportunities.'");
  expect(share).not.toContain('Visit EDUKEN CONSULT for more information and full application details.');
  expect(app).toContain("'location',");
});

test('production checkout defaults to Flutterwave and blocks Paystack regardless of feature-flag state', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  expect(app).toContain("useState<'paystack' | 'flutterwave'>('flutterwave')");
  expect(app).toContain('Paystack — TEMPORARILY UNAVAILABLE');
  expect(app).toContain('awaiting account approval');
  expect(app).toContain('Available checkout');
  expect(app).toContain("setPaymentProvider('flutterwave')");
  expect(app).not.toContain('isFlutterwaveLiveUiEnabled');
  expect(app).not.toContain("(usesIsolatedTestBackend || isFlutterwaveLiveUiEnabled) ? 'flutterwave' : 'paystack'");
});

test('JAMB candidate quantity has visible increment/decrement controls and bounded entry', () => {
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
  expect(app).toContain('candidate-quantity-control');
  expect(app).toContain('aria-label="Decrease number of candidates"');
  expect(app).toContain('aria-label="Increase number of candidates"');
  expect(app).toContain('min="1" max="100" step="1"');
  expect(app).toContain('candidate-quantity-total');
  expect(css).toContain('.candidate-quantity-control');
  expect(css).toContain('.candidate-quantity-button:focus-visible');
});


test('dedicated EDUKEN Services page shows only configured services and permits unpriced enquiries', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [],
        faqs: [],
        services: [
          {
            id: 'services-page-priced-jamb-fixture',
            name: 'JAMB Registration Assistance Fixture',
            category: 'JAMB Services',
            description: 'A configured JAMB service for this test only.',
            requirements: 'Bring your approved registration details.',
            price: 4500,
            is_published: true,
            is_available: true,
            is_catalog_item: true,
          },
          {
            id: 'services-page-unpriced-jamb-fixture',
            name: 'JAMB Change of Course Enquiry Fixture',
            category: 'JAMB Services',
            description: 'A configured unpriced JAMB service for this test only.',
            price: null,
            is_published: true,
            is_available: true,
            is_catalog_item: true,
          },
          {
            id: 'services-page-general-fixture',
            name: 'Admission Guidance Fixture',
            category: 'Admissions',
            description: 'A configured general service for this test only.',
            price: null,
            is_published: true,
            is_available: true,
            is_catalog_item: false,
          },
        ],
      }),
    }),
  );

  await page.goto('/services', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Educational support, made easier.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How service requests work' })).toBeVisible();
  await expect(page.getByText(/Candidates who need this service/)).toHaveCount(2);
  await expect(page.getByText(/Candidates who need this service/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'JAMB and examination services' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Other educational support' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'JAMB Registration Assistance Fixture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'JAMB Change of Course Enquiry Fixture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Admission Guidance Fixture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'School Application Assistance' })).toHaveCount(0);

  const unpricedCard = page.locator('.services-page-card').filter({
    has: page.getByRole('heading', { name: 'JAMB Change of Course Enquiry Fixture' }),
  });
  const enquiryButton = unpricedCard.getByRole('button', { name: /Enquire about this service/i });
  await expect(enquiryButton).toBeEnabled();
  await enquiryButton.click();
  await expect(page.getByRole('dialog', { name: 'Sign in to EDUKEN' })).toBeVisible();

  const bottomNav = page.getByRole('navigation', { name: 'Quick navigation' });
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole('link', { name: 'Services' })).toHaveAttribute('href', '/services');
  await expect(bottomNav.getByRole('link', { name: 'CBT' })).toHaveAttribute('href', '/cbt');
});


test('educational updates can be filtered by their published subject category', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [
          { id: 'updates-jamb-fixture', title: 'JAMB Registration Update Fixture', category: 'JAMB & Examinations', body: 'A test-only examination update.', is_published: true },
          { id: 'updates-scholarship-fixture', title: 'Scholarship Announcement Fixture', category: 'Scholarships', body: 'A test-only scholarship update.', is_published: true },
        ],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/#updates', { waitUntil: 'domcontentloaded' });
  const updatesSection = page.locator('#updates');
  const updateFilters = updatesSection.getByRole('group', { name: 'Filter educational updates' });
  await expect(updateFilters.getByRole('button', { name: 'All updates' })).toHaveAttribute('aria-pressed', 'true');
  await expect(updatesSection.getByRole('heading', { name: 'JAMB Registration Update Fixture' })).toBeVisible();
  await expect(updatesSection.getByRole('heading', { name: 'Scholarship Announcement Fixture' })).toBeVisible();

  await updateFilters.getByRole('button', { name: 'JAMB & Examinations' }).click();
  await expect(updateFilters.getByRole('button', { name: 'JAMB & Examinations' })).toHaveAttribute('aria-pressed', 'true');
  await expect(updatesSection.getByRole('heading', { name: 'JAMB Registration Update Fixture' })).toBeVisible();
  await expect(updatesSection.getByRole('heading', { name: 'Scholarship Announcement Fixture' })).toHaveCount(0);

  await updateFilters.getByRole('button', { name: 'Scholarships' }).click();
  await expect(updatesSection.getByRole('heading', { name: 'Scholarship Announcement Fixture' })).toBeVisible();
  await expect(updatesSection.getByRole('heading', { name: 'JAMB Registration Update Fixture' })).toHaveCount(0);
});


test('student workspace is available on its own route and is not appended to the public homepage', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.platform-hub')).toHaveCount(0);
  const menuButton = page.getByRole('button', { name: 'Open navigation' });
  if (await menuButton.isVisible()) await menuButton.click();
  await expect(page.locator('a[href="/my-eduken"]:visible').first()).toHaveAttribute('href', '/my-eduken');

  await page.goto('/my-eduken', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.locator('.platform-hub')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your student workspace.' })).toBeVisible();
});

test('dedicated admissions page is reachable from discovery and renders its published-content search', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Admission Guidance/i }).first()).toHaveAttribute('href', '/admissions');
  await page.goto('/admissions', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Find your next admission opportunity.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search admissions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Admissions and screening updates' })).toBeVisible();
});

test('dedicated Opportunities page supports search, category filters and published listing content', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Scholarships & Grants/i })).toHaveAttribute('href', '/scholarships');
  await page.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Find opportunities that move you forward.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search opportunities' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Opportunity categories' })).toBeVisible();
});

test('WhatsApp deep links open the exact published opportunity, admission and update cards', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [{
          id: 'deep-link-opportunity-fixture',
          slug: 'deep-link-opportunity-fixture',
          title: 'Deep Link Opportunity Fixture',
          category: 'Scholarship',
          description: 'A published opportunity for deep-link testing.',
          deadline: new Date(Date.now() + 30 * 864e5).toISOString(),
          is_published: true,
        }],
        admissions: [{
          id: 'deep-link-admission-fixture',
          school: 'Deep Link Admission Fixture',
          course: 'Test programme',
          details: 'A published admission for deep-link testing.',
          is_published: true,
        }],
        updates: [{
          id: 'deep-link-update-fixture',
          title: 'Deep Link Update Fixture',
          category: 'Educational News',
          body: 'A published update for deep-link testing.',
          is_published: true,
        }],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/opportunities#opportunity/deep-link-opportunity-fixture', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h1')).toHaveText('Deep Link Opportunity Fixture');
  await expect(page.getByRole('button', { name: 'Back to Opportunity Hub' })).toBeVisible();
  await expect(page.locator('.article-apply')).toBeVisible();
  await expect(page.locator('.article-apply')).toContainText('READY TO APPLY?');

  await page.goto('/admissions#admission/deep-link-admission-fixture', { waitUntil: 'domcontentloaded' });
  const admission = page.locator('#admission-deep-link-admission-fixture');
  await expect(admission).toBeVisible();
  await expect(admission).toContainText('Deep Link Admission Fixture');

  await page.goto('/newsroom#update/deep-link-update-fixture', { waitUntil: 'domcontentloaded' });
  const update = page.locator('#update-deep-link-update-fixture');
  await expect(update).toBeVisible();
  await expect(update).toContainText('Deep Link Update Fixture');
});

test('dedicated Newsroom page supports topic search and category filters', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Educational News/i })).toHaveAttribute('href', '/education-news');
  await page.goto('/newsroom', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Stay informed. Stay ahead.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search newsroom' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filter newsroom categories' })).toBeVisible();
});


test('dedicated opportunities page supports search and category filters', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Scholarships & Grants/i }).first()).toHaveAttribute('href', '/scholarships');
  await page.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Find opportunities that move you forward.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search opportunities' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Opportunity categories' })).toBeVisible();
});

test('dedicated newsroom page supports search and topic filters', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Educational News/i }).first()).toHaveAttribute('href', '/education-news');
  await page.goto('/newsroom', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'Stay informed. Stay ahead.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search newsroom' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filter newsroom categories' })).toBeVisible();
});

test('published EDUKEN articles render Markdown and clean encoded formatting without repeating the title', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [],
        admissions: [],
        updates: [{
          id: 'formatted-update-fixture',
          title: 'JAMB 2027 Registration Guidance Fixture',
          category: 'JAMB & Examinations',
          body: '&#x20;# JAMB 2027 Registration Guidance Fixture\n\n\\*\\*EDUKEN CONSULT\\*\\* can guide candidates through the process.\n\n- Prepare your details early\n- Confirm official announcements',
          is_published: true,
        }],
        faqs: [],
        services: [],
      }),
    }),
  );

  await page.goto('/newsroom', { waitUntil: 'domcontentloaded' });
  const card = page.locator('.update-card').filter({
    has: page.getByRole('heading', { name: 'JAMB 2027 Registration Guidance Fixture' }),
  });
  await expect(card).toBeVisible();
  await expect(card.locator('strong')).toContainText('EDUKEN CONSULT');
  await expect(card.locator('ul li')).toHaveCount(2);
  await expect(card.locator('h2, h3, h4')).toHaveCount(1);
  await expect(card).not.toContainText('&#x20;');
  await expect(card).not.toContainText('\\*\\*');
});



test('public opportunities hub only accepts recognised opportunity categories', () => {
  const page = readFileSync(new URL('../../src/OpportunitiesPage.tsx', import.meta.url), 'utf8');
  expect(page).toContain('function opportunityKind(item: Item)');
  expect(page).toContain('return null;');
  expect(page).toContain('matchesCategory(kind, category)');
  expect(page).not.toContain("String(item.category||'').toLowerCase().includes(category.toLowerCase().replace(/s$/,''))");
});


test('refreshing /admin restores the saved session only after server-side admin verification', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const api = readFileSync('src/lib/api.ts', 'utf8');
  expect(api).toContain("const SESSION_KEY = 'eduken_auth_session'");
  expect(api).toContain('getUser: () => readSession()?.user || null');
  expect(app).toContain("if (!result) {");
  expect(app).toContain("window.location.pathname.replace(/\\/+$/, '') === '/admin' && auth.isSignedIn()");
  expect(app).toContain("const access = await api.get('/api/admin/session')");
  expect(app).toContain("if (access.data?.admin !== true) throw new Error('Admin access is not available.')");
  expect(app).toContain('const savedUser = auth.getUser()');
  expect(app).toContain("void loadAdmin('opportunities')");
  expect(app).toContain('setLoginOpen(true)');
});

test('admin session survives refresh when localStorage is unavailable but sessionStorage remains available', () => {
  const api = readFileSync('src/lib/api.ts', 'utf8');
  const readStart = api.indexOf('const readSession = (): Session | null => {');
  const writeStart = api.indexOf('const writeSession = (session: Session | null) => {', readStart);
  const refreshStart = api.indexOf('let refreshInFlight', writeStart);
  expect(readStart).toBeGreaterThanOrEqual(0);
  expect(writeStart).toBeGreaterThan(readStart);
  expect(refreshStart).toBeGreaterThan(writeStart);
  const persistence = api.slice(readStart, refreshStart);
  const storeHelperStart = api.indexOf('const getAvailableSessionStores = (): Storage[] => {');
  expect(storeHelperStart).toBeGreaterThanOrEqual(0);
  const storeHelper = api.slice(storeHelperStart, readStart);
  expect(storeHelper).toContain('window.localStorage');
  expect(storeHelper).toContain('window.sessionStorage');
  expect(storeHelper).toContain('stores.push(window.localStorage)');
  expect(storeHelper).toContain('stores.push(window.sessionStorage)');
  expect(persistence).toContain('getAvailableSessionStores()');
  expect(persistence).toContain('storage.setItem(SESSION_KEY, serialized)');
  expect(persistence).toContain('storage.removeItem(SESSION_KEY)');
  expect(persistence).toContain('Continue with the other store');
  expect(api).toContain("const SESSION_KEY = 'eduken_auth_session'");
});

test('authenticated admin dashboard is not shadowed by the signed-out /admin entrance', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const privateEntrance = "if (window.location.pathname.replace(/\\/+$/, '') === '/admin' && !adminView)";
  const dashboard = "if (adminView) {";
  expect(app).toContain(privateEntrance);
  expect(app.indexOf(privateEntrance), 'signed-out entrance must be checked before the dashboard branch').toBeGreaterThanOrEqual(0);
  expect(app.indexOf(dashboard), 'authenticated dashboard branch must render before the signed-out entrance check').toBeLessThan(app.indexOf(privateEntrance));
  expect(app).toContain('setAdminView(true)');
  expect(app).toContain("api.get('/api/admin/session')");
});

 
test('mobile navigation drawer stays fixed and independently scrollable at tablet widths', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  const navigation = page.locator('#primary-navigation');
  await expect(navigation).toBeVisible();
  const styles = await navigation.evaluate(element => ({
    position: getComputedStyle(element).position,
    overflowY: getComputedStyle(element).overflowY,
    height: getComputedStyle(element).height,
  }));
  expect(styles.position).toBe('fixed');
  expect(['auto', 'scroll']).toContain(styles.overflowY);
  expect(parseFloat(styles.height)).toBeGreaterThan(700);
});


test('student ebook library exposes sign-in guidance without leaking private catalogue files', async ({ page }) => {
  await page.route('**/functions/v1/eduken-academy/**', route =>
    route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Please sign in to continue.' }) }),
  );
  await page.goto('/my-library', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'My Ebook Library' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in to your EDUKEN account' })).toHaveAttribute('href', '/my-eduken');
  await expect(page.getByRole('link', { name: 'Back to Ebook Library' })).toHaveAttribute('href', '/ebooks');
});

test('Academy ebook library downloads and claims remain server-authorized and private', () => {
  const edge = readFileSync('supabase/functions/eduken-academy/index.ts', 'utf8');
  const migration = readFileSync('supabase/migrations/20261223175538_academy_ebook_store_preview.sql', 'utf8');
  const libraryStart = edge.indexOf('if (req.method === "GET" && path === "/my-library")');
  const claimStart = edge.indexOf('if (req.method === "POST" && path === "/claim-ebook")');
  const downloadStart = edge.indexOf('if (req.method === "POST" && path === "/library/download")');
  const adminStart = edge.indexOf('if (req.method === "GET" && path === "/admin/ebooks")');
  expect(libraryStart).toBeGreaterThanOrEqual(0);
  expect(claimStart).toBeGreaterThan(libraryStart);
  expect(downloadStart).toBeGreaterThan(claimStart);
  expect(adminStart).toBeGreaterThan(downloadStart);
  const library = edge.slice(libraryStart, claimStart);
  const claim = edge.slice(claimStart, downloadStart);
  const download = edge.slice(downloadStart, adminStart);
  expect(library).toContain('await requireUser(req)');
  expect(library).toContain('.eq("status", "paid")');
  expect(claim).toContain('await requireUser(req)');
  expect(claim).toContain('membership.plan !== "premium"');
  expect(claim).toContain('.eq("is_published", true)');
  expect(download).toContain('await requireUser(req)');
  expect(download).toContain('createSignedUrl(ebook.data.storage_path, 60');
  expect(download).toContain('(!purchase.data && !claim.data)');
  expect(migration).toContain("values ('eduken-ebooks', 'eduken-ebooks', false, 20971520");
  expect(migration).toContain('unique (user_id, membership_period_id)');
});


test('Guides & Resources directory loads and links to existing EDUKEN destinations', async ({ page }) => {
  const response = await page.goto('/guides-resources', { waitUntil: 'domcontentloaded' });
  expect(response, 'Guides & Resources should return a document response').not.toBeNull();
  expect(response.status(), 'Guides & Resources should return HTTP 200').toBe(200);
  await expect(page).toHaveTitle(/Guides & Resources/i);
  await expect(page.getByRole('heading', { level: 1, name: 'Guides & Resources' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Admissions & JAMB' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Admission updates and guidance/ })).toHaveAttribute('href', '/admissions');
  await expect(page.getByRole('link', { name: /JAMB and UTME preparation/ })).toHaveAttribute('href', '/cbt');
  await expect(page.getByRole('link', { name: /EDUKEN Academy and CBT/ })).toHaveAttribute('href', '/my-eduken');
  await expect(page.getByRole('link', { name: /Ebook Library/ })).toHaveAttribute('href', '/ebooks');
  await expect(page.getByRole('link', { name: /Scholarships and grants/ })).toHaveAttribute('href', '/scholarships');
  await expect(page.getByRole('link', { name: /Jobs and internships/ })).toHaveAttribute('href', '/jobs-internships');
  await expect(page.getByRole('link', { name: /Frequently asked questions/ })).toHaveAttribute('href', '/faqs');
  await page.getByRole('searchbox', { name: 'Search guides and resources' }).fill('aggregate');
  await expect(page.getByRole('link', { name: /Admission aggregate calculator/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Scholarships and grants/ })).toHaveCount(0);
});
