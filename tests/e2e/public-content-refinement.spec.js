import { test, expect } from '@playwright/test';

const publicContent = '**/functions/v1/eduken-api/public-content';
const baseContent = { opportunities: [], admissions: [], updates: [], faqs: [], services: [] };

async function mockPublicContent(page, data) {
  await page.route(publicContent, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ...baseContent, ...data }),
  }));
}

test('scholarship category does not misclassify unrelated campus or JAMB news', async ({ page }) => {
  await mockPublicContent(page, {
    updates: [
      { id: 'campus-pulse', title: 'UNILORIN Campus Pulse: Weekly Headlines', category: 'Update', content: 'A campus roundup mentioning scholarship opportunities in passing.', is_published: true, created_at: '2026-12-01T10:00:00Z' },
      { id: 'jamb-news', title: 'JAMB Activates 2027 UTME Pre-registration', category: 'Educational News', content: 'Important JAMB dates for candidates.', is_published: true, created_at: '2026-12-02T10:00:00Z' },
      { id: 'scholarship-update', title: 'Undergraduate Scholarship Applications Open', category: 'Scholarships', content: 'A scholarship notice for eligible students.', is_published: true, created_at: '2026-12-03T10:00:00Z' },
    ],
    opportunities: [
      { id: 'scholarship-opportunity', title: 'National Undergraduate Award', category: 'Scholarships & Fellowships', description: 'Funding for eligible students.', deadline: '2027-01-15', is_published: true },
      { id: 'press-release', title: 'Press release mentions a scholarship', category: 'Press Release', description: 'Not an opportunity listing.', deadline: '2027-01-15', is_published: true },
    ],
  });
  await page.goto('/scholarships');
  await expect(page.getByRole('heading', { name: 'Undergraduate Scholarship Applications Open' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'National Undergraduate Award' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /UNILORIN Campus Pulse/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /JAMB Activates/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Press release mentions/ })).toHaveCount(0);
});

test('school updates exclude general JAMB news and retain institution notices', async ({ page }) => {
  await mockPublicContent(page, {
    updates: [
      { id: 'esut-notice', title: 'ESUT Declares Lecture-Free Week for Year One Students', category: 'School Updates', content: 'Institutional notice for students.', is_published: true, created_at: '2026-11-27T04:11:53Z' },
      { id: 'jamb-news', title: 'JAMB Activates 2027 UTME Pre-registration', category: 'Educational News', content: 'JAMB registration information.', is_published: true, created_at: '2026-12-02T10:00:00Z' },
    ],
  });
  await page.goto('/school-updates');
  await expect(page.getByRole('heading', { name: /ESUT Declares Lecture-Free Week/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /JAMB Activates/ })).toHaveCount(0);
});

test('expired admissions move to a reference archive and malformed source URLs are not linked', async ({ page }) => {
  await mockPublicContent(page, {
    admissions: [
      { id: 'open-admission', title: 'FUOYE Screening Applications', school: 'Federal University Oye-Ekiti', programme: 'All eligible programmes', category: 'Admission', deadline: '2027-01-15', application_url: 'https://fuoye.edu.ng/', is_published: true },
      { id: 'past-admission', title: 'UCH School of Nursing Post-UTME Results', school: 'UCH School of Nursing', programme: 'Nursing', category: 'Admission', deadline: '2026-10-15', official_source: 'www. Uch. Com', description: 'Past screening result notice.', is_published: true },
    ],
  });
  await page.goto('/admissions');
  await expect(page.getByRole('heading', { name: 'Federal University Oye-Ekiti' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Past admission notices' })).toBeVisible();
  const archive = page.locator('.admissions-archive');
  await expect(archive.getByRole('heading', { name: 'UCH School of Nursing' })).toBeVisible();
  await expect(archive.getByText('Past deadline')).toBeVisible();
  await expect(archive.locator('a[href*="Uch"]')).toHaveCount(0);
  await expect(archive.getByText('Original link not available.')).toBeVisible();
});

test('paid JAMB e-PIN services use a purchase-specific action label', async ({ page }) => {
  await mockPublicContent(page, {
    services: [
      { id: 'epin-utme', name: 'JAMB e-PIN (UTME Without Mock)', category: 'JAMB Services', price: 7700, is_available: true, is_catalog_item: true, is_published: true, requirements: 'Candidate full name and JAMB profile code.' },
    ],
  });
  await page.goto('/services');
  await expect(page.getByRole('button', { name: 'Start e-PIN order' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request this service' })).toHaveCount(0);
});

test('homepage does not repeat the featured opportunity in its general opportunity list', async ({ page }) => {
  await mockPublicContent(page, {
    opportunities: [
      { id: 'featured-one', title: 'Featured Graduate Role', category: 'Jobs', description: 'Featured role.', deadline: '2027-01-15', featured: true, is_published: true },
      { id: 'regular-one', title: 'Additional Internship', category: 'Internship', description: 'Another opportunity.', deadline: '2027-01-20', featured: false, is_published: true },
    ],
  });
  await page.goto('/');
  await expect(page.locator('.spotlight-card').filter({ has: page.getByRole('heading', { name: 'Featured Graduate Role' }) })).toHaveCount(1);
  await expect(page.locator('.opp-card').filter({ has: page.getByRole('heading', { name: 'Featured Graduate Role' }) })).toHaveCount(0);
  await expect(page.locator('.opp-card').filter({ has: page.getByRole('heading', { name: 'Additional Internship' }) })).toHaveCount(1);
});

test('robots and sitemap are served as their own public files', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBeTruthy();
  expect(await robots.text()).toContain('Sitemap: https://eduken-consult.timmyjoe385.workers.dev/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBeTruthy();
  expect(sitemap.headers()['content-type']).toMatch(/(?:application|text)\/xml/);
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).toContain('<loc>https://eduken-consult.timmyjoe385.workers.dev/opportunities</loc>');
  expect(sitemapBody).toContain('<loc>https://eduken-consult.timmyjoe385.workers.dev/faqs</loc>');
});

test('published opportunity detail pages open directly with article-specific metadata', async ({ page }) => {
  await mockPublicContent(page, {
    opportunities: [
      {
        id: 'direct-route-scholarship',
        slug: 'national-undergraduate-award',
        title: 'National Undergraduate Scholarship Award',
        category: 'Scholarships',
        description: 'Funding support for eligible Nigerian undergraduate students with a clear application process.',
        eligibility: 'Currently enrolled undergraduates.',
        deadline: '2027-03-31',
        application_url: 'https://example.org/apply',
        is_published: true,
      },
    ],
  });
  await page.goto('/opportunities/national-undergraduate-award');
  await expect(page.locator('.article-page h1', { hasText: 'National Undergraduate Scholarship Award' })).toBeVisible();
  await expect(page).toHaveTitle(/National Undergraduate Scholarship Award \| EDUKEN CONSULT/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/opportunities\/national-undergraduate-award$/);
});

test('admission and education update detail pages open directly', async ({ page }) => {
  await mockPublicContent(page, {
    admissions: [
      {
        id: 'fuoye-screening-2027',
        school: 'Federal University of Oye-Ekiti',
        course: 'Post-UTME Screening',
        type: 'Admission Screening',
        details: 'The university has published screening information for eligible candidates. Applicants should review the official requirements before applying.',
        deadline: '2027-08-30',
        link: 'https://example.org/admissions',
        is_published: true,
      },
    ],
    updates: [
      {
        id: 'jamb-registration-guidance-2027',
        slug: 'jamb-registration-guidance-2027',
        title: 'JAMB 2027 Registration Guidance for Candidates',
        category: 'JAMB News',
        body: 'Candidates should confirm registration requirements and official announcements before completing their registration.',
        sourceUrl: 'https://example.org/jamb',
        is_published: true,
      },
    ],
  });

  await page.goto('/admissions/fuoye-screening-2027');
  await expect(page.locator('.article-page h1', { hasText: 'Federal University of Oye-Ekiti' })).toBeVisible();
  await expect(page).toHaveTitle(/Federal University of Oye-Ekiti \| EDUKEN CONSULT/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/admissions\/fuoye-screening-2027$/);

  await page.goto('/jamb-news/jamb-registration-guidance-2027');
  await expect(page.locator('.article-page h1', { hasText: 'JAMB 2027 Registration Guidance for Candidates' })).toBeVisible();
  await expect(page).toHaveTitle(/JAMB 2027 Registration Guidance for Candidates \| EDUKEN CONSULT/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/jamb-news\/jamb-registration-guidance-2027$/);
});

test('scholarships page hides generic seeded placeholders but keeps real published listings', async ({ page }) => {
  await mockPublicContent(page, {
    opportunities: [
      {
        id: 'legacy-scholarship-placeholder',
        title: 'Scholarship opportunities',
        category: 'Scholarships',
        description: 'Browse funding opportunities when published.',
        is_published: true,
      },
      {
        id: 'real-scholarship-listing',
        title: 'National Undergraduate Scholarship Award',
        category: 'Scholarships',
        description: 'Funding support for eligible undergraduate students.',
        eligibility: 'Currently enrolled undergraduates.',
        deadline: '2027-03-31',
        application_url: 'https://example.org/apply',
        is_published: true,
      },
    ],
  });
  await page.goto('/scholarships');
  await expect(page.getByRole('heading', { name: 'National Undergraduate Scholarship Award' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Scholarship opportunities', exact: true })).toHaveCount(0);
  await expect(page.getByText('Browse funding opportunities when published.')).toHaveCount(0);
});
