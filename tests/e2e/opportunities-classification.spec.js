import { test, expect } from '@playwright/test';

test('opportunities hub classifies mixed records and excludes non-opportunity content', async ({ page }) => {
  const deadline = new Date(Date.now() + 45 * 864e5).toISOString();
  const record = (id, title, category, extra = {}) => ({
    id, title, category, description: 'A test listing with a future deadline.',
    deadline, is_published: true, ...extra,
  });

  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [
          record('mix-scholarship', 'Undergraduate Award', 'Scholarships'),
          record('mix-grant', 'Community Support Fund', 'Grant'),
          record('mix-job', 'Graduate Trainee Role', 'Jobs'),
          record('mix-remote', 'Remote Analyst Position', 'Jobs'),
          record('mix-internship', 'Summer Placement', 'Internship'),
          record('mix-fellowship', 'Research Fellowship', 'Fellowship'),
          record('mix-competition', 'Innovation Challenge', 'Competition'),
          record('mix-inferred', 'National Scholarship Award', ''),
          record('mix-admission', 'Admission notice mentioning job opportunities', 'Admission'),
          record('mix-press', 'Press release about a scholarship and jobs', 'Press Release'),
          record('mix-update', 'Update: internship applications discussed', 'Update'),
          record('mix-news', 'Scholarship and job announcement', 'Educational News'),
          record('mix-unclassified', 'Student support announcement', ''),
          record('mix-placeholder', 'Scholarship opportunities', 'Scholarships', {
            description: 'Browse funding opportunities when published.',
            deadline: null,
            application_url: null,
          }),
        ],
        admissions: [], updates: [], faqs: [], services: [],
      }),
    }),
  );

  await page.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  const cards = page.locator('.opp-card');
  await expect(cards).toHaveCount(8);
  for (const title of [
    'Undergraduate Award', 'Community Support Fund', 'Graduate Trainee Role',
    'Remote Analyst Position', 'Summer Placement', 'Research Fellowship',
    'Innovation Challenge', 'National Scholarship Award',
  ]) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }
  for (const title of [
    'Admission notice mentioning job opportunities',
    'Press release about a scholarship and jobs',
    'Update: internship applications discussed',
    'Scholarship and job announcement',
    'Student support announcement',
    'Scholarship opportunities',
  ]) {
    await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
  }

  const filters = page.getByRole('group', { name: 'Opportunity categories' });
  await filters.getByRole('button', { name: 'All' }).click();
  await expect(cards).toHaveCount(8);
  await filters.getByRole('button', { name: 'Job', exact: true }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Graduate Trainee Role' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Remote Analyst Position' })).toBeVisible();
  await filters.getByRole('button', { name: 'Remote', exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Remote Analyst Position' })).toBeVisible();
  await filters.getByRole('button', { name: 'Scholarship', exact: true }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Undergraduate Award' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'National Scholarship Award' })).toBeVisible();
});

test('opportunities hub preserves publication and expired-deadline exclusions', async ({ page }) => {
  const future = new Date(Date.now() + 45 * 864e5).toISOString();
  const past = new Date(Date.now() - 2 * 864e5).toISOString();
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        opportunities: [
          { id: 'visible-open', title: 'Open Scholarship Fixture', category: 'Scholarship', deadline: future, is_published: true },
          { id: 'hidden-draft', title: 'Draft Scholarship Fixture', category: 'Scholarship', deadline: future, is_published: false },
          { id: 'hidden-expired', title: 'Expired Scholarship Fixture', category: 'Scholarship', deadline: past, is_published: true },
        ],
        admissions: [], updates: [], faqs: [], services: [],
      }),
    }),
  );

  await page.goto('/opportunities', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.opp-card')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Open Scholarship Fixture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Draft Scholarship Fixture' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Expired Scholarship Fixture' })).toHaveCount(0);
});
