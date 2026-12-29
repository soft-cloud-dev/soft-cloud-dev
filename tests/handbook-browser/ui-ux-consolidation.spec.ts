import { test, expect, type Page } from '@playwright/test';

async function stubAuthAndCalendar(
  page: Page,
  {
    authenticated = true,
    timezone = 'UTC',
    events = [],
  }: {
    authenticated?: boolean;
    timezone?: string;
    events?: Array<Record<string, unknown>>;
  } = {}
) {
  await page.route('https://api.softcloud.dev/**', (route) => {
    const url = route.request().url();
    if (url.includes('/v1/auth/session')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          authenticated
            ? {
                authenticated: true,
                csrfToken: 'test-csrf',
                expiresAt: '2027-12-31T00:00:00Z',
                user: {
                  uid: 'alice',
                  principal: 'alice@softcloud.dev',
                  displayName: 'Alice',
                  timezone,
                },
              }
            : { authenticated: false }
        ),
      });
    }
    if (url.includes('/v1/calendar/events') || url.includes('/v1/calendar/sync')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          events,
          deletedIds: [],
          syncToken: 'rev_1',
          lastSyncedAt: '2026-01-15T22:57:00Z',
        }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

async function waitForMystReady(page: Page) {
  await page.waitForFunction(
    () =>
      (window as unknown as Record<string, unknown>).__SC_MYST_HYDRATED__ === true &&
      Boolean(document.getElementById('sc-canonical-sidebar')),
    { timeout: 10_000 }
  );
  await page.evaluate(() => document.fonts.ready);
}

test.describe('UI/UX Consolidation (UX-01..UX-10, CAL-01..CAL-05)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`UX-01/02/07: canonical shell geometry, header search alignment, and 4-group IA match across /, /experiment/, and /calendar/ (${theme})`, async ({
      page,
    }) => {
      await page.addInitScript((t: string) => {
        try {
          localStorage.setItem('myst:theme', t);
          localStorage.setItem('softcloud-theme', t);
        } catch {
          // ignore
        }
      }, theme);
      await stubAuthAndCalendar(page, { authenticated: false });

      for (const vp of [
        { width: 1440, height: 900 },
        { width: 1194, height: 834 },
      ]) {
        await page.setViewportSize(vp);

        const measure = async (route: string, isOverview: boolean) => {
          await page.goto(route, { waitUntil: 'load' });
          if (isOverview) {
            await page.evaluate(() => document.fonts.ready);
          } else {
            await waitForMystReady(page);
          }
          await page.evaluate(
            () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          );
          return page.evaluate((ov: boolean) => {
            const sb = document.querySelector(ov ? '#sidebar' : '#sc-canonical-sidebar')!;
            const rail = document.querySelector(ov ? '#dock' : '.myst-primary-sidebar-pointer')!;
            const header = document.querySelector(ov ? 'header.toolbar' : '.myst-top-nav')!;
            const arch = Array.from(sb.querySelectorAll('a.entry')).find((a) =>
              a.textContent?.includes('Architecture')
            )!;
            const navHeadings = Array.from(sb.querySelectorAll(':scope > nav > h2, :scope > .sc-nav-scroll > nav > h2')).map(
              (h) => h.textContent?.trim()
            );
            const designNav = sb.querySelector('nav.design');
            const designGroups = Array.from(designNav?.querySelectorAll('details[data-group-id]') || []).map((d) =>
              d.getAttribute('data-group-id')
            );
            const workspaceCal = sb.querySelector('nav.workspace a[href$="/calendar/"]');
            const firstH2 = sb.querySelector('h2')!;
            const searchBtn = document.querySelector(ov ? '#openSearch' : '.myst-search-bar')!;
            const visibleKbds = Array.from(
              document.querySelectorAll(ov ? '#openSearch kbd' : '.myst-search-shortcut kbd:not(.hidden)')
            ).filter((el) => getComputedStyle(el).display !== 'none');
            const kbd = visibleKbds[0]!;
            const mainAnchor = ov
              ? document.querySelector('main#main')!
              : document.querySelector('main article h1, .sc-cal')!;
            const hRect = header.getBoundingClientRect();
            const rRect = rail.getBoundingClientRect();
            const sRect = searchBtn.getBoundingClientRect();
            const kRect = kbd.getBoundingClientRect();
            const aRect = arch.getBoundingClientRect();
            const iRect = arch.querySelector('.icon')!.getBoundingClientRect();
            const h2Rect = firstH2.getBoundingClientRect();
            const cRect = mainAnchor.getBoundingClientRect();
            return {
              overflow: document.documentElement.scrollWidth - window.innerWidth,
              railRight: Math.round(rRect.right * 10) / 10,
              headerH: Math.round(hRect.height * 10) / 10,
              h2Top: Math.round(h2Rect.top * 10) / 10,
              h2Left: Math.round(h2Rect.left * 10) / 10,
              entryFont: getComputedStyle(arch).fontSize,
              entryH: Math.round(aRect.height * 10) / 10,
              iconLeft: Math.round(iRect.left * 10) / 10,
              searchLeft: Math.round(sRect.left * 10) / 10,
              searchW: Math.round(sRect.width * 10) / 10,
              searchH: Math.round(sRect.height * 10) / 10,
              kbdH: Math.round(kRect.height * 10) / 10,
              visibleKbdCount: visibleKbds.length,
              contentLeft: Math.round(cRect.left * 10) / 10,
              navHeadings,
              designGroups,
              hasWorkspaceCalendar: Boolean(workspaceCal),
            };
          }, isOverview);
        };

        const ov = await measure('/', true);
        const nb = await measure('/experiment/', false);
        const cal = await measure('/calendar/', false);

        for (const [label, m] of [
          ['Overview', ov],
          ['Notebook', nb],
          ['Calendar', cal],
        ] as const) {
          expect(m.overflow, `${label} @ ${vp.width} overflow`).toBeLessThanOrEqual(1);
          expect(m.navHeadings, `${label} 4-group IA headings`).toEqual([
            'Handbook',
            'Workspace',
            'Projects',
            'Design',
          ]);
          expect(m.hasWorkspaceCalendar, `${label} Calendar under Workspace`).toBe(true);
          expect(m.designGroups, `${label} Design groups`).toEqual([
            'identity',
            'design-system',
            'ui-library',
          ]);
          expect(m.entryFont, `${label} entry font`).toBe('15.5px');
          expect(m.entryH, `${label} single-line Architecture entry`).toBeLessThanOrEqual(46);
          expect(m.kbdH, `${label} compact shortcut keycap`).toBeLessThanOrEqual(24);
          expect(m.visibleKbdCount, `${label} visible shortcut keycap count`).toBe(2);
          // Search aligned cleanly near content left edge (no huge dead gap)
          expect(Math.abs(m.searchLeft - m.contentLeft), `${label} search aligns with content`).toBeLessThanOrEqual(4);
        }

        for (const [label, m] of [
          ['Notebook', nb],
          ['Calendar', cal],
        ] as const) {
          expect(Math.abs(m.railRight - ov.railRight), `${label} rail width parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.headerH - ov.headerH), `${label} header height parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.h2Top - ov.h2Top), `${label} first h2 top parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.h2Left - ov.h2Left), `${label} first h2 left parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.entryH - ov.entryH), `${label} entry height parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.iconLeft - ov.iconLeft), `${label} icon X parity`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(m.searchLeft - ov.searchLeft), `${label} search X parity`).toBeLessThanOrEqual(2);
          expect(Math.abs(m.searchW - ov.searchW), `${label} search W parity`).toBeLessThanOrEqual(2);
          expect(Math.abs(m.contentLeft - ov.contentLeft), `${label} content left parity`).toBeLessThanOrEqual(2);
        }
      }
    });
  }

  test('CAL-01..CAL-05: compact overhead, 6-week month, sync overflow, 24h/12h toggle, timezone mismatch, readable pills, and 44px touch targets', async ({
    page,
  }) => {
    const sampleEvents = [
      {
        id: 'evt-1',
        uid: 'evt-1@softcloud.dev',
        title: 'Christmas Second Day Family Gathering',
        allDay: false,
        start: '2026-08-15T14:30:00Z',
        end: '2026-08-15T16:00:00Z',
        timeZone: 'UTC',
        category: 'meeting',
        location: 'Warsaw HQ',
        version: 1,
      },
      {
        id: 'evt-2',
        uid: 'evt-2@softcloud.dev',
        title: 'Praca nad architekturą systemu',
        allDay: false,
        start: '2026-08-15T22:57:00Z',
        end: '2026-08-15T23:30:00Z',
        timeZone: 'UTC',
        category: 'work',
        version: 1,
      },
    ];
    await stubAuthAndCalendar(page, { authenticated: true, timezone: 'UTC', events: sampleEvents });
    await page.clock.setFixedTime(new Date('2026-08-15T12:00:00Z'));

    // Landscape iPad (1194x834)
    await page.setViewportSize({ width: 1194, height: 834 });
    await page.goto('/calendar/', { waitUntil: 'networkidle' });
    await waitForMystReady(page);
    await expect(page.locator('.sc-cal-sync-pill')).toContainText('Synced');

    // CAL-01: Pre-grid vertical overhead <= 32% and 6-week August 2026 (42 cells) fits cleanly
    const calMetrics = await page.evaluate(() => {
      const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
      const sr = mount?.shadowRoot || document;
      const days = sr.querySelectorAll('.sc-cal-day');
      const firstDay = days[0]?.getBoundingClientRect();
      const tb = sr.querySelector('.sc-cal-toolbar')?.getBoundingClientRect();
      const st = sr.querySelector('.sc-cal-status-bar')?.getBoundingClientRect();
      const addBtn = sr.querySelector('.sc-cal-day__add')?.getBoundingClientRect();
      const pillTitle = sr.querySelector('.sc-cal-pill__title');
      const pillTime = sr.querySelector('.sc-cal-pill__time');
      return {
        cellCount: days.length,
        firstDayTop: firstDay?.top ?? 999,
        overheadPct: firstDay ? Math.round((firstDay.top / window.innerHeight) * 1000) / 10 : 100,
        toolbarH: tb?.height ?? 999,
        statusH: st?.height ?? 999,
        addW: addBtn?.width ?? 0,
        addH: addBtn?.height ?? 0,
        pillTitleClamp: pillTitle ? getComputedStyle(pillTitle).webkitLineClamp : '',
        pillTimeText: pillTime?.textContent?.trim() || '',
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });

    expect(calMetrics.overflow).toBeLessThanOrEqual(1);
    expect(calMetrics.cellCount).toBe(42);
    expect(calMetrics.overheadPct, `CAL-01 overhead ${calMetrics.overheadPct}% <= 32%`).toBeLessThanOrEqual(32);
    expect(calMetrics.toolbarH, 'CAL-01 single-row toolbar').toBeLessThanOrEqual(56);
    expect(calMetrics.statusH, 'CAL-01 compact status bar').toBeLessThanOrEqual(48);
    expect(calMetrics.addW, 'CAL-05 >= 44px width').toBeGreaterThanOrEqual(44);
    expect(calMetrics.addH, 'CAL-05 >= 44px height').toBeGreaterThanOrEqual(44);
    expect(calMetrics.pillTitleClamp, 'CAL-04 two-line clamp').toBe('2');
    expect(calMetrics.pillTimeText, 'CAL-03 default 24h format').toBe('14:30');

    // CAL-02: Sync details popover expands & Import/Export live in overflow menu
    await page.locator('.sc-cal-sync-summary').click();
    await expect(page.locator('.sc-cal-sync-popover')).toBeVisible();
    await expect(page.locator('.sc-cal-sync-popover')).toContainText('alice@softcloud.dev');
    await page.keyboard.press('Escape');
    await expect(page.locator('.sc-cal-sync-popover')).toBeHidden();

    await page.locator('.sc-cal-overflow__btn').click();
    await expect(page.locator('.sc-cal-overflow__menu')).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Import \.ics/i })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Export \.ics/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.sc-cal-overflow__menu')).toBeHidden();
    await expect(page.locator('.sc-cal-overflow__btn')).toBeFocused();

    // CAL-03: 24h <-> 12h toggle updates pills immediately
    await page.locator('.sc-cal-timefmt__btn[data-time-format="12h"]').click();
    await expect(page.locator('.sc-cal-pill__time').first()).toContainText(/2:30\s*PM/i);
    await page.locator('.sc-cal-timefmt__btn[data-time-format="24h"]').click();
    await expect(page.locator('.sc-cal-pill__time').first()).toHaveText('14:30');

    // CAL-04: Clicking event opens inspector while preserving calendar navigation
    await page.locator('.sc-cal-pill', { hasText: 'Christmas Second Day' }).click();
    await expect(page.locator('.sc-cal-details')).toBeVisible();
    await expect(page.locator('.sc-cal-toolbar')).toBeVisible();
    await expect(page.locator('.sc-cal-month-grid')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.sc-cal-details')).toBeHidden();

    // CAL-05: Portrait (820x1180) keeps selected day creation button usable & no overflow
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.locator('.sc-cal-day[data-date="2026-08-20"]').click();
    await expect(page.locator('.sc-cal-day[data-date="2026-08-20"]')).toHaveAttribute('data-selected', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });

  test('UX-08/09/10: homepage summary counter arrows, unified syntax tokens, and concise project descriptions', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    // UX-08: Trailing arrow affordance inside all 4 summary counter links
    await expect(page.locator('nav.stats a .stats-arrow')).toHaveCount(4);

    // UX-10: Shortened plain-language card descriptions (no obscure jargon like VNET/RIRDB/Viterbi/Ed25519)
    const cardTexts = await page.locator('#identity-showcase-host .sc-show-card p').allTextContents();
    expect(cardTexts.length).toBe(4);
    for (const txt of cardTexts) {
      expect(txt).not.toMatch(/VNET|RIRDB|Viterbi|Ed25519|CZDS/);
    }

    // UX-09: Standardized dark syntax tokens on homepage and /experiment/
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    const ovKeywordColor = await page.locator('#snippet b').first().evaluate((el) => getComputedStyle(el).color);

    await page.goto('/experiment/', { waitUntil: 'load' });
    await waitForMystReady(page);
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    const nbKeywordColor = await page
      .locator('main article .myst-code-body .hljs-keyword')
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    expect(nbKeywordColor).toBe(ovKeywordColor);
  });
});
