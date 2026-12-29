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

test.describe('UX-21..UX-28 · Re-audit stabilization regressions', () => {
  test('UX-21: mobile search toolbar keeps query, eraser clear button, and close button non-overlapping across all 5 locales', async ({ page }) => {
    await stubAccountApi(page);
    for (const route of ['/', '/pl/', '/de/', '/es/', '/fr/']) {
      for (const vp of [
        { width: 320, height: 700 },
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: 'load' });
        await page.locator('#openSearch').click();
        await expect(page.locator('#finder')).toBeVisible();
        await page.locator('#query').fill('Internet Registries');
        await expect(page.locator('#clearSearch')).toBeVisible();

        const geom = await page.evaluate(() => {
          const form = document.querySelector('#finder .searchForm')!;
          const input = document.querySelector('#query')!;
          const clear = document.querySelector('#clearSearch')!;
          const label = clear.querySelector('.search-clear-label') as HTMLElement | null;
          const icon = clear.querySelector('.icon.eraser') as HTMLElement | null;
          const close = document.querySelector('#closeSearch')!;
          const fr = form.getBoundingClientRect();
          const ir = input.getBoundingClientRect();
          const cr = clear.getBoundingClientRect();
          const xr = close.getBoundingClientRect();
          return {
            inputW: ir.width,
            inputRight: ir.right,
            clearLeft: cr.left,
            clearRight: cr.right,
            clearW: cr.width,
            clearH: cr.height,
            clearScrollW: clear.scrollWidth,
            clearClientW: clear.clientWidth,
            clearAria: clear.getAttribute('aria-label') || '',
            labelDisplay: label ? getComputedStyle(label).display : 'none',
            hasEraserIcon: Boolean(icon),
            closeLeft: xr.left,
            closeRight: xr.right,
            closeW: xr.width,
            closeH: xr.height,
            formRight: fr.right,
          };
        });

        expect(geom.labelDisplay, `${route} clear label hidden at ${vp.width}`).toBe('none');
        expect(geom.hasEraserIcon, `${route} missing eraser icon`).toBe(true);
        expect(geom.clearAria.length).toBeGreaterThan(0);
        expect(geom.clearW).toBeGreaterThanOrEqual(44);
        expect(geom.clearH).toBeGreaterThanOrEqual(44);
        expect(geom.clearScrollW, `${route} clear overflows at ${vp.width}`).toBeLessThanOrEqual(geom.clearClientW + 1);
        expect(geom.closeW).toBeGreaterThanOrEqual(44);
        expect(geom.closeH).toBeGreaterThanOrEqual(44);
        expect(geom.inputW, `${route} input too narrow at ${vp.width}`).toBeGreaterThanOrEqual(100);
        expect(geom.inputRight, `${route} input overlaps clear at ${vp.width}`).toBeLessThanOrEqual(geom.clearLeft + 1);
        expect(geom.clearRight, `${route} clear overlaps close at ${vp.width}`).toBeLessThanOrEqual(geom.closeLeft + 1);
        expect(geom.closeRight, `${route} close exits form at ${vp.width}`).toBeLessThanOrEqual(geom.formRight + 1);
        await page.locator('#closeSearch').click();
      }
    }
  });

  test('UX-22: Contents expansion state stays consistent across 390 -> 1024 -> 1366 -> 1024 -> 390 transitions', async ({ page }) => {
    await stubAccountApi(page);
    const getExpanded = () =>
      page.locator('.myst-outline-collapsible').first().getAttribute('aria-expanded');

    // Direct load at 1024px -> collapsed
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    await expect.poll(getExpanded).toBe('false');

    // Start at 390px -> collapsed, resize to 1024px -> still collapsed!
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    await expect.poll(getExpanded).toBe('false');

    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(getExpanded).toBe('false');

    // Resize to desktop 1366px -> expanded
    await page.setViewportSize({ width: 1366, height: 850 });
    await expect.poll(getExpanded).toBe('true');

    // Resize back to tablet 1024px -> collapsed
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(getExpanded).toBe('false');

    // Explicit user expand persists within current article across tablet -> mobile
    await page.locator('.myst-outline-collapsible').first().click();
    await expect.poll(getExpanded).toBe('true');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(getExpanded).toBe('true');
  });

  test('UX-23, UX-27 & UX-28: notebook consolidates metadata to 4 neutral-label rows without duplicating action bar metadata', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });

    const info = await page.evaluate(() => {
      const actions = document.querySelector('.sc-nb-actions');
      const dlCount = actions?.querySelectorAll('.sc-nb-download').length ?? 0;
      const reproCount = actions?.querySelectorAll('.sc-nb-reproduce-link').length ?? 0;
      const dupMetaCount = actions?.querySelectorAll('.sc-nb-meta').length ?? 0;
      const req = document.querySelector('.sc-nb-requirements');
      const dt = req?.querySelector('dt strong') || req?.querySelector('dt');
      const dtColor = dt ? getComputedStyle(dt).color : '';
      return {
        dlCount,
        reproCount,
        dupMetaCount,
        dtCount: req?.querySelectorAll('dt').length ?? 0,
        ddCount: req?.querySelectorAll('dd').length ?? 0,
        dtColor,
      };
    });

    expect(info.dlCount).toBe(1);
    expect(info.reproCount).toBe(1);
    expect(info.dupMetaCount).toBe(0);
    expect(info.dtCount).toBe(4);
    expect(info.ddCount).toBe(4);
    // Neutral secondary foreground, NOT red accent rgb(184, 0, 23) / rgb(190, 0, 21)
    expect(info.dtColor).not.toBe('rgb(184, 0, 23)');
    expect(info.dtColor).not.toBe('rgb(190, 0, 21)');
    expect(info.dtColor).not.toBe('rgb(165, 0, 18)');
  });

  test('UX-24: partial Python version 3.12 shows distinct incomplete state with copyable python3 --version command', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await page.locator('#compare').click();
    await expect(page.locator('#detail')).toBeVisible();

    const input = page.locator('#detail input[type="search"]');
    await input.fill('3.12');
    await expect(page.locator('#detail .sc-compare-status.is-incomplete')).toContainText('Incomplete Python version');
    await expect(page.locator('#detail .sc-compare-cmd-wrap code')).toHaveText('python3 --version');
    await expect(page.locator('#detail .sc-compare-cmd-copy')).toBeVisible();

    await input.fill('3.12.13');
    await expect(page.locator('#detail .sc-compare-status.is-mismatch')).toContainText('Python version mismatch');

    await input.fill('3.12.14');
    await expect(page.locator('#detail .sc-compare-status.is-match')).toContainText('Python version match');

    await input.fill('abc');
    await expect(page.locator('#detail .sc-compare-status.is-invalid')).toContainText('Unrecognized Python version format');
  });

  test('UX-25: Polish notebook uses consistent terminology across metadata, copy control, and Contents heading', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/pl/experiment/', { waitUntil: 'networkidle' });

    const outlineBefore = await page.evaluate(() => {
      const hdr = document.querySelector('.myst-outline-header');
      return hdr ? getComputedStyle(hdr, '::before').content : '';
    });
    expect(outlineBefore).toContain('SPIS TREŚCI');
    await expect(page.locator('.sc-nb-requirements')).toContainText('Wymagane środowisko');
    await expect(page.locator('.sc-nb-requirements')).toContainText('Wersja źródłowa');
    await expect(page.locator('.sc-nb-requirements')).toContainText('Obsługiwana platforma');
    await expect(page.locator('.sc-rev-copy-btn')).toContainText('Kopiuj pełny identyfikator');
    await expect(page.locator('main article')).toContainText('Notatnik a pełne repozytorium');
  });

  test('UX-26: mobile code preview exposes overflow cue, keyboard scrolling, and persists wrap preference', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => {
      window.localStorage.removeItem('softcloud-code-wrap');
      return document.fonts.ready;
    });
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const scrollWrap = page.locator('.notebook .code-scroll-wrap');
    await expect(scrollWrap).toHaveAttribute('data-sc-overflow', '1');
    await expect(scrollWrap).toHaveAttribute('data-sc-scrolled-end', '0');
    await expect(page.locator('.notebook pre')).toHaveAttribute('tabindex', '0');

    // Scroll to end clears trailing gradient state
    await page.evaluate(() => {
      const pre = document.querySelector('.notebook pre')!;
      pre.scrollLeft = pre.scrollWidth;
      pre.dispatchEvent(new Event('scroll'));
    });
    await expect(scrollWrap).toHaveAttribute('data-sc-scrolled-end', '1');

    // Toggle wrap persists across reload
    await page.locator('#wrapCode').click();
    await expect(page.locator('#wrapCode')).toHaveAttribute('aria-pressed', 'true');
    const persisted = await page.evaluate(() => window.localStorage.getItem('softcloud-code-wrap'));
    expect(persisted).toBe('true');

    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#wrapCode')).toHaveAttribute('aria-pressed', 'true');
  });

  test('UX-28: first executable code block stays within vertical depth targets across mobile, tablet, and desktop', async ({ page }) => {
    await stubAccountApi(page);
    const targets = [
      { width: 320, height: 700, maxY: 700 },
      { width: 390, height: 844, maxY: 650 },
      { width: 768, height: 1024, maxY: 600 },
      { width: 1024, height: 768, maxY: 550 },
      { width: 1366, height: 850, maxY: 500 },
    ];
    for (const t of targets) {
      await page.setViewportSize({ width: t.width, height: t.height });
      await page.goto('/experiment/', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const codeY = await page.evaluate(() => {
        const el = document.querySelector('main article .myst-code');
        return el ? el.getBoundingClientRect().top + window.scrollY : 9999;
      });
      expect(codeY, `first code block Y at ${t.width}px`).toBeLessThanOrEqual(t.maxY);
    }
  });

  test('UX-29: copy confirmation pill never overlaps Wrap lines button on mobile', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => {
      window.localStorage.removeItem('softcloud-code-wrap');
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => undefined },
      });
      return document.fonts.ready;
    });
    await page.locator('#copy').click();
    await expect(page.locator('#feedback')).not.toBeEmpty();

    const overlap = await page.evaluate(() => {
      const fb = document.querySelector('#feedback')!.getBoundingClientRect();
      const wrap = document.querySelector('#wrapCode')!.getBoundingClientRect();
      const intersects = !(
        fb.right <= wrap.left + 0.5 ||
        fb.left >= wrap.right - 0.5 ||
        fb.bottom <= wrap.top + 0.5 ||
        fb.top >= wrap.bottom - 0.5
      );
      return { intersects, fb, wrap };
    });
    expect(overlap.intersects, 'Copied pill overlaps Wrap lines').toBe(false);
  });

  test('UX-31 & UX-32: shell accessibility labels localize on /pl/experiment/ and Executable Handbook is canonical across all 5 locales', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const route of ['/', '/pl/', '/de/', '/es/', '/fr/']) {
      await page.goto(route, { waitUntil: 'load' });
      await expect(page.locator('main h1')).toHaveText('Executable Handbook');
    }

    await page.goto('/pl/experiment/', { waitUntil: 'networkidle' });
    await expect(page.locator('.myst-skip-to-link[href="#skip-to-frontmatter"]')).toHaveText('Przejdź do informacji o artykule');
    await expect(page.locator('.myst-skip-to-link[href="#skip-to-article"]')).toHaveText('Przejdź do treści artykułu');
    await expect(page.locator('.myst-fm-downloads-button')).toHaveAttribute('aria-label', 'Pliki do pobrania');
    await expect(page.locator('.myst-outline-collapsible')).toHaveAttribute('aria-label', 'Otwórz spis treści');
  });
});
