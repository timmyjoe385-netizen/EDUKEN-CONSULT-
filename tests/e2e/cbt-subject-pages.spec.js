import { test, expect } from '@playwright/test';

const subjects = [
  { slug: 'use-of-english', name: 'Use of English', title: 'JAMB Use of English CBT Practice | EDUKEN CONSULT' },
  { slug: 'mathematics', name: 'Mathematics', title: 'JAMB Mathematics CBT Practice | EDUKEN CONSULT' },
  { slug: 'biology', name: 'Biology', title: 'JAMB Biology CBT Practice | EDUKEN CONSULT' },
  { slug: 'chemistry', name: 'Chemistry', title: 'JAMB Chemistry CBT Practice | EDUKEN CONSULT' },
  { slug: 'physics', name: 'Physics', title: 'JAMB Physics CBT Practice | EDUKEN CONSULT' },
  { slug: 'economics', name: 'Economics', title: 'JAMB Economics CBT Practice | EDUKEN CONSULT' },
  { slug: 'government', name: 'Government', title: 'JAMB Government CBT Practice | EDUKEN CONSULT' },
  { slug: 'literature-in-english', name: 'Literature in English', title: 'JAMB Literature in English CBT Practice | EDUKEN CONSULT' },
  { slug: 'christian-religious-studies', name: 'Christian Religious Studies (CRS)', title: 'JAMB CRS CBT Practice | EDUKEN CONSULT' },
  { slug: 'commerce', name: 'Commerce', title: 'JAMB Commerce CBT Practice | EDUKEN CONSULT' },
  { slug: 'principles-of-accounts', name: 'Principles of Accounts', title: 'JAMB Principles of Accounts CBT Practice | EDUKEN CONSULT' },
];

for (const subject of subjects) {
  test(`${subject.name} guide has unique SEO metadata, topics and practice links`, async ({ page }) => {
    await page.goto(`/cbt/${subject.slug}`, { waitUntil: 'domcontentloaded' });

    const canonicalUrl = new URL(`/cbt/${subject.slug}`, page.url()).toString();
    await expect(page).toHaveTitle(subject.title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonicalUrl);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', subject.title);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonicalUrl);
    await expect(page.getByRole('heading', { level: 1, name: `JAMB ${subject.name} CBT Practice` })).toBeVisible();
    expect(await page.locator('.cbt-subject-topic-list li').count()).toBeGreaterThanOrEqual(6);
    await expect(page.locator('.cbt-subject-related-grid a')).toHaveCount(10);
    await expect(page.locator('#eduken-page-schema')).toHaveCount(1);
    await expect(page.locator('#eduken-cbt-subject-faq-schema')).toHaveCount(1);
    await expect(page.locator('#eduken-cbt-subject-breadcrumb-schema')).toHaveCount(1);
    await expect(page.getByRole('link', { name: "JAMB's IBASS portal" })).toHaveAttribute('href', 'https://ibass.jamb.gov.ng/');

    const practiceHref = await page.locator('.cbt-subject-actions .cbt-subject-primary').getAttribute('href');
    expect(new URL(practiceHref, page.url()).searchParams.get('subject')).toBe(
      subject.name === 'Christian Religious Studies (CRS)' ? 'Christian Religious Studies' : subject.name,
    );
  });
}

test('subject practice link preselects the requested subject in CBT', async ({ page }) => {
  await page.goto('/cbt?subject=Biology', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cbt-subject-select')).toHaveValue('Biology');
});

test('CBT practice hub links to all eleven subject guides', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.cbt-subject-directory-grid a')).toHaveCount(11);
});

test('public sitemap includes every subject-specific CBT guide', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const response = await page.request.get(new URL('/sitemap.xml', page.url()).toString());
  expect(response.ok()).toBeTruthy();
  const sitemap = await response.text();
  for (const subject of subjects) expect(sitemap).toContain(`/cbt/${subject.slug}`);
});
