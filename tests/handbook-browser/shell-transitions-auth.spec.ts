import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';
import { spawn } from 'node:child_process';
import net from 'node:net';

let mockUrl = '';
let mockProc: ReturnType<typeof spawn> | null = null;

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForServer(url: string, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(`${url}/v1/auth/session`);
      if (resp.ok) return;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Mock server did not start at ${url}`);
}

const TELEMETRY_INIT_SCRIPT = (apiBaseUrl: string) => {
  (window as unknown as Record<string, unknown>).__SC_ACCOUNT_CONFIG__ = {
    apiBaseUrl,
    realm: 'softcloud.dev',
    authMode: 'bff-credentials',
    freeipaPortalUrl: 'https://ipa.softcloud.dev/ipa/ui',
    syncIntervalMs: 60000,
  };

  const state = {
    clsSupported: false,
    clsTotal: 0,
    authSamples: [] as Array<{ t: number; text: string | null; authState: string | null }>,
    lastAuthKey: '',
    stepStart: performance.now(),
  };
  (window as unknown as Record<string, unknown>).__SC_M6_TELEMETRY__ = state;
  (window as unknown as Record<string, unknown>).__SC_M6_RESET__ = () => {
    state.clsTotal = 0;
    state.authSamples = [];
    state.lastAuthKey = '';
    state.stepStart = performance.now();
  };

  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          state.clsTotal += entry.value;
        }
      }
    });
    po.observe({ type: 'layout-shift', buffered: true });
    state.clsSupported = true;
  } catch {
    state.clsSupported = false;
  }

  const recordAuth = () => {
    const trigger = document.querySelector('#sc-account-trigger');
    const text = trigger ? (trigger.textContent || '').replace(/\s+/g, ' ').trim() : null;
    const authState = trigger?.getAttribute('data-auth-state') || null;
    const key = `${text}|${authState}`;
    if (key !== state.lastAuthKey) {
      state.lastAuthKey = key;
      state.authSamples.push({ t: Math.round(performance.now() - state.stepStart), text, authState });
    }
  };

  const install = () => {
    if (!document.documentElement) {
      requestAnimationFrame(install);
      return;
    }
    recordAuth();
    new MutationObserver(recordAuth).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-auth-state'],
    });
    let frames = 0;
    const tick = () => {
      recordAuth();
      frames += 1;
      if (frames < 45) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  install();
};

function attachErrorCollector(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const onPageError = (err: Error) => pageErrors.push(err.message);
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  return {
    assertClean(contextLabel: string) {
      expect(pageErrors, `${contextLabel}: zero pageerror`).toEqual([]);
      expect(consoleErrors, `${contextLabel}: zero console.error / React #418`).toEqual([]);
    },
    dispose() {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
    },
  };
}

async function waitPageReady(page: Page, { expectMyst = true, expectUser = true } = {}) {
  await page.waitForLoadState('domcontentloaded');
  if (expectMyst) {
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>).__SC_MYST_HYDRATED__ === true, {
      timeout: 10_000,
    });
  }
  await page.waitForFunction(() => (document.fonts ? document.fonts.ready.then(() => true) : true));
  if (expectUser) {
    await expect(page.locator('#sc-account-trigger')).toContainText(/alice/i, { timeout: 10_000 });
  } else {
    await expect(page.locator('#sc-account-trigger')).toBeVisible({ timeout: 10_000 });
  }
}

async function assertZeroSignInFlash(page: Page, label: string) {
  const samples = await page.evaluate(() => {
    const st = (window as unknown as Record<string, unknown>).__SC_M6_TELEMETRY__ as
      | { authSamples: Array<{ t: number; text: string | null; authState: string | null }> }
      | undefined;
    return st?.authSamples ?? [];
  });
  const signInHits = samples.filter((s) => /sign in|zaloguj|anmelden|iniciar|connexion/i.test(s.text || ''));
  expect(signInHits, `${label}: authenticated user must never see "Sign in"`).toEqual([]);
}

async function assertClsBelow(page: Page, maxCls: number, label: string) {
  const res = await page.evaluate(() => {
    const st = (window as unknown as Record<string, unknown>).__SC_M6_TELEMETRY__ as
      | { clsSupported: boolean; clsTotal: number }
      | undefined;
    return st ?? { clsSupported: false, clsTotal: 0 };
  });
  if (res.clsSupported) {
    expect(res.clsTotal, `${label}: CLS must remain < ${maxCls}`).toBeLessThan(maxCls);
  }
}

async function openDrawerIfCollapsed(page: Page) {
  const mystToggle = page.locator('button.myst-top-nav-menu-button[aria-controls="myst-primary-sidebar"]');
  if (await mystToggle.isVisible().catch(() => false)) {
    if ((await mystToggle.getAttribute('aria-expanded')) !== 'true') {
      await mystToggle.click();
    }
    await expect(page.locator('#sc-canonical-sidebar')).toBeVisible();
    return;
  }
  const overviewToggle = page.locator('#openNav');
  if (await overviewToggle.isVisible().catch(() => false)) {
    await overviewToggle.click();
    await expect(page.locator('#sidebar')).toBeVisible();
  }
}

async function signInFromCalendarGate(page: Page) {
  await page.locator('.sc-cal-gate').getByRole('button', { name: 'Sign in with FreeIPA' }).click();
  await page.locator('#sc-auth-username').fill('alice');
  await page.locator('#sc-auth-password').fill('softcloud-dev-pass');
  await page.locator('.sc-auth-submit').click();
  await expect(page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check' })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#sc-account-trigger')).toContainText(/alice/i);
}

test.beforeAll(async () => {
  const port = await getFreePort();
  mockUrl = `http://127.0.0.1:${port}`;
  mockProc = spawn(process.execPath, ['scripts/mock-account-server.mjs'], {
    env: { ...process.env, PORT: String(port), ALLOWED_ORIGIN: 'http://127.0.0.1:4174' },
    stdio: 'ignore',
  });
  await waitForServer(mockUrl);
});

test.afterAll(() => {
  mockProc?.kill();
  mockProc = null;
});

test.beforeEach(async ({ page }) => {
  await fetch(`${mockUrl}/__test__/reset`, { method: 'POST' });
  await page.addInitScript(TELEMETRY_INIT_SCRIPT, mockUrl);
});

test('AC full flow & Back/Forward: shell persistence, auth continuity, sidebar/CONTENTS, Calendar, and low CLS', async ({ page }) => {
  test.setTimeout(90_000);
  const errs = attachErrorCollector(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Calendar (unauth -> auth -> wide layout & hidden doc actions)
  await page.goto('/calendar/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: false });
  await expect(page.locator('.myst-fm-block-header')).toBeHidden();
  await signInFromCalendarGate(page);
  await expect(page.locator('.sc-cal-sync-pill')).toContainText('Synced');

  // Assert Calendar uses wide available content space and releases outline column
  const calGeometry = await page.evaluate(() => {
    const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
    const root = mount?.shadowRoot || document;
    const cal = root.querySelector('.sc-cal');
    const outlineItems = document.querySelectorAll('nav.myst-outline li').length;
    return {
      calWidth: cal ? Math.round(cal.getBoundingClientRect().width) : 0,
      outlineItems,
    };
  });
  expect(calGeometry.outlineItems).toBe(0);
  expect(calGeometry.calWidth, 'Calendar must span wide content region rather than 60ch').toBeGreaterThan(720);

  // 2. Open event details -> collapsed diagnostics -> Edit -> Save -> observe zero-reflow sync
  await page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check' }).click();
  const details = page.locator('.sc-cal-details');
  await expect(details).toBeVisible();
  const diagnostics = details.locator('details.sc-cal-diagnostics');
  await expect(diagnostics).toBeAttached();
  await expect(diagnostics).not.toHaveAttribute('open', '');

  // Ensure details panel does not overlap calendar grid on wide desktop container
  const overlap = await page.evaluate(() => {
    const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
    const root = mount?.shadowRoot || document;
    const grid = root.querySelector('.sc-cal-month-grid')?.getBoundingClientRect();
    const det = root.querySelector('.sc-cal-details')?.getBoundingClientRect();
    if (!grid || !det) return true;
    return !(det.left >= grid.right - 1 || det.top >= grid.bottom - 1);
  });
  expect(overlap, 'Docked event details must not overlap month grid on wide layout').toBe(false);

  const syncBoxSnapshot = () =>
    page.evaluate(() => {
      const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
      const root = mount?.shadowRoot || document;
      const tb = root.querySelector('.sc-cal-toolbar')?.getBoundingClientRect();
      const sb = root.querySelector('.sc-cal-status-bar')?.getBoundingClientRect();
      const grid = root.querySelector('.sc-cal-month-grid')?.getBoundingClientRect();
      const syncBtn = Array.from(root.querySelectorAll('button')).find((b) => /Sync now/i.test(b.textContent || ''))?.getBoundingClientRect();
      return {
        tbH: tb ? Math.round(tb.height) : 0,
        sbH: sb ? Math.round(sb.height) : 0,
        gridY: grid ? Math.round(grid.y) : 0,
        syncBtnX: syncBtn ? Math.round(syncBtn.x) : 0,
        syncBtnY: syncBtn ? Math.round(syncBtn.y) : 0,
      };
    });

  const beforeSaveBoxes = await syncBoxSnapshot();
  await details.getByRole('button', { name: 'Edit' }).click();
  await page.locator('#sc-cal-f-title').fill('FreeIPA Replica Check (Edited)');
  await page.getByRole('button', { name: 'Save event' }).click();

  const duringSaveBoxes = await syncBoxSnapshot();
  await expect(page.locator('.sc-cal-sync-pill')).toContainText('Synced');
  const afterSyncBoxes = await syncBoxSnapshot();

  for (const probe of [duringSaveBoxes, afterSyncBoxes]) {
    expect(Math.abs(probe.tbH - beforeSaveBoxes.tbH)).toBeLessThanOrEqual(1);
    expect(Math.abs(probe.sbH - beforeSaveBoxes.sbH)).toBeLessThanOrEqual(1);
    expect(Math.abs(probe.gridY - beforeSaveBoxes.gridY)).toBeLessThanOrEqual(1);
    expect(Math.abs(probe.syncBtnX - beforeSaveBoxes.syncBtnX)).toBeLessThanOrEqual(1);
    expect(Math.abs(probe.syncBtnY - beforeSaveBoxes.syncBtnY)).toBeLessThanOrEqual(1);
  }
  await details.getByRole('button', { name: 'Close event details' }).click();

  // 3. Calendar -> Architecture & Specification (same-locale SPA navigation)
  await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
  const tArch = Date.now();
  await page.locator('#sc-canonical-sidebar a[href="/architecture/"]').click();
  await expect(page).toHaveURL(/\/architecture\/?$/);
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  expect(Date.now() - tArch).toBeLessThan(2000);
  await assertZeroSignInFlash(page, 'Calendar -> Architecture');
  await assertClsBelow(page, 0.01, 'Architecture');

  // 4. Expand navigation groups, verify Design System child label & scroll sidebar
  for (const gid of ['guides', 'notebooks', 'identity', 'design-system']) {
    const det = page.locator(`#sc-canonical-sidebar details[data-group-id="${gid}"]`);
    if (!(await det.evaluate((el) => (el as HTMLDetailsElement).open))) {
      await det.locator('> summary').click();
    }
  }
  await expect(
    page.locator('#sc-canonical-sidebar details[data-group-id="design-system"] .children a').first()
  ).toHaveText('Design System overview');

  const savedSidebarScroll = await page.evaluate(() => {
    const nav = document.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav') as HTMLElement | null;
    if (!nav) return 0;
    nav.scrollTop = 180;
    return Math.round(nav.scrollTop);
  });
  expect(savedSidebarScroll, 'Sidebar scroll container (.myst-primary-sidebar-nav) must scroll > 0').toBeGreaterThan(0);

  // Check CONTENTS scroll-driven active tracking across multiple headings on /architecture/
  await page.evaluate(() => window.scrollTo(0, 450));
  await page.waitForTimeout(200);
  const outlineHeading1 = await page.evaluate(() => {
    const active = document.querySelector('article nav.myst-outline [aria-current="location"]');
    return active?.getAttribute('href') || '';
  });
  expect(outlineHeading1).toMatch(/^#/);

  await page.evaluate(() => window.scrollTo(0, 2600));
  await page.waitForTimeout(250);
  const outlineBeforeSidebarInteract = await page.evaluate(() => {
    const list = document.querySelector('article nav.myst-outline .CollapsibleContent');
    const active = document.querySelector('article nav.myst-outline [aria-current="location"]');
    return { scrollTop: list ? list.scrollTop : 0, href: active?.getAttribute('href') || '' };
  });
  expect(outlineBeforeSidebarInteract.href).toMatch(/^#/);
  expect(outlineBeforeSidebarInteract.href).not.toBe(outlineHeading1);

  await page.locator('#sc-canonical-sidebar details[data-group-id="ui-library"] > summary').click();
  await page.waitForTimeout(150);
  const outlineAfterSidebarInteract = await page.evaluate(() => {
    const list = document.querySelector('article nav.myst-outline .CollapsibleContent');
    const active = document.querySelector('article nav.myst-outline [aria-current="location"]');
    return { scrollTop: list ? list.scrollTop : 0, href: active?.getAttribute('href') || '' };
  });
  expect(outlineAfterSidebarInteract.href).toBe(outlineBeforeSidebarInteract.href);
  expect(Math.abs(outlineAfterSidebarInteract.scrollTop - outlineBeforeSidebarInteract.scrollTop)).toBeLessThanOrEqual(2);

  // 5. Design System -> Components: verify expanded groups, scrollTop & ancestor-active state
  await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
  await page.locator('#sc-canonical-sidebar details[data-group-id="design-system"] a[href="/design-system/components/"]').click();
  await expect(page).toHaveURL(/\/design-system\/components\/?$/);
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  await assertZeroSignInFlash(page, 'Architecture -> Components');

  const sidebarState = await page.evaluate(() => {
    const nav = document.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav') as HTMLElement | null;
    const openIds = Array.from(document.querySelectorAll('#sc-canonical-sidebar details[data-group-id]'))
      .filter((d) => (d as HTMLDetailsElement).open)
      .map((d) => d.getAttribute('data-group-id'));
    const dsDetails = document.querySelector('#sc-canonical-sidebar details[data-group-id="design-system"]')!;
    const dsStyles = getComputedStyle(dsDetails);
    const pseudoAfter = getComputedStyle(dsDetails.querySelector('summary')!, '::after').content;
    return {
      openIds,
      scrollTop: nav ? Math.round(nav.scrollTop) : 0,
      ancestorAttr: dsDetails.getAttribute('data-sc-ancestor-active'),
      borderWidth: parseFloat(dsStyles.borderTopWidth),
      pseudoAfter,
    };
  });
  expect(sidebarState.openIds).toEqual(expect.arrayContaining(['guides', 'notebooks', 'identity', 'design-system', 'ui-library']));
  expect(sidebarState.scrollTop, 'Sidebar scrollTop preserved after route transition').toBeGreaterThan(0);
  expect(sidebarState.ancestorAttr).toBe('true');
  expect(sidebarState.borderWidth, 'WA native.css details border must be reset').toBe(0);
  expect(sidebarState.pseudoAfter === 'none' || sidebarState.pseudoAfter === '""').toBe(true);

  // 6. Design System -> Unified Tokens + Breadcrumb + Account/Language menus
  await page.locator('#sc-canonical-sidebar details[data-group-id="design-system"] a[href="/design-system/tokens/"]').click();
  await expect(page).toHaveURL(/\/design-system\/tokens\/?$/);
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  await assertZeroSignInFlash(page, 'Components -> Unified Tokens');

  // Verify clickable "Design System" parent breadcrumb & Home icon width stability
  await expect(page.locator('nav.sc-breadcrumbs a', { hasText: /^Design System$/ })).toHaveAttribute('href', /^\/design-system\/?$/);
  const homeBox = await page.locator('nav.sc-breadcrumbs .sc-breadcrumbs__item').first().boundingBox();
  expect(homeBox).not.toBeNull();
  expect(homeBox!.width).toBeLessThanOrEqual(48);

  // Open Account & Language selectors cleanly
  await page.locator('#sc-account-trigger').click();
  await expect(page.locator('#sc-account-dropdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sc-account-dropdown')).toBeHidden();

  await page.locator('.sc-lang-trigger').click();
  await expect(page.locator('.sc-lang-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sc-lang-panel')).toBeHidden();

  // 7. Return to Calendar -> Overview -> Back to Calendar
  await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
  await page.locator('#sc-canonical-sidebar a[href="/calendar/"]').click();
  await expect(page).toHaveURL(/\/calendar\/?$/);
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  await assertZeroSignInFlash(page, 'Tokens -> Calendar');
  await expect(page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check (Edited)' })).toBeVisible();

  await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
  await page.locator('#sc-canonical-sidebar a[href="/"], #sc-canonical-sidebar a[href="/index.html"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  await waitPageReady(page, { expectMyst: false, expectUser: true });
  await assertZeroSignInFlash(page, 'Calendar -> Overview');
  await assertClsBelow(page, 0.01, 'Overview');

  await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
  await page.locator('#sidebar a:has(.icon.calendar)').first().click();
  await expect(page).toHaveURL(/\/calendar\/?$/);
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  await assertZeroSignInFlash(page, 'Overview -> Calendar');
  await assertClsBelow(page, 0.01, 'Calendar after Overview');

  // 8. Repeat using browser Back/Forward navigation + verify persisted sidebar scrollTop
  for (const navStep of [
    { label: 'Back -> Overview', fn: () => page.goBack(), url: /\/$/, myst: false },
    { label: 'Back -> Calendar', fn: () => page.goBack(), url: /\/calendar\/?$/, myst: true },
    { label: 'Back -> Tokens', fn: () => page.goBack(), url: /\/design-system\/tokens\/?$/, myst: true, checkSidebarScroll: true },
    { label: 'Forward -> Calendar', fn: () => page.goForward(), url: /\/calendar\/?$/, myst: true },
    { label: 'Forward -> Overview', fn: () => page.goForward(), url: /\/$/, myst: false },
    { label: 'Forward -> Calendar', fn: () => page.goForward(), url: /\/calendar\/?$/, myst: true },
  ]) {
    await page.evaluate(() => (window as unknown as Record<string, () => void>).__SC_M6_RESET__?.());
    await navStep.fn();
    await expect(page).toHaveURL(navStep.url);
    await waitPageReady(page, { expectMyst: navStep.myst, expectUser: true });
    await assertZeroSignInFlash(page, navStep.label);
    if (navStep.checkSidebarScroll) {
      const sbScroll = await page.evaluate(() => {
        const nav = document.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav') as HTMLElement | null;
        return nav ? Math.round(nav.scrollTop) : 0;
      });
      expect(sbScroll, `${navStep.label}: sidebar scrollTop preserved across Back/Forward`).toBeGreaterThan(0);
    }
  }

  errs.assertClean('AC full flow & Back/Forward');
  errs.dispose();
});

test('Shell geometry parity across Overview and MyST subpages at desktop, tablet, and mobile widths', async ({ page }) => {
  test.setTimeout(90_000);
  const routes = ['/', '/calendar/', '/architecture/', '/design-system/', '/design-system/tokens/'];
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1024, height: 1366 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(vp);
    const measurements: Array<{
      route: string;
      headerH: number;
      logoW: number;
      logoH: number;
      sidebarVisible: boolean;
      drawerBtnVisible: boolean;
      langCurrentVisible: boolean;
      isMyst: boolean;
      themeHit: { w: number; h: number };
      langHit: { w: number; h: number };
      accHit: { w: number; h: number };
      searchHit: { w: number; h: number };
    }> = [];

    for (const route of routes) {
      await page.goto(route, { waitUntil: 'load' });
      await waitPageReady(page, { expectMyst: route !== '/', expectUser: false });

      const m = await page.evaluate(() => {
        const hdr = document.querySelector('header.toolbar, nav.myst-top-nav-bar');
        const sb = document.querySelector('#dock #sidebar, #myst-primary-sidebar');
        const drawerBtn = document.querySelector('#openNav, button.myst-top-nav-menu-button');
        const logo = document.querySelector('#sidebar .logo img, .mobile-logo .logo img, nav.myst-top-nav-bar a.myst-home-link img');
        const theme = document.querySelector('#theme, .myst-theme-button');
        const lang = document.querySelector('#langButton, .sc-lang-trigger');
        const langCurrent = document.querySelector('.sc-lang-trigger .sc-lang-current');
        const acc = document.querySelector('#sc-account-trigger');
        const search = document.querySelector('#openSearch, .myst-search-bar');
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const sbRect = sb?.getBoundingClientRect();
        const dbRect = drawerBtn?.getBoundingClientRect();
        const hitBox = (el: Element | null) => {
          if (!el) return { w: 0, h: 0 };
          const r = el.getBoundingClientRect();
          const afterCs = getComputedStyle(el, '::after');
          const aw = afterCs.content !== 'none' && afterCs.position === 'absolute' ? parseFloat(afterCs.width) || 0 : 0;
          const ah = afterCs.content !== 'none' && afterCs.position === 'absolute' ? parseFloat(afterCs.height) || 0 : 0;
          return { w: Math.round(Math.max(r.width, aw)), h: Math.round(Math.max(r.height, ah)) };
        };
        const logoR = logo?.getBoundingClientRect();
        const langCurrentVisible = Boolean(
          langCurrent && getComputedStyle(langCurrent).display !== 'none' && langCurrent.getBoundingClientRect().width > 0
        );
        return {
          overflow,
          headerH: hdr ? Math.round(hdr.getBoundingClientRect().height) : 0,
          logoW: logoR ? Math.round(logoR.width) : 0,
          logoH: logoR ? Math.round(logoR.height) : 0,
          sidebarVisible: Boolean(sbRect && sbRect.width > 0 && getComputedStyle(sb!).display !== 'none' && getComputedStyle(sb!).visibility !== 'hidden'),
          drawerBtnVisible: Boolean(dbRect && dbRect.width > 0 && getComputedStyle(drawerBtn!).display !== 'none'),
          langCurrentVisible,
          isMyst: !document.documentElement.hasAttribute('data-sc-overview-shell'),
          themeHit: hitBox(theme),
          langHit: hitBox(lang),
          accHit: hitBox(acc),
          searchHit: hitBox(search),
        };
      });

      expect(m.overflow, `${route} at ${vp.width}px horizontal overflow`).toBeLessThanOrEqual(1);
      measurements.push({ route, ...m });
    }

    const expectedHeaderH = measurements[0].headerH;
    const expectedSidebarVisible = vp.width >= 1024;
    const expectedDrawerBtnVisible = vp.width < 1024;
    const expectedLogoW = measurements[0].logoW;
    const expectedLogoH = measurements[0].logoH;
    for (const m of measurements) {
      expect(Math.abs(m.headerH - expectedHeaderH), `${m.route}@${vp.width} header height parity`).toBeLessThanOrEqual(2);
      expect(m.sidebarVisible, `${m.route}@${vp.width} unified 1024px rail visibility`).toBe(expectedSidebarVisible);
      expect(m.drawerBtnVisible, `${m.route}@${vp.width} unified 1024px drawer button visibility`).toBe(expectedDrawerBtnVisible);
      if (m.isMyst) {
        expect(m.langCurrentVisible, `${m.route}@${vp.width} .sc-lang-current visibility (>= 380px)`).toBe(vp.width >= 380);
      }
      if (expectedLogoW > 0 && m.logoW > 0) {
        expect(Math.abs(m.logoW - expectedLogoW), `${m.route}@${vp.width} logo width parity`).toBeLessThanOrEqual(2);
        expect(Math.abs(m.logoH - expectedLogoH), `${m.route}@${vp.width} logo height parity`).toBeLessThanOrEqual(2);
      }
      expect(m.themeHit.w, `${m.route}@${vp.width} theme hit width >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.themeHit.h, `${m.route}@${vp.width} theme hit height >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.langHit.w, `${m.route}@${vp.width} lang hit width >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.langHit.h, `${m.route}@${vp.width} lang hit height >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.searchHit.w, `${m.route}@${vp.width} search hit width >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.searchHit.h, `${m.route}@${vp.width} search hit height >= 44px`).toBeGreaterThanOrEqual(44);
      expect(m.accHit.h, `${m.route}@${vp.width} account hit height >= 40px`).toBeGreaterThanOrEqual(40);
    }
  }
});

test('Responsive card grids, table typography, and no mid-token identifier breaks on Design System', async ({ page }) => {
  for (const vp of [
    { width: 820, height: 1180 },
    { width: 1024, height: 1366 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(vp);

    // /design-system/ releases empty outline column & scales grid via container width
    await page.goto('/design-system/', { waitUntil: 'load' });
    await waitPageReady(page, { expectMyst: true, expectUser: false });
    const dsMetrics = await page.evaluate(() => {
      const grid = document.querySelector('.myst-grid');
      const cols = grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length : 0;
      const gridW = grid ? Math.round(grid.getBoundingClientRect().width) : 0;
      return {
        cols,
        gridW,
        outlineCount: document.querySelectorAll('nav.myst-outline li').length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(dsMetrics.outlineCount).toBe(0);
    expect(dsMetrics.overflow).toBeLessThanOrEqual(1);
    if (dsMetrics.gridW < 864) {
      expect(dsMetrics.cols, `Grid width ${dsMetrics.gridW}px must not squeeze 3 columns`).toBeLessThanOrEqual(2);
    }

    // /design-system/tokens/ table code typography & no break-all
    await page.goto('/design-system/tokens/', { waitUntil: 'load' });
    await waitPageReady(page, { expectMyst: true, expectUser: false });
    const tbl = await page.evaluate(() => {
      const code = document.querySelector('main article table td code');
      const cell = document.querySelector('main article table td');
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        cellSize: cell ? parseFloat(getComputedStyle(cell).fontSize) : 0,
        codeSize: code ? parseFloat(getComputedStyle(code).fontSize) : 0,
        wordBreak: code ? getComputedStyle(code).wordBreak : '',
      };
    });
    expect(tbl.overflow).toBeLessThanOrEqual(1);
    expect(tbl.codeSize, `Table code font size at ${vp.width}px`).toBeGreaterThanOrEqual(13.5);
    expect(tbl.wordBreak).not.toBe('break-all');
  }
});

test('Auth unresolved/error states, Calendar Sync error reflow, throttled network continuity, and cached Calendar events', async ({ page }) => {
  // 1. Unresolved state without hint must unconditionally show data-auth-state="unresolved" and NEVER "Sign in"
  let releaseSession!: () => void;
  const sessionHeld = new Promise<void>((res) => {
    releaseSession = res;
  });
  let sessionRouteResolved = false;
  await page.route(`${mockUrl}/v1/auth/session`, async (route) => {
    await sessionHeld;
    sessionRouteResolved = true;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const trigger = page.locator('#sc-account-trigger');
  await expect(trigger).toBeAttached();
  expect(sessionRouteResolved).toBe(false);
  await expect(trigger).toHaveAttribute('data-auth-state', 'unresolved');
  const unresolvedText = ((await trigger.textContent()) || '').trim();
  expect(unresolvedText).not.toMatch(/sign in/i);
  releaseSession();
  await expect(trigger).toContainText(/Sign in/i, { timeout: 5000 });
  await page.unroute(`${mockUrl}/v1/auth/session`);

  // 2. Auth error without hint shows actionable error/Sign in trigger (not stuck unresolved)
  await page.route(`${mockUrl}/v1/auth/session`, (route) => route.abort('failed'));
  await page.goto('/calendar/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: false });
  await expect(page.locator('#sc-account-trigger')).toHaveAttribute('data-auth-state', 'error');
  await expect(page.locator('#sc-account-trigger')).toBeEnabled();
  await page.unroute(`${mockUrl}/v1/auth/session`);

  // 3. Sign in on Calendar -> verify Sync error causes <= 1px reflow & keeps events visible -> throttled + error session check
  await page.goto('/calendar/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: false });
  await signInFromCalendarGate(page);

  const measureBoxes = () =>
    page.evaluate(() => {
      const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
      const root = mount?.shadowRoot || document;
      const tb = root.querySelector('.sc-cal-toolbar')?.getBoundingClientRect();
      const sb = root.querySelector('.sc-cal-status-bar')?.getBoundingClientRect();
      const grid = root.querySelector('.sc-cal-month-grid')?.getBoundingClientRect();
      return {
        tbH: tb ? Math.round(tb.height) : 0,
        sbH: sb ? Math.round(sb.height) : 0,
        gridY: grid ? Math.round(grid.y) : 0,
      };
    });
  const beforeErr = await measureBoxes();
  await page.route(`${mockUrl}/v1/calendar/**`, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"sync failed"}' })
  );
  await page.locator('.sc-cal-status-bar').getByRole('button', { name: 'Sync now' }).click();
  await expect(page.locator('.sc-cal-sync-pill')).toContainText(/error/i);
  const afterErr = await measureBoxes();
  expect(Math.abs(afterErr.tbH - beforeErr.tbH)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterErr.sbH - beforeErr.sbH)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterErr.gridY - beforeErr.gridY)).toBeLessThanOrEqual(1);
  await expect(page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check' })).toBeVisible();
  await page.unroute(`${mockUrl}/v1/calendar/**`);

  await page.route(`${mockUrl}/v1/auth/session`, async (route) => {
    await new Promise((r) => setTimeout(r, 250));
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' });
  });
  await page.goto('/calendar/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: true });
  await assertZeroSignInFlash(page, 'Throttled error with valid auth hint');
  await expect(page.locator('#sc-account-trigger')).toHaveAttribute('data-auth-state', /(stale|verifying)/);
  await expect(page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check' })).toBeVisible();
});

test('Calendar virtual-keyboard viewport resize (including visualViewport offsetTop > 0) keeps Save event accessible; reduced motion respected', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/calendar/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: false });
  await signInFromCalendarGate(page);

  await page.locator('.sc-cal-pill', { hasText: 'FreeIPA Replica Check' }).click();
  await page.locator('.sc-cal-details').getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('#sc-cal-f-title')).toBeVisible();

  // Simulate virtual keyboard opening (height drops 844 -> 420)
  await page.setViewportSize({ width: 390, height: 420 });
  await page.waitForTimeout(200);

  const kbMetrics = await page.evaluate(() => {
    const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
    const root = mount?.shadowRoot || document;
    const title = root.querySelector('#sc-cal-f-title')!;
    const saveBtn = Array.from(root.querySelectorAll('button')).find((b) => /Save event/i.test(b.textContent || ''))!;
    const titleFont = parseFloat(getComputedStyle(title).fontSize);
    const saveRect = saveBtn.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    return {
      titleFont,
      saveInVp: saveRect.top >= 0 && saveRect.bottom <= window.innerHeight + 1,
      titleInVp: titleRect.top >= 0 && titleRect.bottom <= window.innerHeight + 1,
    };
  });
  expect(kbMetrics.titleFont, 'Mobile input font-size >= 16px prevents iOS zoom').toBeGreaterThanOrEqual(16);
  expect(kbMetrics.saveInVp, 'Sticky Save button must stay visible above virtual keyboard').toBe(true);
  expect(kbMetrics.titleInVp, 'Active title input must stay visible').toBe(true);

  // Also verify iOS Safari scrolled visualViewport (offsetTop > 0, height = 420)
  await page.locator('.sc-cal-dialog__foot').getByRole('button', { name: 'Cancel' }).click();
  const vvMocked = await page.evaluate(() => {
    const listeners = { resize: [] as EventListener[], scroll: [] as EventListener[] };
    const fakeVv = {
      width: 390,
      height: 420,
      offsetTop: 60,
      offsetLeft: 0,
      pageTop: 60,
      pageLeft: 0,
      scale: 1,
      addEventListener(type: string, fn: EventListener) {
        if (type === 'resize' || type === 'scroll') listeners[type].push(fn);
      },
      removeEventListener() {},
      dispatchEvent(ev: Event) {
        const list = listeners[ev.type as 'resize' | 'scroll'] || [];
        list.forEach((fn) => fn(ev));
        return true;
      },
    };
    try {
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: fakeVv });
      (window as unknown as Record<string, unknown>).__SC_FAKE_VV__ = fakeVv;
      return true;
    } catch {
      return false;
    }
  });
  await page.locator('.sc-cal-details').getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('#sc-cal-f-title')).toBeVisible();
  if (vvMocked) {
    const vvMetrics = await page.evaluate(() => {
      const fakeVv = (window as unknown as Record<string, EventTarget>).__SC_FAKE_VV__;
      fakeVv?.dispatchEvent(new Event('resize'));
      const mount = document.getElementById('sc-cal-mount') || document.querySelector('.myst-anywidget');
      const root = mount?.shadowRoot || document;
      const dlg = root.querySelector('.sc-cal-dialog');
      const r = dlg?.getBoundingClientRect();
      return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) } : null;
    });
    if (vvMetrics) {
      expect(vvMetrics.height).toBeLessThanOrEqual(420);
      expect(vvMetrics.bottom).toBeLessThanOrEqual(480);
    }
  }
});

test('3rd-level .sc-nav-sub expansion/selection on /components/* and Dark mode localized drawer navigation at 820px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/button/', { waitUntil: 'load' });
  await waitPageReady(page, { expectMyst: true, expectUser: false });

  // Verify 3rd-level .sc-nav-sub uses <div class="sc-nav-sub"><button class="sc-nav-sub-toggle"> and auto-expands active subgroup
  const subGroupCount = await page.locator('#sc-canonical-sidebar .sc-nav-sub button.sc-nav-sub-toggle').count();
  expect(subGroupCount, '3rd-level sidebar subgroups use .sc-nav-sub button.sc-nav-sub-toggle').toBeGreaterThan(0);
  const actionsSub = page.locator('#sc-canonical-sidebar .sc-nav-sub').filter({
    has: page.locator('a[href="/button/"]'),
  });
  await expect(actionsSub.locator('button.sc-nav-sub-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(actionsSub.locator('a[href="/button/"]')).toHaveClass(/\bselected\b/);

  // Toggle another 3rd-level group cleanly without altering parent <details>
  const formsToggle = page.locator('#sc-canonical-sidebar .sc-nav-sub button.sc-nav-sub-toggle').nth(1);
  const beforeExp = await formsToggle.getAttribute('aria-expanded');
  await formsToggle.click();
  await expect(formsToggle).toHaveAttribute('aria-expanded', beforeExp === 'true' ? 'false' : 'true');

  // Dark mode + localized drawer navigation at tablet 820px
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  for (const prefix of ['/pl', '/de', '/es', '/fr']) {
    await page.goto(`${prefix}/calendar/`, { waitUntil: 'load' });
    await waitPageReady(page, { expectMyst: true, expectUser: false });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await openDrawerIfCollapsed(page);
    const guidesGroup = page.locator('#sc-canonical-sidebar details[data-group-id="guides"]');
    if (!(await guidesGroup.evaluate((el) => (el as HTMLDetailsElement).open))) {
      await guidesGroup.locator('> summary').click();
    }
    await expect(guidesGroup.locator('a[data-sc-en-only="1"]').first()).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
