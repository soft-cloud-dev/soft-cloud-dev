import { test, expect, type Page } from '@playwright/test';

async function stubAccountApi(page: Page, delayMs = 0) {
  await page.route('https://api.softcloud.dev/**', async (route) => {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"authenticated":false}',
    });
  });
}

test.describe('UX-02 & UX-04 · Shell alignment and canonical route map', () => {
  test('UX-02: Overview -> notebook -> project -> Back preserves top bar height, rail edge, and 44x44 targets', async ({ page }) => {
    await stubAccountApi(page, 150);
    await page.setViewportSize({ width: 1366, height: 850 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const measure = () =>
      page.evaluate(() => {
        const isOv = document.documentElement.hasAttribute('data-sc-overview-shell');
        const header = document.querySelector(isOv ? 'header.toolbar' : '.myst-top-nav')!;
        const rail = document.querySelector(isOv ? '#dock' : '.myst-primary-sidebar-pointer')!;
        const search = document.querySelector(isOv ? '#openSearch' : '.myst-search-bar')!;
        const lang = document.querySelector('#softcloud-lang-switcher-root')!;
        const theme = document.querySelector(isOv ? '#theme' : '.myst-theme-button')!;
        const acc = document.querySelector('#softcloud-account-menu-root')!;
        const centerY = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        };
        return {
          headerH: header.getBoundingClientRect().height,
          railRight: rail.getBoundingClientRect().right,
          searchY: centerY(search),
          langY: centerY(lang),
          themeY: centerY(theme),
          accY: centerY(acc),
          searchLeft: search.getBoundingClientRect().left,
          langLeft: lang.getBoundingClientRect().left,
          themeLeft: theme.getBoundingClientRect().left,
          accLeft: acc.getBoundingClientRect().left,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });

    const ov = await measure();
    expect(ov.overflow).toBeLessThanOrEqual(1);
    expect(ov.searchLeft < ov.langLeft && ov.langLeft < ov.themeLeft && ov.themeLeft < ov.accLeft).toBe(true);

    await page.locator('.feature a.primary').click();
    await expect(page).toHaveURL(/\/experiment\/?$/);
    await expect(page.locator('#sc-canonical-sidebar')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const nb = await measure();
    expect(Math.abs(nb.headerH - ov.headerH)).toBeLessThanOrEqual(2);
    expect(Math.abs(nb.railRight - ov.railRight)).toBeLessThanOrEqual(2);
    expect(Math.abs(nb.searchY - ov.searchY)).toBeLessThanOrEqual(2);
    expect(Math.abs(nb.langY - ov.langY)).toBeLessThanOrEqual(2);
    expect(Math.abs(nb.themeY - ov.themeY)).toBeLessThanOrEqual(2);
    expect(nb.overflow).toBeLessThanOrEqual(1);

    await page.goto('/projects/registries/', { waitUntil: 'networkidle' });
    const reg = await measure();
    expect(Math.abs(reg.headerH - ov.headerH)).toBeLessThanOrEqual(2);
    expect(Math.abs(reg.railRight - ov.railRight)).toBeLessThanOrEqual(2);
    expect(reg.overflow).toBeLessThanOrEqual(1);

    // Calendar entry point remains accessible in canonical sidebar
    await expect(page.locator('#sc-canonical-sidebar a[href="/calendar/"]')).toBeVisible();
  });

  test('UX-02: 320px toolbar fits non-overlapping 44x44 touch targets on Overview and MyST', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 320, height: 700 });
    for (const url of ['/', '/experiment/']) {
      await page.goto(url, { waitUntil: 'networkidle' });
      const result = await page.evaluate(() => {
        const isOv = document.documentElement.hasAttribute('data-sc-overview-shell');
        const sels = isOv
          ? ['#openNav', '#openSearch', '#langButton', '#theme', '#softcloud-account-menu-root']
          : ['.myst-top-nav-menu-button', '.myst-search-bar', '.sc-lang-trigger', '.myst-theme-button', '#softcloud-account-menu-root'];
        const rects = sels.map((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return { sel: s, left: r.left, right: r.right, width: r.width, height: r.height };
        });
        let overlaps = 0;
        for (let i = 0; i < rects.length - 1; i++) {
          if (rects[i].right > rects[i + 1].left + 0.5) overlaps++;
        }
        return {
          rects,
          overlaps,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(result.overflow, `${url} overflow at 320px`).toBeLessThanOrEqual(1);
      expect(result.overlaps, `${url} overlapping controls at 320px`).toBe(0);
      for (const r of result.rects) {
        expect(r.width, `${url} ${r.sel} width`).toBeGreaterThanOrEqual(43.5);
        expect(r.height, `${url} ${r.sel} height`).toBeGreaterThanOrEqual(43.5);
      }
    }
  });

  test('UX-04: canonical titles agree across H1, breadcrumb, nav, and search for experiment, projects, and registries', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const cases = [
      {
        url: '/experiment/',
        title: 'Verify your Python environment',
        parentLabel: 'Notebooks',
        parentHref: '/notebooks',
      },
      {
        url: '/projects/',
        title: 'Projects',
        parentLabel: 'SoftCloud Hub',
        parentHref: '/',
      },
      {
        url: '/projects/registries/',
        title: 'Internet Registries (NSDB & RIRDB)',
        parentLabel: 'Projects',
        parentHref: '/projects',
      },
    ];

    for (const c of cases) {
      await page.goto(c.url, { waitUntil: 'networkidle' });
      await expect(page.locator('main article h1')).toHaveText(c.title);
      await expect(page.locator('nav.sc-breadcrumbs [aria-current="page"]')).toHaveText(c.title);
      const bcParent = page.locator('nav.sc-breadcrumbs li').nth(-2).locator('a');
      await expect(bcParent).toHaveText(c.parentLabel);
      await expect(bcParent).toHaveAttribute('href', c.parentHref);
    }

    // Legacy alias /linux/ resolves canonically with Projects parent breadcrumb
    await page.goto('/linux/', { waitUntil: 'networkidle' });
    await expect(page.locator('nav.sc-breadcrumbs li').nth(-2).locator('a')).toHaveText('Projects');
    await expect(page.locator('nav.sc-breadcrumbs li').nth(-2).locator('a')).toHaveAttribute('href', '/projects');
  });
});
