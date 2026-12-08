import { test, expect } from '@playwright/test';

const fixture = {
  opportunities: [
    { id: 'job-listing', title: 'Sample Warehouse Officer Job', category: 'Jobs & Careers', description: 'A genuine job listing.', deadline: '2099-12-31', is_published: true },
    { id: 'scholarship-listing', title: 'Sample Student Scholarship', category: 'Scholarships', description: 'A genuine funding opportunity.', deadline: '2099-12-31', is_published: true },
    { id: 'admission-notice', title: 'Sample University Admission List', category: 'Admission', description: 'An admission notice.', deadline: '2099-12-31', is_published: true },
    { id: 'press-release', title: 'Sample University Press Release', category: 'Press Release', description: 'A press release about recruitment.', deadline: '2099-12-31', is_published: true },
    { id: 'news-roundup', title: 'Campus Roundup Mentions Scholarships', category: 'Update', description: 'General campus news.', deadline: '2099-12-31', is_published: true },
  ],
  admissions: [{
    id: 'bad-admission-link',
    school: 'Example University',
    type: 'Admission',
    details: 'Admission notice with a malformed source URL.',
    link: 'www. Example. Com',
    is_published: true,
  }],
  updates: [
    { id: 'school-update', title: 'University registration notice', category: 'School Updates', body: 'A university notice.', date: '8 December 2026', is_published: true },
    { id: 'education-update', title: 'Education policy announcement', category: 'Educational News', body: 'A national education announcement.', date: '8 December 2026', is_published: true },
  ],
  faqs: [],
  services: [],
};

async function mockPublicContent(page) {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }),
  );
}

test('school updates and educational news pages respect the stored category instead of overlapping keywords', async ({ page }) => {
  await mockPublicContent(page);

  await page.goto('/education-news');
  await expect(page.getByRole('heading', { name: 'Education policy announcement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'University registration notice' })).toHaveCount(0);

  await page.goto('/school-updates');
  await expect(page.getByRole('heading', { name: 'University registration notice' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Education policy announcement' })).toHaveCount(0);
});

test('malformed admission source URL is not exposed as a broken same-site link', async ({ page }) => {
  await mockPublicContent(page);
  await page.goto('/admissions');
  await expect(page.getByRole('heading', { name: 'Example University' })).toBeVisible();
  await expect(page.getByText(/No valid official link is available/)).toBeVisible();
  await expect(page.locator('.admission-card a')).toHaveCount(0);
});

test('newsroom category filter uses the record category and does not match incidental body words', async ({ page }) => {
  await mockPublicContent(page);
  await page.goto('/newsroom');
  await page.getByRole('button', { name: 'Educational News', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Education policy announcement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'University registration notice' })).toHaveCount(0);
});


test('opportunities hub excludes admission notices, press releases and general news', async ({ page }) => {
  await mockPublicContent(page);
  await page.goto('/opportunities');

  await expect(page.getByRole('heading', { name: 'Sample Warehouse Officer Job' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sample Student Scholarship' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sample University Admission List' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sample University Press Release' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Campus Roundup Mentions Scholarships' })).toHaveCount(0);
});
