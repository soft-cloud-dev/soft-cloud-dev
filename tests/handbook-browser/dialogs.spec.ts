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

test.describe('UX-05 & UX-06 · Modal coordinator, focus restoration, and localized search', () => {
  test('UX-05: Compare -> type -> Ctrl/Cmd+K leaves one Compare dialog with unchanged input; Escape dismisses in 1 step', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });

    await page.locator('#compare').click();
    const detail = page.locator('dialog#detail');
    const compareInput = detail.locator('input[type="search"]');
    await expect(detail).toBeVisible();
    await compareInput.fill('3.12.13');

    await page.keyboard.press('Control+k');
    await page.keyboard.press('Meta+k');
    await expect(detail).toBeVisible();
    await expect(page.locator('dialog#finder')).toBeHidden();
    await expect(compareInput).toHaveValue('3.12.13');

    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await expect(page.locator('#compare')).toBeFocused();

    // Search opens cleanly after Compare closes, and Escape dismisses non-empty query in 1 step
    await page.keyboard.press('Control+k');
    const finder = page.locator('dialog#finder');
    await expect(finder).toBeVisible();
    await page.locator('#query').fill('RIRDB');
    await page.keyboard.press('Escape');
    await expect(finder).toBeHidden();
  });

  test('UX-06: fixed RIRDB fixture announces localized count once, Clear retains focus, Close exits', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    const cases = [
      { url: '/', q: 'RIRDB', zero: 'No results', one: '1 result', four: '4 results' },
      { url: '/pl/', q: 'RIRDB', zero: 'Brak wyników', one: '1 wynik', four: '4 wyniki' },
      { url: '/de/', q: 'RIRDB', zero: 'Keine Ergebnisse', one: '1 Ergebnis', four: '4 Ergebnisse' },
    ];

    for (const c of cases) {
      await page.goto(c.url, { waitUntil: 'load' });
      // Inject deterministic 1-page + 3-sections RIRDB fixture
      await page.evaluate(() => {
        (window as unknown as { __SC_SEARCH_INDEX__: unknown }).__SC_SEARCH_INDEX__ = {
          pages: [
            { slug: 'projects/registries', title: 'Internet Registries (NSDB & RIRDB)', href: '/projects/registries/' },
          ],
          sections: [
            { title: 'RIRDB overview', pageTitle: 'Internet Registries (NSDB & RIRDB)', href: '/projects/registries/#rirdb-1' },
            { title: 'RIRDB artifacts', pageTitle: 'Internet Registries (NSDB & RIRDB)', href: '/projects/registries/#rirdb-2' },
            { title: 'RIRDB verification', pageTitle: 'Internet Registries (NSDB & RIRDB)', href: '/projects/registries/#rirdb-3' },
          ],
          notebooks: [],
          components: [],
        };
      });

      await page.locator('#openSearch').click();
      const query = page.locator('#query');
      const matches = page.locator('#matches');
      await query.fill(c.q);
      await expect(matches).toHaveText(c.four);
      // Section subtitle must show parent label, not raw #fragment
      const subtitles = await page.locator('#results a small').allTextContents();
      expect(subtitles.some((s) => s.includes('#rirdb-'))).toBe(false);

      // Clear query empties field and retains focus on #query
      await page.locator('#clearSearch').click();
      await expect(query).toHaveValue('');
      await expect(query).toBeFocused();

      // Zero matches
      await query.fill('zzzz-nonexistent-999');
      await expect(matches).toContainText(c.zero);

      // Close exits search
      await page.locator('#closeSearch').click();
      await expect(page.locator('dialog#finder')).toBeHidden();
    }
  });

  test('UX-05 & UX-06: short landscape 844x390 keeps modal close reachable and focused result visible', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/', { waitUntil: 'load' });
    await page.locator('#openSearch').click();
    const closeBtn = page.locator('#closeSearch');
    await expect(closeBtn).toBeVisible();
    const box = await closeBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(390);
    await page.locator('#query').fill('Linux');
    await page.keyboard.press('ArrowDown');
    const firstResult = page.locator('#results a').first();
    await expect(firstResult).toBeFocused();
    await closeBtn.click();
    await expect(page.locator('dialog#finder')).toBeHidden();
  });
});
