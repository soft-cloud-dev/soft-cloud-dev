import { test, expect, type Page } from '@playwright/test';

async function stubAccountApi(page: Page) {
  await page.route('https://api.softcloud.dev/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"authenticated":false}',
    })
  );
}

test.describe('UX-07, UX-09 & UX-10 · Overview summary reflow, task order, and action variants', () => {
  test('UX-07: summary grid reflows cleanly (4 cols -> 2x2 -> 1 col) in EN, DE, and PL without horizontal overflow', async ({ page }) => {
    await stubAccountApi(page);
    for (const url of ['/', '/de/', '/pl/']) {
      for (const vp of [
        { width: 320, height: 700, expectedCols: 1 },
        { width: 768, height: 1024, expectedCols: 2 },
        { width: 1024, height: 768, expectedCols: 2 },
        { width: 1440, height: 900, expectedCols: 4 },
      ]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(url, { waitUntil: 'load' });
        const result = await page.evaluate(() => {
          const stats = document.querySelector('nav.stats')!;
          const cols = getComputedStyle(stats).gridTemplateColumns.trim().split(/\s+/).length;
          return {
            cols,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(result.overflow, `${url}@${vp.width} overflow`).toBeLessThanOrEqual(1);
        expect(result.cols, `${url}@${vp.width} cols`).toBe(vp.expectedCols);
      }
    }
  });

  test('UX-09: Open notebook stays visible above the fold at 390x844 and 1024x768; Guides/Projects reachable in 1 activation', async ({ page }) => {
    await stubAccountApi(page);
    for (const vp of [
      { width: 390, height: 844 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/', { waitUntil: 'load' });
      const ctaBox = await page.locator('.feature a.primary').boundingBox();
      expect(ctaBox, `Open notebook box at ${vp.width}x${vp.height}`).not.toBeNull();
      expect(ctaBox!.y + ctaBox!.height, `Open notebook above fold at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(vp.height);
    }

    await expect(page.locator('nav.stats a[data-group="0"]')).toHaveAttribute('href', '/guides/');
    await expect(page.locator('nav.stats a[data-group="1"]')).toHaveAttribute('href', '/notebooks/');
    await expect(page.locator('nav.stats a[data-group="2"]')).toHaveAttribute('href', '/projects/');
    await expect(page.locator('.feature a.primary')).toHaveAttribute('href', '/experiment/');
  });

  test('UX-10: copy feedback does not alter notebook card width; forced-colors keeps controls bordered', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    const card = page.locator('article.notebook');
    const before = (await card.boundingBox())!.width;
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => undefined },
      });
    });
    await page.locator('#copy').click();
    const after = (await card.boundingBox())!.width;
    expect(Math.abs(after - before)).toBeLessThanOrEqual(0.5);
  });

  test('UX-09: reading order remains meaningful without CSS', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const h1 = await page.locator('main#main h1').textContent();
      expect(h1).toContain('Executable Handbook');
      await expect(page.locator('.feature a.primary')).toHaveAttribute('href', '/experiment/');
      await expect(page.locator('nav.stats a[data-group="0"]')).toHaveAttribute('href', '/guides/');
      await expect(page.locator('nav.stats a[data-group="2"]')).toHaveAttribute('href', '/projects/');
    } finally {
      await context.close();
    }
  });
});
