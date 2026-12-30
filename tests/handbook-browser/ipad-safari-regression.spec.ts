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

async function waitForMystReady(page: Page) {
  await page.waitForFunction(
    () =>
      (window as unknown as Record<string, unknown>).__SC_MYST_HYDRATED__ === true &&
      Boolean(document.getElementById('sc-canonical-sidebar')) &&
      Boolean(document.querySelector('[data-sc-shell-header="1"]')),
    { timeout: 10_000 }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  });
}

async function waitForOverviewReady(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  });
}

async function simulateVisualViewport(page: Page, height: number, offsetTop = 0) {
  await page.evaluate(
    async ({ h, top }) => {
      const vv = window.visualViewport;
      if (vv) {
        Object.defineProperty(vv, 'height', { configurable: true, get: () => h });
        Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => top });
        vv.dispatchEvent(new Event('resize'));
        vv.dispatchEvent(new Event('scroll'));
      }
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    },
    { h: height, top: offsetTop }
  );
}

test.describe('iPad Safari Regression Review (SC-UX-11..16, AC-11..20)', () => {
  test('AC-11 & SC-UX-11/13: canonical .sc-modal framing, full-width search input, aligned close control, and component browser parity', async ({
    page,
  }) => {
    await stubAccountApi(page);

    for (const [route, triggerSel, isOverview] of [
      ['/', '#openSearch', true],
      ['/guides/', '.myst-search-bar', false],
    ] as const) {
      for (const vp of [
        { width: 390, height: 844 },
        { width: 820, height: 1180 },
        { width: 1180, height: 820 },
        { width: 1366, height: 1024 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: 'load' });
        if (isOverview) await waitForOverviewReady(page);
        else await waitForMystReady(page);

        await page.locator(triggerSel).evaluate((el: HTMLElement) => el.click());
        await expect(page.locator('dialog#finder.sc-modal')).toBeVisible();

        const emptyGeom = await page.evaluate(() => {
          const dlg = document.querySelector('#finder')!.getBoundingClientRect();
          const form = document.querySelector('#finder .searchForm')!.getBoundingClientRect();
          const q = document.querySelector('#query')!.getBoundingClientRect();
          const close = document.querySelector('#closeSearch')!.getBoundingClientRect();
          const matches = document.querySelector('#matches')!.getBoundingClientRect();
          const results = document.querySelector('#results')!.getBoundingClientRect();
          return {
            dlgW: dlg.width,
            formW: form.width,
            qRatio: q.width / dlg.width,
            closeRightGap: dlg.right - close.right,
            matchesLeftOffset: matches.left - dlg.left,
            resultsLeftOffset: results.left - dlg.left,
            formLeftOffset: form.left - dlg.left,
            matchesPadL: parseFloat(getComputedStyle(document.querySelector('#matches')!).paddingLeft),
            resultsPadL: parseFloat(getComputedStyle(document.querySelector('#results')!).paddingLeft),
            formPadL: parseFloat(getComputedStyle(document.querySelector('#finder .searchForm')!).paddingLeft),
          };
        });

        expect(emptyGeom.formW, `${route} @ ${vp.width} .searchForm fills dialog`).toBeGreaterThanOrEqual(
          emptyGeom.dlgW - 4
        );
        expect(emptyGeom.qRatio, `${route} @ ${vp.width} #query fills width (empty)`).toBeGreaterThanOrEqual(0.72);
        expect(emptyGeom.closeRightGap, `${route} @ ${vp.width} #closeSearch at right edge`).toBeLessThanOrEqual(22);
        expect(Math.abs(emptyGeom.matchesPadL - emptyGeom.formPadL)).toBeLessThanOrEqual(1);
        expect(Math.abs(emptyGeom.resultsPadL - emptyGeom.formPadL)).toBeLessThanOrEqual(1);

        // Non-empty query (shows clear button + divider)
        await page.locator('#query').fill('Python');
        const typedGeom = await page.evaluate(() => {
          const dlg = document.querySelector('#finder')!.getBoundingClientRect();
          const q = document.querySelector('#query')!.getBoundingClientRect();
          const clear = document.querySelector('#clearSearch')!.getBoundingClientRect();
          const close = document.querySelector('#closeSearch')!.getBoundingClientRect();
          return {
            qRatio: q.width / dlg.width,
            closeRightGap: dlg.right - close.right,
            clearGap: close.left - clear.right,
            qRight: q.right,
            clearLeft: clear.left,
          };
        });
        expect(typedGeom.qRatio, `${route} @ ${vp.width} #query fills width (typed)`).toBeGreaterThanOrEqual(
          vp.width <= 480 ? 0.55 : 0.62
        );
        expect(typedGeom.qRight, `${route} @ ${vp.width} #query does not overlap clear`).toBeLessThanOrEqual(
          typedGeom.clearLeft + 1
        );
        expect(typedGeom.closeRightGap, `${route} @ ${vp.width} close stays at right edge`).toBeLessThanOrEqual(22);

        await page.locator('#closeSearch').click();
        await expect(page.locator('#finder')).toBeHidden();
      }
    }

    // Verify canonical .sc-modal parity between #finder and #detail (Web Awesome component browser)
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto('/', { waitUntil: 'load' });
    await waitForOverviewReady(page);

    await page.locator('#openSearch').click();
    const finderBox = await page.evaluate(() => {
      const dlg = document.querySelector('#finder')!.getBoundingClientRect();
      const close = document.querySelector('#closeSearch')!.getBoundingClientRect();
      return {
        width: Math.round(dlg.width),
        radius: getComputedStyle(document.querySelector('#finder')!).borderRadius,
        closeRightGap: Math.round(dlg.right - close.right),
      };
    });
    await page.keyboard.press('Escape');

    const allBtn = page.locator('.catalog-all').first();
    await allBtn.evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('dialog#detail.sc-modal')).toBeVisible();
    const detailBox = await page.evaluate(() => {
      const dlg = document.querySelector('#detail')!.getBoundingClientRect();
      const close = document.querySelector('#detail button.tool')!.getBoundingClientRect();
      const inp = document.querySelector('#detail input[type="search"]')!.getBoundingClientRect();
      const body = document.querySelector('#detailBody')!.getBoundingClientRect();
      const bodyStyle = getComputedStyle(document.querySelector('#detailBody')!);
      return {
        width: Math.round(dlg.width),
        radius: getComputedStyle(document.querySelector('#detail')!).borderRadius,
        closeRightGap: Math.round(dlg.right - close.right),
        inpFillRatio: inp.width / (body.width - parseFloat(bodyStyle.paddingLeft) - parseFloat(bodyStyle.paddingRight)),
      };
    });
    expect(detailBox.width).toBe(finderBox.width);
    expect(detailBox.radius).toBe(finderBox.radius);
    expect(Math.abs(detailBox.closeRightGap - finderBox.closeRightGap)).toBeLessThanOrEqual(2);
    expect(detailBox.inpFillRatio).toBeGreaterThanOrEqual(0.98);

    await page.keyboard.press('Escape');
    await expect(page.locator('#detail')).toBeHidden();
    await expect(allBtn).toBeFocused();
  });

  test('AC-12, AC-13, AC-14 & SC-UX-12: virtual keyboard visualViewport bounds, >=5 visible results, internal scroll, and background lock', async ({
    page,
  }) => {
    await stubAccountApi(page);

    for (const [route, triggerSel, isOverview] of [
      ['/guides/', '.myst-search-bar', false],
      ['/', '#openSearch', true],
    ] as const) {
      for (const vp of [
        { width: 1194, height: 834 },
        { width: 1366, height: 1024 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: 'load' });
        if (isOverview) await waitForOverviewReady(page);
        else await waitForMystReady(page);

        await page.evaluate(() => window.scrollTo(0, 320));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const scrollBefore = await page.evaluate(() => window.scrollY);

        await page.locator(triggerSel).evaluate((el: HTMLElement) => el.click());
        await expect(page.locator('#finder')).toBeVisible();
        await simulateVisualViewport(page, 410, 0);

        const kbMetrics = await page.evaluate(() => {
          const dlg = document.querySelector('#finder')!.getBoundingClientRect();
          const q = document.querySelector('#query')!.getBoundingClientRect();
          const close = document.querySelector('#closeSearch')!.getBoundingClientRect();
          const res = document.querySelector('#results')!;
          const resRect = res.getBoundingClientRect();
          const links = Array.from(res.querySelectorAll('a'));
          const visibleLinks = links.filter((a) => {
            const r = a.getBoundingClientRect();
            const mid = (r.top + r.bottom) / 2;
            return mid >= resRect.top && mid <= resRect.bottom;
          }).length;
          const canScroll = res.scrollHeight > res.clientHeight;
          return {
            compactAttr: document.documentElement.getAttribute('data-sc-vv-compact'),
            dlgTop: dlg.top,
            dlgBottom: dlg.bottom,
            qBottom: q.bottom,
            closeBottom: close.bottom,
            visibleLinks,
            totalLinks: links.length,
            canScroll,
            docOverflowY: res.scrollHeight - res.clientHeight,
          };
        });

        expect(kbMetrics.compactAttr, `${route} @ ${vp.width} sets data-sc-vv-compact`).toBe('1');
        expect(kbMetrics.dlgTop).toBeGreaterThanOrEqual(0);
        expect(kbMetrics.dlgBottom).toBeLessThanOrEqual(411);
        expect(kbMetrics.qBottom).toBeLessThanOrEqual(411);
        expect(kbMetrics.closeBottom).toBeLessThanOrEqual(411);
        expect(kbMetrics.visibleLinks, `${route} @ ${vp.width} >= 5 visible suggested results above keyboard`).toBeGreaterThanOrEqual(5);
        expect(kbMetrics.canScroll).toBe(true);

        // AC-13: last result reachable through internal #results scrolling
        const lastVisible = await page.evaluate(() => {
          const res = document.querySelector('#results')!;
          res.scrollTop = res.scrollHeight;
          const last = Array.from(res.querySelectorAll('a')).at(-1)!.getBoundingClientRect();
          const rr = res.getBoundingClientRect();
          return last.bottom <= rr.bottom + 2;
        });
        expect(lastVisible, `${route} @ ${vp.width} last result reachable`).toBe(true);

        // AC-14: wheel event outside #results and at scroll boundary does not move document
        await page.evaluate(() => {
          const matches = document.querySelector('#matches')!;
          matches.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true }));
          const res = document.querySelector('#results')!;
          res.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true }));
        });
        const scrollDuring = await page.evaluate(() => window.scrollY);
        expect(Math.abs(scrollDuring - scrollBefore)).toBeLessThanOrEqual(1);

        await page.keyboard.press('Escape');
        await expect(page.locator('#finder')).toBeHidden();
        await expect
          .poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-sc-vv-compact')))
          .toBe(false);
        expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThanOrEqual(2);
      }
    }

    // #detail Web Awesome browser also respects visualViewport keyboard height, lock & focus restore
    await page.setViewportSize({ width: 1194, height: 834 });
    await page.goto('/', { waitUntil: 'load' });
    await waitForOverviewReady(page);
    const allBtn = page.locator('.catalog-all').first();
    await allBtn.scrollIntoViewIfNeeded();
    const scrollBeforeDetail = await page.evaluate(() => window.scrollY);
    await allBtn.evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('#detail')).toBeVisible();
    await simulateVisualViewport(page, 410, 0);

    const detailKb = await page.evaluate(() => {
      const dlg = document.querySelector('#detail')!.getBoundingClientRect();
      const body = document.querySelector('#detailBody')!;
      return { dlgBottom: dlg.bottom, bodyScrollable: body.scrollHeight > body.clientHeight };
    });
    expect(detailKb.dlgBottom).toBeLessThanOrEqual(411);
    expect(detailKb.bodyScrollable).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('#detail')).toBeHidden();
    await expect(allBtn).toBeFocused();
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBeforeDetail)).toBeLessThanOrEqual(2);
  });

  test('AC-15, AC-16, AC-17 & SC-UX-16: orientation preserves reading position, expanded groups, search query/selection, and focus', async ({
    page,
  }) => {
    await stubAccountApi(page);

    // 1. Portrait -> expand sidebar group -> rotate to landscape (1366x1024) -> verify anchor, group, focus & outline
    await page.setViewportSize({ width: 834, height: 1194 });
    await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
    await waitForMystReady(page);

    await page.evaluate(() => window.scrollTo(0, 900));
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const anchorBefore = await page.evaluate(() => {
      const hdrBottom = document.querySelector('[data-sc-shell-header="1"]')!.getBoundingClientRect().bottom;
      const scope = document.querySelector('main')!;
      const el = Array.from(scope.querySelectorAll('h2, h3, p')).find((node) => {
        if (node.closest('nav.myst-outline, .sc-breadcrumbs-host')) return false;
        const r = node.getBoundingClientRect();
        return r.height > 0 && r.bottom > hdrBottom + 2;
      }) as HTMLElement | undefined;
      if (!el) return null;
      el.setAttribute('data-sc-test-anchor', '1');
      return { offset: el.getBoundingClientRect().top - hdrBottom, lineH: parseFloat(getComputedStyle(el).lineHeight) || 24 };
    });
    expect(anchorBefore).not.toBeNull();

    // Expand Identity in portrait drawer and rotate to landscape while drawer is open
    await page.locator('.myst-top-nav-menu-button').evaluate((el: HTMLElement) => el.click());
    const idSummary = page.locator('#sc-canonical-sidebar details[data-group-id="identity"] > summary');
    await expect(idSummary).toBeVisible();
    await idSummary.evaluate((el: HTMLElement) => el.click());
    await page.locator('.myst-drawer-close-button').evaluate((el: HTMLElement) => el.focus());
    await expect(page.locator('.myst-drawer-close-button')).toBeFocused();

    await page.setViewportSize({ width: 1366, height: 1024 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-sc-shell-mode')))
      .toBe('wide');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName || ''))
      .not.toBe('BODY');
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

    const afterLandscape = await page.evaluate(() => {
      const el = document.querySelector('[data-sc-test-anchor="1"]');
      const hdrBottom = document.querySelector('[data-sc-shell-header="1"]')!.getBoundingClientRect().bottom;
      const groupOpen = (document.querySelector('#sc-canonical-sidebar details[data-group-id="identity"]') as HTMLDetailsElement)?.open;
      const activeTag = document.activeElement?.tagName || '';
      const activeOutline = document.querySelector('nav.myst-outline a[aria-current="location"]')?.getAttribute('href') || '';
      return {
        offset: el ? el.getBoundingClientRect().top - hdrBottom : 9999,
        groupOpen,
        activeTag,
        activeOutline,
      };
    });
    expect(Math.abs(afterLandscape.offset - anchorBefore!.offset)).toBeLessThanOrEqual(anchorBefore!.lineH + 4);
    expect(afterLandscape.groupOpen).toBe(true);
    expect(afterLandscape.activeTag).not.toBe('BODY');
    expect(afterLandscape.activeOutline).toMatch(/^#/);

    // Expanded group persists across navigation to Overview /
    await page.goto('/', { waitUntil: 'load' });
    await waitForOverviewReady(page);
    const ovGroupOpen = await page.evaluate(
      () => (document.querySelector('#sidebar details[data-group-id="identity"]') as HTMLDetailsElement)?.open
    );
    expect(ovGroupOpen).toBe(true);

    // 2. Search query & selection survive rotation with simulated keyboard (AC-16, AC-17)
    await page.setViewportSize({ width: 834, height: 1194 });
    await page.goto('/guides/', { waitUntil: 'load' });
    await waitForMystReady(page);

    const searchBtn = page.locator('.myst-search-bar');
    await searchBtn.click();
    const query = page.locator('#query');
    await query.fill('Python');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const selectedHref = await page.locator('#results a[data-sc-selected]').getAttribute('href');
    expect(selectedHref).toBeTruthy();

    await page.setViewportSize({ width: 1194, height: 834 });
    await simulateVisualViewport(page, 410, 0);
    await expect(page.locator('#finder')).toBeVisible();
    await expect(query).toHaveValue('Python');
    await expect(page.locator('#results a[data-sc-selected]')).toHaveAttribute('href', selectedHref!);

    const selectedVisible = await page.evaluate(() => {
      const res = document.querySelector('#results')!.getBoundingClientRect();
      const sel = document.querySelector('#results a[data-sc-selected]')!.getBoundingClientRect();
      return sel.top >= res.top - 1 && sel.bottom <= res.bottom + 1;
    });
    expect(selectedVisible).toBe(true);

    await page.keyboard.press('Escape');
    await expect(page.locator('#finder')).toBeHidden();
    await expect(searchBtn).toBeFocused();
  });

  test('AC-18 & SC-UX-15: global header control geometry matches across /, /guides/, and /design-tokens-preview/', async ({
    page,
  }) => {
    await stubAccountApi(page);

    for (const vp of [
      { width: 820, height: 1180 },
      { width: 1194, height: 834 },
      { width: 1366, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      const readHeader = async (route: string, isOverview: boolean) => {
        await page.goto(route, { waitUntil: 'load' });
        if (isOverview) await waitForOverviewReady(page);
        else await waitForMystReady(page);
        return page.evaluate((ov) => {
          const hdr = document.querySelector(ov ? 'header.toolbar' : '.myst-top-nav')!.getBoundingClientRect();
          const s = document.querySelector(ov ? '#openSearch' : '.myst-search-bar')!.getBoundingClientRect();
          const l = document.querySelector('#softcloud-lang-switcher-root')!.getBoundingClientRect();
          const t = document.querySelector(ov ? '#theme' : '.myst-theme-button')!.getBoundingClientRect();
          const a = document.querySelector('#softcloud-account-menu-root')!.getBoundingClientRect();
          return {
            hH: Math.round(hdr.height),
            sX: Math.round(s.left),
            sW: Math.round(s.width),
            lX: Math.round(l.left),
            tX: Math.round(t.left),
            aX: Math.round(a.left),
            aW: Math.round(a.width),
          };
        }, isOverview);
      };

      const ov = await readHeader('/', true);
      const guides = await readHeader('/guides/', false);
      const tokens = await readHeader('/design-tokens-preview/', false);

      for (const [label, cur] of [
        ['guides', guides],
        ['design-tokens-preview', tokens],
      ] as const) {
        expect(Math.abs(cur.hH - ov.hH), `${label}@${vp.width} header height`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.sX - ov.sX), `${label}@${vp.width} search X`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.sW - ov.sW), `${label}@${vp.width} search W`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.lX - ov.lX), `${label}@${vp.width} lang X`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.tX - ov.tX), `${label}@${vp.width} theme X`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.aX - ov.aX), `${label}@${vp.width} account X`).toBeLessThanOrEqual(2);
        expect(Math.abs(cur.aW - ov.aW), `${label}@${vp.width} account W`).toBeLessThanOrEqual(2);
      }
    }
  });

  test('AC-19, AC-20 & SC-UX-14: zero horizontal overflow and adaptive documentation columns (B2=1360px)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await stubAccountApi(page);

    for (const route of ['/authoring-guide/', '/video/', '/design-tokens-preview/']) {
      for (const w of [375, 820, 1194, 1280, 1366, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(route, { waitUntil: 'load' });
        await waitForMystReady(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${route} @ ${w}px overflow`).toBeLessThanOrEqual(1);
      }
    }

    // AC-20: at 1280px (< B2=1360), contextual Contents collapses inline & content expands >= 780px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
    await waitForMystReady(page);
    const inter = await page.evaluate(() => {
      const h1 = document.querySelector('main article h1')!.getBoundingClientRect();
      const outBtn = document.querySelector('.myst-outline-collapsible');
      const outWrap = document.querySelector('main article > div:has(> .myst-outline-section)');
      return {
        bodyW: Math.round(h1.width),
        expanded: outBtn?.getAttribute('aria-expanded'),
        stickyPos: outWrap ? getComputedStyle(outWrap).position : '',
        mode: document.documentElement.getAttribute('data-sc-shell-mode'),
      };
    });
    expect(inter.mode).toBe('intermediate');
    expect(inter.expanded).toBe('false');
    expect(inter.stickyPos).not.toBe('sticky');
    expect(inter.bodyW).toBeGreaterThanOrEqual(780);

    // At 1366px (>= B2=1360), 3-column layout gives >= 760px to documentation and <= 16% to outline
    await page.setViewportSize({ width: 1366, height: 1024 });
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const wide = await page.evaluate(() => {
      const h1 = document.querySelector('main article h1')!.getBoundingClientRect();
      const outWrap = document.querySelector('main article > div:has(> .myst-outline-section)')!.getBoundingClientRect();
      const outBtn = document.querySelector('.myst-outline-collapsible');
      return {
        bodyW: Math.round(h1.width),
        outPct: Math.round((outWrap.width / window.innerWidth) * 1000) / 10,
        expanded: outBtn?.getAttribute('aria-expanded'),
        mode: document.documentElement.getAttribute('data-sc-shell-mode'),
      };
    });
    expect(wide.mode).toBe('wide');
    expect(wide.expanded).toBe('true');
    expect(wide.bodyW).toBeGreaterThanOrEqual(760);
    expect(wide.outPct).toBeLessThanOrEqual(16);
  });
});
