import { test, expect } from '@playwright/test';

test.describe('Web Awesome catalog preview', () => {
  for (const width of [390, 1280]) {
    test(`progress bar renders an accessible, full-width track at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto('/progress-bar/');
      expect(response?.ok()).toBeTruthy();

      const frame = page.locator('.sc-wa-showcase').first();
      const progress = frame.locator(':scope > wa-progress-bar');
      await expect(frame).toBeVisible();
      await expect(progress).toBeVisible();
      await expect(progress).toHaveAttribute('value', '64');

      const track = progress.locator('[role="progressbar"]');
      await expect(track).toHaveAttribute('aria-label', 'Deployment progress');
      await expect(track).toHaveAttribute('aria-valuenow', '64');
      await expect(progress).toContainText('64%');

      const dimensions = await progress.evaluate(el => {
        const host = el.getBoundingClientRect();
        const container = el.parentElement!.getBoundingClientRect();
        const track = el.shadowRoot!.querySelector('[role="progressbar"]')!.getBoundingClientRect();
        return {
          hostWidth: host.width,
          containerWidth: container.width,
          trackWidth: track.width,
          trackHeight: track.height,
        };
      });
      expect(dimensions.hostWidth).toBeGreaterThan(120);
      expect(dimensions.hostWidth).toBeGreaterThan(dimensions.containerWidth * 0.7);
      expect(dimensions.trackWidth).toBeGreaterThan(120);
      expect(dimensions.trackHeight).toBeGreaterThan(0);

      const nextHeading = page.getByRole('heading', { name: 'Markdown code snippet' });
      const headingTop = await nextHeading.evaluate(el => el.getBoundingClientRect().top);
      const frameBottom = await frame.evaluate(el => el.getBoundingClientRect().bottom);
      const gap = headingTop - frameBottom;
      expect(gap).toBeGreaterThanOrEqual(12);

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBeTruthy();
    });

    test(`button group joins mixed-appearance buttons without gaps at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto('/button-group/');
      expect(response?.ok()).toBeTruthy();

      const frame = page.locator('.sc-wa-showcase').first();
      const group = frame.locator(':scope > wa-button-group');
      const buttons = group.locator(':scope > wa-button');
      await expect(group).toBeVisible();
      await expect(buttons).toHaveCount(3);

      const rects = await buttons.evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        })
      );
      expect(rects.map(r => r.text)).toEqual(['Start', 'Pause', 'Stop']);
      expect(rects[1].left - rects[0].right).toBeLessThanOrEqual(0.5);
      expect(rects[2].left - rects[1].right).toBeLessThanOrEqual(0.5);
      expect(Math.abs(rects[1].top - rects[0].top)).toBeLessThanOrEqual(1);
      expect(Math.abs(rects[2].top - rects[1].top)).toBeLessThanOrEqual(1);
    });
  }
});
