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
  if (/\\.(?:m?js|css)(?:\\?|$)/i.test(request.url())) {
    failedAssets.push({ url: request.url(), error: request.failure()?.errorText || 'request failed' });
  }
});
page.on('response', response => {
  if (response.status() >= 400 && /\\.(?:m?js|css)(?:\\?|$)/i.test(response.url())) {
    failedAssets.push({ url: response.url(), error: `HTTP ${response.status()}` });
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
      headingText: heading?.textContent?.replace(/\\s+/g, ' ').trim() || '',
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

  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/deployed-preview-mobile-success.png', fullPage: true });
  console.log('Deployed preview rendered the approved EDUKEN CONSULT welcome hero in mobile Chromium.');

  // The CBT route has its own lazy-loaded page and must be checked separately.
  pageErrors.length = 0;
  consoleErrors.length = 0;
  failedAssets.length = 0;
  const cbtUrl = new URL('/cbt', target.origin);
  cbtUrl.searchParams.set('preview-smoke', process.env.GITHUB_SHA || String(Date.now()));
  const cbtResponse = await page.goto(cbtUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!cbtResponse || !cbtResponse.ok()) {
    throw new Error(`CBT preview returned HTTP ${cbtResponse?.status() ?? 'no response'}.`);
  }
  await page.waitForTimeout(2500);
  const cbtRendered = await page.evaluate(() => ({
    title: document.title,
    visibleText: (document.body?.innerText || '').trim().slice(0, 1200),
    startupError: (document.body?.innerText || '').includes('We’re having trouble opening this page.'),
    readerHeadingVisible: Boolean([...document.querySelectorAll('h2')].find(node => node.textContent?.trim() === 'Wounds to Wings')),
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  if (pageErrors.length || consoleErrors.some(message => message.includes('EDUKEN startup/render error')) || cbtRendered.startupError || !cbtRendered.readerHeadingVisible) {
    throw new Error(`CBT route did not render correctly: ${JSON.stringify({ cbtRendered, pageErrors, consoleErrors, failedAssets }, null, 2)}`);
  }
  if (failedAssets.length) throw new Error(`CBT route failed to load JS/CSS assets: ${JSON.stringify(failedAssets)}`);
  await page.screenshot({ path: 'test-results/deployed-preview-cbt-mobile-success.png', fullPage: true });
  console.log('Deployed preview rendered the Wounds to Wings CBT section in mobile Chromium.');
  const readerApiBase = String(process.env.EDUKEN_PREVIEW_API_URL || '').replace(/\/+$/, '');
  const readerApiKey = String(process.env.EDUKEN_PREVIEW_API_KEY || '');
  if (!readerApiBase || !readerApiKey) throw new Error('The isolated preview API URL and public key are required for the reader access test.');
  const readerAccess = await page.request.get(`${readerApiBase}/api/cbt/book/wounds-to-wings/url`, {
    headers: { apikey: readerApiKey },
  });
  if (![401, 403].includes(readerAccess.status())) {
    const body = await readerAccess.text().catch(() => '');
    throw new Error(`Unauthenticated Wounds to Wings reader request should be rejected by the isolated Edge Function; received HTTP ${readerAccess.status()}: ${body.slice(0, 300)}`);
  }
  console.log('Signed-out Wounds to Wings reader URL request was rejected by the isolated Edge Function as expected.');

  console.log(JSON.stringify({ rendered, cbtRendered, consoleErrors }, null, 2));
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
