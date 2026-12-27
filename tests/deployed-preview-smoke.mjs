import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const baseUrl = process.env.EDUKEN_PREVIEW_URL;
if (!baseUrl) throw new Error('EDUKEN_PREVIEW_URL is required.');

const target = new URL(baseUrl);
target.searchParams.set('preview-smoke', process.env.GITHUB_SHA || String(Date.now()));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const pageErrors = [];
const consoleErrors = [];
const failedAssets = [];
const moduleRequests = [];

page.on('pageerror', error => pageErrors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});
page.on('request', request => {
  if (request.resourceType() === 'script') moduleRequests.push({ url: request.url(), method: request.method() });
});
page.on('response', response => {
  if (response.request().resourceType() === 'script') {
    const contentType = response.headers()['content-type'] || '';
    if (!/javascript|ecmascript|wasm/i.test(contentType)) {
      failedAssets.push({ url: response.url(), error: `Unexpected script content-type: ${contentType}`, status: response.status() });
    }
  }
});
page.on('requestfailed', request => {
  if (/\.(?:m?js|css)(?:\?|$)/i.test(request.url())) {
    failedAssets.push({ url: request.url(), error: request.failure()?.errorText || 'request failed' });
  }
});
page.on('response', response => {
  const contentType = response.headers()['content-type'] || '';
  if (/\.(?:m?js|css)(?:\?|$)/i.test(response.url()) && (response.status() >= 400 || contentType.includes('text/html'))) {
    failedAssets.push({ url: response.url(), status: response.status(), contentType });
  }
});

try {
  const response = await page.goto(target.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!response || !response.ok()) {
    throw new Error(`Preview returned HTTP ${response?.status() ?? 'no response'}.`);
  }

  await page.locator('.hero h1').waitFor({ state: 'visible', timeout: 45000 });
  await page.waitForTimeout(1200);

  const rendered = await page.evaluate(() => {
    const heading = [...document.querySelectorAll('.hero h1')].find(node => node.textContent?.includes('EDUKEN CONSULT.'));
    const rect = heading?.getBoundingClientRect();
    const style = heading ? getComputedStyle(heading) : null;
    return {
      title: document.title,
      rootChildren: document.querySelector('#root')?.children.length ?? 0,
      headingText: heading?.textContent?.replace(/\s+/g, ' ').trim() || '',
      headingVisible: Boolean(rect && rect.width > 0 && rect.height > 0 && style?.display !== 'none' && style?.visibility !== 'hidden' && Number(style?.opacity || 1) > 0),
      headingBounds: rect ? { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } : null,
      visibleText: (document.body?.innerText || '').trim().slice(0, 500),
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });

  if (pageErrors.length) throw new Error(`Browser runtime errors: ${pageErrors.join(' | ')}`);
  if (failedAssets.length) throw new Error(`Failed JS/CSS assets: ${JSON.stringify(failedAssets)}`);
  if (!rendered.headingVisible || !rendered.headingText.includes('EDUKEN CONSULT.')) {
    throw new Error(`The expected EDUKEN homepage hero is not visibly rendered: ${JSON.stringify(rendered)}`);
  }

  // Verify the lazy-loaded calculator on the actual deployed preview, not only the local dev server.
  pageErrors.length = 0;
  consoleErrors.length = 0;
  failedAssets.length = 0;
  const calculatorTarget = new URL('/aggregate-calculator', baseUrl);
  calculatorTarget.searchParams.set('preview-smoke', process.env.GITHUB_SHA || String(Date.now()));
  const calculatorResponse = await page.goto(calculatorTarget.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!calculatorResponse || !calculatorResponse.ok()) {
    throw new Error(`Aggregate Calculator preview returned HTTP ${calculatorResponse?.status() ?? 'no response'}.`);
  }
  await page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' }).waitFor({ state: 'visible', timeout: 45000 });
  const calculatorRendered = await page.evaluate(() => {
    const pageRoot = document.querySelector('.aggregate-page');
    const heading = [...document.querySelectorAll('h1')].find(node => node.textContent?.includes('EDUKEN Aggregate Calculator'));
    const rect = heading?.getBoundingClientRect();
    const style = pageRoot ? getComputedStyle(pageRoot) : null;
    return {
      headingText: heading?.textContent?.replace(/\s+/g, ' ').trim() || '',
      headingVisible: Boolean(rect && rect.width > 0 && rect.height > 0),
      calculatorStylesLoaded: Boolean(style && style.backgroundColor !== 'rgba(0, 0, 0, 0)'),
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  if (pageErrors.length) throw new Error(`Calculator browser runtime errors: ${pageErrors.join(' | ')}`);
  if (failedAssets.length) throw new Error(`Calculator JS/CSS assets failed: ${JSON.stringify(failedAssets)}`);
  if (!calculatorRendered.headingVisible || !calculatorRendered.calculatorStylesLoaded) {
    throw new Error(`The lazy-loaded calculator or its stylesheet did not render: ${JSON.stringify(calculatorRendered)}`);
  }

  const calculatorSlashTarget = new URL('/aggregate-calculator/', baseUrl);
  calculatorSlashTarget.searchParams.set('preview-smoke', process.env.GITHUB_SHA || String(Date.now()));
  const slashResponse = await page.goto(calculatorSlashTarget.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!slashResponse || !slashResponse.ok()) {
    throw new Error(`Trailing-slash calculator preview returned HTTP ${slashResponse?.status() ?? 'no response'}.`);
  }
  await page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' }).waitFor({ state: 'visible', timeout: 45000 });
  if (pageErrors.length || failedAssets.length) {
    throw new Error(`Trailing-slash calculator route errors: ${JSON.stringify({ pageErrors, failedAssets })}`);
  }

  // Verify the real deployed Academy storefront against the isolated preview API.
  pageErrors.length = 0;
  consoleErrors.length = 0;
  failedAssets.length = 0;
  const academyTarget = new URL('/ebooks', baseUrl);
  academyTarget.searchParams.set('preview-smoke', process.env.GITHUB_SHA || String(Date.now()));
  const academyResponse = await page.goto(academyTarget.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!academyResponse || !academyResponse.ok()) {
    throw new Error(`Academy storefront preview returned HTTP ${academyResponse?.status() ?? 'no response'}.`);
  }
  await page.getByText('Premium Plan', { exact: true }).waitFor({ state: 'visible', timeout: 45000 });
  await page.getByRole('button', { name: 'Start your 3-day free trial' }).waitFor({ state: 'visible', timeout: 15000 });
  // Preview catalogue is intentionally empty; this confirms the live API returned
  // an empty catalogue rather than silently rendering its network-error state.
  await page.getByText('No ebooks have been published yet. Please check back soon.', { exact: true }).waitFor({ state: 'visible', timeout: 15000 });
  if (await page.getByRole('alert').count()) {
    throw new Error('Academy storefront displayed an API error while loading its catalogue.');
  }
  for (const price of ['₦1,000', '₦2,500', '₦4,500', '₦7,500']) {
    if (!(await page.getByText(price, { exact: true }).count())) {
      throw new Error(`Academy storefront is missing approved Premium price ${price}.`);
    }
  }
  if (!(await page.getByText('Paid checkout is being connected', { exact: true }).count())) {
    throw new Error('Preview should keep paid checkout gated while the live payment setup is not enabled.');
  }
  const academyRendered = await page.evaluate(() => ({
    title: document.title,
    premiumCardVisible: [...document.querySelectorAll('b,strong')].some(node => node.textContent?.trim() === 'Premium Plan'),
    trialButtonVisible: [...document.querySelectorAll('button')].some(node => node.textContent?.trim() === 'Start your 3-day free trial'),
    pricesVisible: ['₦1,000', '₦2,500', '₦4,500', '₦7,500'].every(value => (document.body?.innerText || '').includes(value)),
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  if (pageErrors.length) throw new Error(`Academy browser runtime errors: ${pageErrors.join(' | ')}`);
  if (failedAssets.length) throw new Error(`Academy JS/CSS assets failed: ${JSON.stringify(failedAssets)}`);
  if (!academyRendered.premiumCardVisible || !academyRendered.trialButtonVisible || !academyRendered.pricesVisible) {
    throw new Error(`The Academy Premium card or trial CTA did not render: ${JSON.stringify(academyRendered)}`);
  }

  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/deployed-preview-mobile-success.png', fullPage: true });
  console.log('Deployed preview rendered the approved EDUKEN CONSULT welcome hero and lazy-loaded Aggregate Calculator in mobile Chromium.');
  console.log(JSON.stringify({ rendered, calculatorRendered, consoleErrors }, null, 2));
} catch (error) {
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/deployed-preview-mobile-failure.png', fullPage: true }).catch(() => {});
  console.error('Deployed preview mobile smoke test failed.');
  console.error(error);
  console.error(JSON.stringify({ pageErrors, consoleErrors, failedAssets, moduleRequests }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
