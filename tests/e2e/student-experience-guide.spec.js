import { test, expect } from '@playwright/test';

test('Student Assistant opens, guides a website tour and explains JAMB e-PIN requests', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const launcher = page.locator('.eduken-guide-launcher');
  await expect(launcher).toBeVisible();

  await launcher.click();
  const dialog = page.getByRole('dialog', { name: 'Student Assistant' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Let’s get you to the right place.');

  await dialog.getByRole('button', { name: /Take a 60-second website tour/i }).click();
  await expect(dialog).toContainText('YOUR QUICK WEBSITE TOUR · 1 OF 4');
  await expect(dialog).toContainText('Start from the homepage');
  await dialog.getByRole('button', { name: /^Next/i }).click();
  await expect(dialog).toContainText('Choose the service you need');
  await dialog.getByRole('button', { name: /Back to Student Assistant/i }).click();

  const helpSearch = dialog.locator('.eduken-guide-search input');
  await expect(helpSearch).toBeVisible();
  await helpSearch.fill('JAMB e-PIN');
  const epinGuide = dialog.getByRole('button', { name: /Purchase a JAMB e-PIN/i });
  await expect(epinGuide).toBeVisible();
  await epinGuide.click();

  await expect(dialog).toContainText(/candidate’s full name exactly as registered with JAMB/i);
  await expect(dialog).toContainText('JAMB profile code');
  await expect(dialog).toContainText('Never enter your NIN, password, OTP, or bank-card details');
  await expect(dialog.getByRole('link', { name: /Open JAMB Services/i })).toHaveAttribute('href', '/services#available-services');

  await dialog.getByRole('button', { name: /All help topics/i }).click();
  await helpSearch.fill('scholarship');
  await expect(dialog.getByRole('link', { name: /Scholarships & Grants/i })).toBeVisible();
  await expect(dialog.getByRole('link', { name: /Scholarships & Grants/i })).toHaveAttribute('href', '/scholarships');
  await helpSearch.fill('CBT');
  await expect(dialog.getByRole('link', { name: /CBT Practice/i })).toBeVisible();
  await expect(dialog.getByRole('link', { name: /CBT Practice/i })).toHaveAttribute('href', '/cbt');
  await helpSearch.fill('FAQ');
  await expect(dialog.getByRole('link', { name: /Frequently Asked Questions/i })).toHaveAttribute('href', '/#faq');
});
