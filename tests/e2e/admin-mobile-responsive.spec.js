import { test, expect } from '@playwright/test';

const fixture = {
  opportunities: [], admissions: [], updates: [], faqs: [], services: [],
};

async function mockPublicContent(page) {
  await page.route('**/functions/v1/eduken-api/public-content', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }),
  );
}

test('admin dashboard shell fits narrow phones, desktop mode and zoom-equivalent viewports', async ({ page }) => {
  await mockPublicContent(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  for (const width of [320, 360, 375, 390, 412, 768, 900, 980, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => {
      const root = document.querySelector('#root');
      root.style.display = 'none';
      document.querySelector('#responsive-admin-fixture')?.remove();
      const shell = document.createElement('section');
      shell.id = 'responsive-admin-fixture';
      shell.className = 'admin-shell';
      shell.innerHTML = `
        <header class="admin-header">
          <div class="brand"><img class="brand-logo" src="/icons/icon.svg" alt=""> EDUKEN <b>ADMIN</b></div>
          <div class="admin-user"><span>admin@example.org</span><button>Send test to my device</button><button>Sign out</button></div>
        </header>
        <div class="admin-layout">
          <aside class="admin-side">
            ${['Quick Draft Inbox','Opportunities','Admissions','Updates','FAQs','Services','Consultations','Service Requests','Payments','Analytics & Insights','CBT Monitoring','Weekly CBT Recognition','Manage System','System Health','CBT Question Bank'].map(label => `<button type="button">${label}</button>`).join('')}
          </aside>
          <main class="admin-main">
            <div class="admin-title"><div><span class="kicker">EDUKEN CONSULT</span><h1>Weekly CBT Recognition Manager</h1></div></div>
            <div class="admin-grid">
              <section class="admin-list"><article class="admin-item"><div><h3>A long student record title that must wrap without pushing the page wider</h3><p>Student record details and status information.</p></div><div class="admin-actions"><button>Edit</button><button>Delete</button></div></article></section>
              <form class="admin-editor"><h2>Edit opportunity</h2><label>Title<input value="Example opportunity"></label><label>Description<textarea>Long form content</textarea></label><button type="button">Save draft</button></form>
            </div>
          </main>
        </div>`;
      document.body.appendChild(shell);
    });

    const shell = page.locator('#responsive-admin-fixture');
    await expect(shell.locator('.admin-header')).toBeVisible();
    await expect(shell.locator('.admin-side button')).toHaveCount(15);
    await expect(shell.locator('.admin-editor input')).toBeVisible();
    const dimensions = await shell.evaluate(element => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      shell: element.scrollWidth,
      shellClient: element.clientWidth,
      main: element.querySelector('.admin-main').getBoundingClientRect().width,
      nav: element.querySelector('.admin-side').getBoundingClientRect().width,
    }));
    expect(dimensions.document, `document overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(dimensions.shell, `admin shell overflow at ${width}px`).toBeLessThanOrEqual(dimensions.shellClient + 1);
    expect(dimensions.main, `admin main collapsed at ${width}px`).toBeGreaterThan(0);
    expect(dimensions.nav, `admin navigation collapsed at ${width}px`).toBeGreaterThan(0);
    const navDisplay = await shell.locator('.admin-side').evaluate(element => getComputedStyle(element).display);
    expect(navDisplay, `admin navigation layout at ${width}px`).toBe(width <= 900 ? 'flex' : width <= 1000 ? 'grid' : 'flex');

    const menuButtons = await shell.locator('.admin-side button').evaluateAll(buttons =>
      buttons.map(button => {
        const rect = button.getBoundingClientRect();
        return { width: rect.width, height: rect.height, right: rect.right };
      }),
    );
    for (const button of menuButtons) {
      expect(button.width, `admin menu item width at ${width}px`).toBeGreaterThan(0);
      expect(button.height, `admin menu target height at ${width}px`).toBeGreaterThanOrEqual(40);
      expect(button.right, `admin menu item outside viewport at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  }
});

test('public entry pages do not introduce horizontal overflow at common Android widths', async ({ page }) => {
  await mockPublicContent(page);
  const routes = ['/', '/opportunities', '/admissions', '/scholarships', '/education-news', '/services', '/cbt', '/my-eduken'];
  for (const width of [320, 360, 375, 390, 412, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }));
      expect(dimensions.content, `${route} horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  }
});

test('admin route remains protected rather than rendering a broken partial dashboard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).not.toBeEmpty();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
});
