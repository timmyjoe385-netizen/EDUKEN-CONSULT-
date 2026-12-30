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
  const robotsBody = await robots.text();
  expect(robotsBody).toContain('Disallow: /admin');
  expect(robotsBody).toContain('Disallow: /my-eduken');
  expect(robotsBody).toContain('Disallow: /make-payments');
  expect(robotsBody).toContain('Sitemap: https://eduken-consult.timmyjoe385.workers.dev/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBeTruthy();
  expect(sitemap.headers()['content-type']).toMatch(/(?:application|text)\/xml/);
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).toContain('<loc>https://eduken-consult.timmyjoe385.workers.dev/opportunities</loc>');
  expect(sitemapBody).toContain('<loc>https://eduken-consult.timmyjoe385.workers.dev/faqs</loc>');
  expect(sitemapBody).toContain('<loc>https://eduken-consult.timmyjoe385.workers.dev/guides-resources</loc>');
});



test('Guides & Resources has its own searchable page identity', async ({ page }) => {
  await page.goto('/guides-resources');
  await expect(page).toHaveTitle('Guides & Resources | EDUKEN CONSULT');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/guides-resources$/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Find practical education guides, useful links and student resources for admissions, opportunities, JAMB services and learning.');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Guides & Resources | EDUKEN CONSULT');
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', 'Guides & Resources | EDUKEN CONSULT');
});

test('FAQ sitemap route renders its own published questions instead of the homepage', async ({ page }) => {
  await mockPublicContent(page, {
    faqs: [
      { id: 'faq-general', question: 'What does EDUKEN CONSULT do?', answer: 'EDUKEN provides educational updates, admissions information and practical student guidance.', category: 'General', is_published: true },
      { id: 'faq-admissions', question: 'How can I find admission updates?', answer: 'Browse the Admission Hub and confirm requirements with the institution.', category: 'Admissions', is_published: true },
      { id: 'faq-draft', question: 'Draft-only question?', answer: 'This answer is not public.', category: 'General', is_published: false },
    ],
  });
  await page.goto('/faqs');
  await expect(page).toHaveTitle(/Frequently Asked Questions \| EDUKEN CONSULT/);
  await expect(page.getByRole('heading', { name: 'Frequently asked questions.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome to EDUKEN CONSULT.' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'What does EDUKEN CONSULT do?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Draft-only question?' })).toHaveCount(0);
  await page.getByRole('button', { name: 'What does EDUKEN CONSULT do?' }).click();
  await expect(page.getByText('EDUKEN provides educational updates, admissions information and practical student guidance.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore admissions' })).toHaveAttribute('href', '/admissions');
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
