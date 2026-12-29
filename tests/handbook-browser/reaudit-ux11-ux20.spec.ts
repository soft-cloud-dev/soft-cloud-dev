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

test.describe('UX-11..UX-20 · Re-audit regressions', () => {
  test('UX-11 & UX-17: notebook requirements use a responsive definition list with short SHA copy', async ({ page, context }) => {
    await stubAccountApi(page);
    if (test.info().project.name.includes('chromium')) {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    }
    for (const route of ['/experiment/', '/pl/experiment/']) {
      for (const vp of [
        { width: 320, height: 700 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);

        const metrics = await page.evaluate(() => {
          const req = document.querySelector('.sc-nb-requirements');
          const dl = req?.querySelector('dl');
          const revCode = req?.querySelector('dd code[data-sc-full-rev]');
          const revBtn = req?.querySelector('.sc-rev-copy-btn');
          return {
            hasReq: Boolean(req),
            hasDl: Boolean(dl),
            dtCount: dl?.querySelectorAll('dt').length ?? 0,
            ddCount: dl?.querySelectorAll('dd').length ?? 0,
            reqOverflow: req ? req.scrollWidth - req.clientWidth : 999,
            pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
            shortText: revCode?.textContent?.trim() ?? '',
            fullRev: revCode?.getAttribute('data-sc-full-rev') ?? '',
            hasRevBtn: Boolean(revBtn),
            revBtnHeight: revBtn ? revBtn.getBoundingClientRect().height : 0,
            reqHeight: req ? req.getBoundingClientRect().height : 999,
          };
        });

        expect(metrics.hasReq, `${route} missing .sc-nb-requirements`).toBe(true);
        expect(metrics.hasDl, `${route} missing semantic dl`).toBe(true);
        expect(metrics.dtCount).toBe(4);
        expect(metrics.ddCount).toBe(4);
        expect(metrics.reqOverflow, `${route} req overflow at ${vp.width}px`).toBeLessThanOrEqual(1);
        expect(metrics.pageOverflow, `${route} page overflow at ${vp.width}px`).toBeLessThanOrEqual(1);
        if (metrics.fullRev) {
          expect(metrics.fullRev).toMatch(/^[0-9a-f]{40}$/i);
          expect(metrics.shortText).toBe(metrics.fullRev.slice(0, 7));
          expect(metrics.hasRevBtn).toBe(true);
          expect(metrics.revBtnHeight).toBeGreaterThanOrEqual(44);
        }
      }
    }

    // Verify UX-17 copy button writes full 40-char SHA when clipboard is available
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    const revCode = page.locator('.sc-nb-requirements dd code[data-sc-full-rev]').first();
    if ((await revCode.count()) > 0) {
      const fullRev = await revCode.getAttribute('data-sc-full-rev');
      await page.evaluate(() => {
        (window as unknown as { __scCopiedText?: string }).__scCopiedText = '';
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (text: string) => {
              (window as unknown as { __scCopiedText?: string }).__scCopiedText = text;
            },
          },
        });
      });
      await page.locator('.sc-nb-requirements .sc-rev-copy-btn').first().click();
      const copied = await page.evaluate(() => (window as unknown as { __scCopiedText?: string }).__scCopiedText);
      expect(copied).toBe(fullRev);
      await expect(page.locator('.sc-nb-requirements .sc-rev-wrap [role="status"]').first()).toContainText(/Copied/i);
    }
  });

  test('UX-12 & UX-14: Overview code toolbar keeps full filename and 44px touch targets at 320px and 390px', async ({ page }) => {
    await stubAccountApi(page);
    for (const locale of [
      { route: '/', wrapLabel: 'Wrap lines' },
      { route: '/pl/', wrapLabel: 'Zawijaj kod' },
    ]) {
      for (const vp of [
        { width: 320, height: 700 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(locale.route, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);

        const state = await page.evaluate(() => {
          const cover = document.querySelector('.notebook .cover')!;
          const fileLink = cover.querySelector('a')!;
          const wrapBtn = cover.querySelector('#wrapCode')!;
          const copyBtn = cover.querySelector('#copy')!;
          const listenBtn = document.querySelector('#listen')!;
          const compareBtn = document.querySelector('#compare')!;
          const coverRect = cover.getBoundingClientRect();
          const fileRect = fileLink.getBoundingClientRect();
          const wrapRect = wrapBtn.getBoundingClientRect();
          const copyRect = copyBtn.getBoundingClientRect();
          return {
            fileText: fileLink.textContent?.trim() ?? '',
            fileScrollW: fileLink.scrollWidth,
            fileClientW: fileLink.clientWidth,
            fileRightOverflow: fileRect.right - coverRect.right,
            wrapLabel: wrapBtn.textContent?.trim() ?? '',
            wrapH: wrapRect.height,
            wrapW: wrapRect.width,
            wrapRightOverflow: wrapRect.right - coverRect.right,
            copyH: copyRect.height,
            copyW: copyRect.width,
            copyRightOverflow: copyRect.right - coverRect.right,
            listenH: listenBtn.getBoundingClientRect().height,
            compareH: compareBtn.getBoundingClientRect().height,
            pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        });

        expect(state.pageOverflow, `${locale.route} page overflow at ${vp.width}`).toBeLessThanOrEqual(1);
        expect(state.fileText).toContain('experiment.ipynb');
        expect(state.fileScrollW, `${locale.route} filename truncated at ${vp.width}`).toBeLessThanOrEqual(state.fileClientW + 1);
        expect(state.fileRightOverflow, `${locale.route} filename outside cover at ${vp.width}`).toBeLessThanOrEqual(1);
        expect(state.wrapLabel).toBe(locale.wrapLabel);
        expect(state.wrapH).toBeGreaterThanOrEqual(44);
        expect(state.wrapW).toBeGreaterThanOrEqual(44);
        expect(state.wrapRightOverflow, `${locale.route} wrap outside cover at ${vp.width}`).toBeLessThanOrEqual(1);
        expect(state.copyH).toBeGreaterThanOrEqual(44);
        expect(state.copyW).toBeGreaterThanOrEqual(44);
        expect(state.copyRightOverflow, `${locale.route} copy outside cover at ${vp.width}`).toBeLessThanOrEqual(1);
        expect(state.listenH, `${locale.route} #listen height at ${vp.width}`).toBeGreaterThanOrEqual(44);
        expect(state.compareH, `${locale.route} #compare height at ${vp.width}`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test('UX-13: MyST theme button icon renders full 18x18px without Tailwind padding crush', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const route of ['/experiment/', '/projects/registries/']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const lightMetrics = await page.evaluate(() => {
        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.classList.remove('dark', 'wa-dark');
        const svg = document.querySelector('.myst-theme-button .myst-theme-moon-icon') as SVGElement | null;
        if (!svg) return null;
        const cs = getComputedStyle(svg);
        const r = svg.getBoundingClientRect();
        return {
          display: cs.display,
          paddingTop: cs.paddingTop,
          paddingLeft: cs.paddingLeft,
          width: r.width,
          height: r.height,
        };
      });
      expect(lightMetrics, `${route} moon icon`).not.toBeNull();
      expect(lightMetrics!.display).not.toBe('none');
      expect(lightMetrics!.paddingTop).toBe('0px');
      expect(lightMetrics!.paddingLeft).toBe('0px');
      expect(lightMetrics!.width).toBeGreaterThanOrEqual(16);
      expect(lightMetrics!.height).toBeGreaterThanOrEqual(16);

      const darkMetrics = await page.evaluate(() => {
        document.documentElement.setAttribute('data-theme', 'dark');
        document.documentElement.classList.add('dark');
        const svg = document.querySelector('.myst-theme-button .myst-theme-sun-icon') as SVGElement | null;
        if (!svg) return null;
        const cs = getComputedStyle(svg);
        const r = svg.getBoundingClientRect();
        return {
          display: cs.display,
          paddingTop: cs.paddingTop,
          width: r.width,
          height: r.height,
        };
      });
      expect(darkMetrics, `${route} sun icon`).not.toBeNull();
      expect(darkMetrics!.display).not.toBe('none');
      expect(darkMetrics!.paddingTop).toBe('0px');
      expect(darkMetrics!.width).toBeGreaterThanOrEqual(16);
      expect(darkMetrics!.height).toBeGreaterThanOrEqual(16);
    }
  });

  test('UX-15 & UX-16: tablet search uses short label and Contents starts collapsed at 1024x768', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1024, height: 768 });

    // Overview EN
    await page.goto('/', { waitUntil: 'load' });
    const ovSearch = await page.evaluate(() => {
      const btn = document.querySelector('#openSearch')!;
      const full = btn.querySelector('.sc-search-label-full')!;
      const short = btn.querySelector('.sc-search-label-short')!;
      return {
        aria: btn.getAttribute('aria-label'),
        fullDisplay: getComputedStyle(full).display,
        shortDisplay: getComputedStyle(short).display,
        shortText: short.textContent?.trim(),
        scrollW: short.scrollWidth,
        clientW: short.clientWidth,
      };
    });
    expect(ovSearch.aria).toBe('Search the handbook');
    expect(ovSearch.fullDisplay).toBe('none');
    expect(ovSearch.shortDisplay).not.toBe('none');
    expect(ovSearch.shortText).toBe('Search');
    expect(ovSearch.scrollW).toBeLessThanOrEqual(ovSearch.clientW + 1);

    // MyST notebook EN
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        (window as unknown as Record<string, unknown>).__SC_MYST_HYDRATED__ === true &&
        Boolean(document.querySelector('.myst-search-bar .sc-search-label-short')),
      { timeout: 10_000 }
    );
    await page.evaluate(() => document.fonts.ready);
    const mystState = await page.evaluate(() => {
      const btn = document.querySelector('.myst-search-bar')!;
      const full = btn.querySelector('.sc-search-label-full');
      const short = btn.querySelector('.sc-search-label-short');
      const outlineBtn = document.querySelector('.myst-outline-collapsible') as HTMLElement | null;
      return {
        aria: btn.getAttribute('aria-label'),
        fullDisplay: full ? getComputedStyle(full).display : null,
        shortDisplay: short ? getComputedStyle(short).display : null,
        shortText: short?.textContent?.trim() ?? null,
        outlineExpanded: outlineBtn?.getAttribute('aria-expanded') ?? null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(mystState.aria).toBe('Search the handbook');
    expect(mystState.fullDisplay).toBe('none');
    expect(mystState.shortDisplay).not.toBe('none');
    expect(mystState.shortText).toBe('Search');
    expect(mystState.outlineExpanded).toBe('false');
    expect(mystState.overflow).toBeLessThanOrEqual(1);

    // Desktop restores full label
    await page.setViewportSize({ width: 1366, height: 850 });
    const desktopSearch = await page.evaluate(() => {
      const full = document.querySelector('.myst-search-bar .sc-search-label-full')!;
      const short = document.querySelector('.myst-search-bar .sc-search-label-short')!;
      return {
        fullDisplay: getComputedStyle(full).display,
        shortDisplay: getComputedStyle(short).display,
      };
    });
    expect(desktopSearch.fullDisplay).not.toBe('none');
    expect(desktopSearch.shortDisplay).toBe('none');
  });

  test('UX-18: Polish editorial refinements render consistently across Overview and notebook', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pl/', { waitUntil: 'load' });
    await expect(page.locator('main h1')).toHaveText('Executable Handbook');
    await expect(page.locator('.feature .eyebrow')).toContainText('Polecany notatnik');
    await expect(page.locator('.feature h2')).toHaveText('Sprawdź środowisko Pythona');
    await expect(page.locator('.feature p:not(.eyebrow)')).toContainText('wersji wymaganej przez podręcznik');
    await expect(page.locator('.result')).toContainText('Wynik wykonania');
    await expect(page.locator('#wrapCode')).toContainText('Zawijaj kod');

    await page.goto('/pl/experiment/', { waitUntil: 'networkidle' });
    await expect(page.locator('main article h1').first()).toHaveText('Sprawdź środowisko Pythona');
  });

  test('UX-20: search dialog opens with polished framing and reachable close control', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    await page.locator('.myst-search-bar').click();
    const finder = page.locator('#finder');
    await expect(finder).toBeVisible();
    const closeBox = await page.locator('#closeSearch').boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeBox!.height).toBeGreaterThanOrEqual(44);
    expect(closeBox!.y + closeBox!.height).toBeLessThanOrEqual(390);
    await page.locator('#closeSearch').click();
    await expect(finder).toBeHidden();
  });
});
