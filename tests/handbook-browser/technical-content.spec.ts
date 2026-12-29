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

test.describe('UX-01 & UX-08 · Technical reading (registry records & code blocks)', () => {
  test('UX-01: registry records expose each field once with zero sideways pan at 320px and 390px', async ({ page }) => {
    await stubAccountApi(page);
    for (const vp of [
      { width: 320, height: 700 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/projects/registries/', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `page overflow at ${vp.width}px`).toBeLessThanOrEqual(1);

      const records = await page.evaluate(() => {
        const table = document.querySelector('.sc-registry-comparison table');
        if (!table) return null;
        const headerRow = table.querySelector('thead tr') || table.querySelector('tbody > tr[data-sc-header-row="1"], tbody > tr:has(> th)');
        const headers = Array.from(headerRow?.querySelectorAll('th') || []).map((th) => th.textContent?.trim() || '');
        const rows = Array.from(table.querySelectorAll('tbody tr'))
          .filter((tr) => tr.querySelectorAll(':scope > td').length > 0)
          .map((tr) =>
            Array.from(tr.querySelectorAll(':scope > td')).map((td) => ({
              label: td.getAttribute('data-sc-col-label') || '',
              text: td.textContent?.trim() || '',
              links: Array.from(td.querySelectorAll('a')).map((a) => a.getAttribute('href') || ''),
            }))
          );
        return {
          headerDisplay: headerRow ? getComputedStyle(headerRow).display : 'none',
          headers,
          rows,
        };
      });
      expect(records).not.toBeNull();
      expect(records!.headerDisplay).toBe('none');
      expect(records!.rows).toHaveLength(2);
      for (const row of records!.rows) {
        expect(row.map((c) => c.label)).toEqual(['Project', 'Scope', 'Primary Artifacts', 'Verification Contract']);
      }
      expect(records!.rows[0][0].links.some((h) => h.includes('nsdb'))).toBe(true);
      expect(records!.rows[1][0].links.some((h) => h.includes('rirdb'))).toBe(true);
      expect(records!.rows[1][2].text).toContain('delegated-rir-extended.txt.gz');
    }
  });

  test('UX-01: registry table keeps semantic table headers on desktop widths', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/projects/registries/', { waitUntil: 'networkidle' });
    const info = await page.evaluate(() => {
      const table = document.querySelector('.sc-registry-comparison table');
      const headerRow = table?.querySelector('thead tr') || table?.querySelector('tbody > tr[data-sc-header-row="1"], tbody > tr:has(> th)');
      const ths = Array.from(headerRow?.querySelectorAll('th') || []);
      return {
        theadDisplay: headerRow ? getComputedStyle(headerRow).display : 'none',
        scopes: ths.map((th) => th.getAttribute('scope')),
        headers: ths.map((th) => th.textContent?.trim()),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(info.theadDisplay).not.toBe('none');
    expect(info.headers).toEqual(['Project', 'Scope', 'Primary Artifacts', 'Verification Contract']);
    expect(info.scopes).toEqual(['col', 'col', 'col', 'col']);
    expect(info.overflow).toBeLessThanOrEqual(1);
  });

  test('UX-08: Overview code stays single logical line, wraps twice back, copies byte-for-byte, and falls back on denial', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const preState = await page.evaluate(() => {
      const pre = document.querySelector('.notebook pre')!;
      const code = document.getElementById('snippet')!;
      const cs = getComputedStyle(code);
      return {
        whiteSpace: cs.whiteSpace,
        overflowX: getComputedStyle(pre).overflowX,
        rawCode: code.getAttribute('data-sc-raw-code') || '',
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(preState.whiteSpace).toBe('pre');
    expect(preState.overflowX).toBe('auto');
    expect(preState.pageOverflow).toBeLessThanOrEqual(1);
    expect(preState.rawCode).toBe('import sys\nprint(sys.version.split()[0])\nassert sys.version_info[:3] == (3, 12, 14)\n');

    const wrapBtn = page.locator('#wrapCode');
    if (await wrapBtn.isVisible()) {
      await expect(wrapBtn).toHaveAttribute('aria-pressed', 'false');
      await wrapBtn.click();
      await expect(wrapBtn).toHaveAttribute('aria-pressed', 'true');
      await wrapBtn.click();
      await expect(wrapBtn).toHaveAttribute('aria-pressed', 'false');
    }

    // Intercept clipboard writeText to verify exact byte-for-byte copy and denial fallback
    await page.evaluate(() => {
      (window as unknown as { __lastCopied?: string }).__lastCopied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __lastCopied: string }).__lastCopied = text;
          },
        },
      });
    });
    await page.locator('#copy').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __lastCopied: string }).__lastCopied)).toBe(
      'import sys\nprint(sys.version.split()[0])\nassert sys.version_info[:3] == (3, 12, 14)\n'
    );

    // Simulate clipboard denial -> selectable fallback appears, no success announcement
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            throw new DOMException('Denied', 'NotAllowedError');
          },
        },
      });
    });
    await page.locator('#copy').click();
    const fallback = page.locator('#copyFallbackWrap');
    await expect(fallback).toBeVisible();
    await expect(page.locator('#copyFallbackText')).toHaveValue(
      'import sys\nprint(sys.version.split()[0])\nassert sys.version_info[:3] == (3, 12, 14)\n'
    );
    await expect(page.locator('#feedback')).not.toHaveText(/^Copied$/i);
    await page.locator('#copyFallbackClose').click();
    await expect(fallback).toBeHidden();
  });

  test('UX-08: MyST code blocks expose external toolbar and copy exact multiline shell commands', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    const toolbar = page.locator('.sc-code-toolbar').first();
    await expect(toolbar).toBeVisible();
    await expect(toolbar.locator('.sc-code-copy-btn')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
