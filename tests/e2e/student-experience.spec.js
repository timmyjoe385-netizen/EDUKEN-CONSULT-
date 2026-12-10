import { test, expect } from '@playwright/test';

const fixture = { opportunities: [], admissions: [], updates: [], faqs: [], services: [] };

async function mockPublicContent(page) {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }),
  );
}

test('first-time student can complete the tour and open the JAMB e-PIN guide on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => window.localStorage.removeItem('eduken-student-experience-tour-v1'));
  await mockPublicContent(page);
  await page.goto('/');

  const helpButton = page.getByRole('button', { name: 'Open EDUKEN Student Assistant' });
  await expect(helpButton).toBeVisible();
  await helpButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 7000 });
  await expect(dialog).toContainText('Welcome. Let’s make EDUKEN easy to use.');
  await dialog.getByRole('button', { name: /Take the quick tour/ }).click();

  await expect(dialog).toContainText('Your EDUKEN homepage');
  await dialog.getByRole('button', { name: /^Next/ }).click();
  await expect(dialog).toContainText('Find the service you need');
  await dialog.getByRole('button', { name: /^Next/ }).click();
  await expect(dialog).toContainText('Your My EDUKEN workspace');
  await dialog.getByRole('button', { name: /^Next/ }).click();
  await expect(dialog).toContainText('Learn and discover opportunities');
  await dialog.getByRole('button', { name: /Finish tour/ }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Open EDUKEN Student Assistant' }).click();
  await expect(dialog).toContainText('What would you like to do?');
  await dialog.getByRole('button', { name: /Purchase a JAMB e-PIN/ }).click();
  await expect(dialog).toContainText('Request a JAMB e-PIN');
  await expect(dialog).toContainText('If the e-PIN option is marked unavailable');
  await expect(dialog).toContainText('Never share your NIN, password, OTP or bank-card details');
  await dialog.getByRole('link', { name: 'Open JAMB Services' }).click();
  await expect(page).toHaveURL(/\/services$/);
  const helpButton = page.getByRole('button', { name: 'Open EDUKEN Student Assistant' });
  await expect(helpButton).toBeVisible();
  const helpBox = await helpButton.boundingBox();
  const bottomNavBox = await page.locator('.mobile-bottom-nav').boundingBox();
  expect(helpBox).not.toBeNull();
  expect(bottomNavBox).not.toBeNull();
  expect(helpBox.y + helpBox.height).toBeLessThan(bottomNavBox.y);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  const mobileNavigation = page.getByRole('navigation', { name: 'Mobile main navigation' });
  await mobileNavigation.getByRole('link', { name: /Student Help/ }).click();
  await expect(page.getByRole('dialog')).toContainText('What would you like to do?');
  await page.getByRole('button', { name: 'Close student guide' }).click();
});

test('student assistant explains how to find account-scoped service request history', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => window.localStorage.setItem('eduken-student-experience-tour-v1', '1'));
  await mockPublicContent(page);
  await page.goto('/');

  await page.getByRole('button', { name: 'Open EDUKEN Student Assistant' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Create or access my account/ }).click();
  await expect(dialog).toContainText('Choose Continue with Google');
  await expect(dialog).toContainText('Never send your Google password');
  await dialog.getByRole('button', { name: /All help topics/ }).click();
  await dialog.getByRole('button', { name: /Track my service request/ }).click();
  await expect(dialog).toContainText('Sign in with the same Google account');
  await expect(dialog).toContainText('find the Service Requests area');
  await expect(dialog).toContainText('A submitted request is not proof of payment or completed service');
  await dialog.getByRole('link', { name: 'Open My EDUKEN' }).click();
  await expect(page).toHaveURL(/\/my-eduken$/);
});

test('direct service-page visitors are not interrupted by the first-visit tour', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => window.localStorage.removeItem('eduken-student-experience-tour-v1'));
  await mockPublicContent(page);
  await page.goto('/services');
  await page.waitForTimeout(1700);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open EDUKEN Student Assistant' })).toBeVisible();
});
