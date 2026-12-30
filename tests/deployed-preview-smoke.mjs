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
  const shellCacheControl = response.headers()['cache-control'] || '';
  if (!/no-store|no-cache/i.test(shellCacheControl)) {
    throw new Error(`Preview app shell is not being revalidated by the Worker. Cache-Control: ${shellCacheControl || '(missing)'}`);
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
      heroVisual: (() => {
        const visual = document.querySelector('.hero-visual');
        const visualRect = visual?.getBoundingClientRect();
        const visualStyle = visual ? getComputedStyle(visual) : null;
        const mainCard = visual?.querySelector('.main-card');
        const cardRect = mainCard?.getBoundingClientRect();
        return {
          visible: Boolean(visualRect && visualRect.width > 0 && visualRect.height > 0 && visualStyle?.display !== 'none' && visualStyle?.visibility !== 'hidden' && Number(visualStyle?.opacity || 1) > 0),
          mainCardVisible: Boolean(cardRect && cardRect.width > 0 && cardRect.height > 0),
          bounds: visualRect ? { x: Math.round(visualRect.x), y: Math.round(visualRect.y), width: Math.round(visualRect.width), height: Math.round(visualRect.height) } : null,
        };
      })(),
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
  if (!rendered.heroVisual.visible || !rendered.heroVisual.mainCardVisible) {
    throw new Error(`The EDUKEN NEXUS hero visual is hidden or clipped on mobile: ${JSON.stringify(rendered.heroVisual)}`);
  }
  if (rendered.documentWidth > rendered.viewportWidth) {
    throw new Error(`The mobile homepage has horizontal overflow: ${JSON.stringify({ viewportWidth: rendered.viewportWidth, documentWidth: rendered.documentWidth })}`);
  }
  await page.locator('.hero').screenshot({ path: 'test-results/deployed-preview-nexus-hero-mobile.png' });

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
