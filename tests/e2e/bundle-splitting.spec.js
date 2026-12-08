import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('standalone aggregate calculator is lazy-loaded instead of statically bundled into every route', () => {
  const entry = readFileSync(new URL('../../src/main.tsx', import.meta.url), 'utf8');
  const calculator = readFileSync(new URL('../../src/AggregateCalculator.tsx', import.meta.url), 'utf8');

  expect(entry).toContain("const AggregateCalculator = lazy(() => import('./AggregateCalculator'))");
  expect(entry).toContain("window.location.pathname.replace(/\\/+$/, '')");
  expect(entry).not.toContain("import AggregateCalculator from './AggregateCalculator'");
  expect(entry).not.toContain("import './aggregate.css'");
  expect(calculator).toContain("import './aggregate.css'");
});

test('standalone aggregate calculator renders when its route is opened directly', async ({ page }) => {
  await page.goto('/aggregate-calculator', { waitUntil: 'domcontentloaded' });

  await expect(page).toHaveTitle(/EDUKEN CONSULT/i);
  await expect(page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' })).toBeVisible();

  await page.goto('/aggregate-calculator/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'EDUKEN Aggregate Calculator' })).toBeVisible();
});
