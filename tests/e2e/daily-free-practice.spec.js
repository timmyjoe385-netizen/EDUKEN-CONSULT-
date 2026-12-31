import { test, expect } from '@playwright/test';

const attemptRows = (prefix, subject, count) => Array.from({ length: count }, (_, index) => ({
  id: prefix + '-' + (index + 1),
  subject,
  prompt: 'Daily question ' + (index + 1) + '?',
  options: ['A', 'B', 'C', 'D'],
}));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'daily-practice-playwright-session',
      refresh_token: 'daily-practice-playwright-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: 'daily-practice-playwright-student',
        is_anonymous: false,
        email: 'daily-practice@example.test',
        app_metadata: { provider: 'google' },
        identities: [{ provider: 'google' }],
      },
    }));
  });
  await page.route('**/api/cbt/student-profile', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ profile: { username: 'DailyPracticeStudent', created_at: '2026-12-27T00:00:00.000Z' } }),
  }));
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: Array.from({ length: 40 }, (_, index) => ({
      id: 'daily-bank-' + index,
      subject: 'Use of English',
      question_text: 'Published question ' + index + '?',
      options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    })) }),
  }));
  await page.route('**/api/cbt/attempts', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: [] }),
  }));
});

test('Daily Practice is fixed at 20 and Daily Challenge at 30 separately from standard 40/50-question practice', async ({ page }) => {
  let startPayload;
  await page.route('**/api/cbt/start*', async route => {
    startPayload = route.request().postDataJSON();
    const count = startPayload.questionCount;
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attemptToken: 'c'.repeat(64),
        durationSeconds: count * 40,
        questions: attemptRows('daily-practice', startPayload.subject, count),
      }),
    });
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const regularCount = page.locator('#cbt-practice-count');
  await expect(regularCount.locator('option')).toHaveCount(2);
  await expect(regularCount).toHaveValue('40');
  await expect(page.locator('.cbt-daily-practice')).toContainText('20 questions');

  await page.getByRole('button', { name: /Start Daily Practice/i }).click();
  await expect(page.getByText('Question 1 of 20')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'practice', activityType: 'daily', questionCount: 20, subject: 'Use of English' });

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Exit/i }).click();
  await page.getByRole('button', { name: /Start Daily Challenge.*30 questions/i }).click();
  await expect(page.getByText('Question 1 of 30')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'practice', activityType: 'daily', questionCount: 30, subject: 'Use of English' });
});
