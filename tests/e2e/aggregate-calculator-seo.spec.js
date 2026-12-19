import { test, expect } from '@playwright/test';

test('standalone aggregate calculator has its own canonical and social metadata', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });

  const canonicalUrl = new URL('/aggregate-calculator', page.url()).toString();
  const title = 'Admission Aggregate Calculator | EDUKEN CONSULT';
  const description = 'Estimate your admission screening aggregate using available institutional formulas.';

  await expect(page).toHaveTitle(title);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonicalUrl);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonicalUrl);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', title);
  const schemaText = await page.locator('#eduken-aggregate-calculator-schema').textContent();
  expect(schemaText).toContain('"@type":"WebPage"');
});
