import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * R6 Automated WebKit Application Shell Regression Suite (R01–R12 / AS-01–AS-15)
 *
 * Preserves the baseline shellMetrics(header, rail, article, startsAtTop) contract,
 * probes routes H, V, A, E, D (+ de/fr locales, light/dark themes, B1/B2 sweeps,
 * rotation pairs, overlay lifecycle, search visualViewport bounds, 5x height cycles,
 * 5x code Wrap lines + Copy, deep links/outline, and 200% zoom/accessibility), and
 * emits structured per-run evidence rows into SC_WEBKIT_EVIDENCE_PATH.
 */

const EVIDENCE_PATH =
  process.env.SC_WEBKIT_EVIDENCE_PATH ||
  path.join(process.cwd(), 'test-results', 'webkit-evidence.json');

const BUILD_SHA = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
})();

interface ShellMetrics {
  overflow: number;
  drift: number;
  articleLeft: number;
  articleWidth: number;
  headerHeight: number;
  seam: number;
  leftGap: number;
  bottomGap: number;
}

interface RouteDef {
  id: string;
  path: string;
  isOverview: boolean;
  hasOutline: boolean;
  locale: string;
}

const CORE_ROUTES: readonly RouteDef[] = [
  { id: 'H', path: '/', isOverview: true, hasOutline: false, locale: 'en' },
  { id: 'V', path: '/video/', isOverview: false, hasOutline: true, locale: 'en' },
  { id: 'A', path: '/authoring-guide/', isOverview: false, hasOutline: true, locale: 'en' },
  { id: 'E', path: '/experiment/', isOverview: false, hasOutline: false, locale: 'en' },
  { id: 'D', path: '/design-tokens-preview/', isOverview: false, hasOutline: true, locale: 'en' },
];

const LOCALE_ROUTES: readonly RouteDef[] = [
  { id: 'H-de', path: '/de/', isOverview: true, hasOutline: false, locale: 'de' },
  { id: 'H-fr', path: '/fr/', isOverview: true, hasOutline: false, locale: 'fr' },
  { id: 'E-de', path: '/de/experiment/', isOverview: false, hasOutline: false, locale: 'de' },
  { id: 'A-de-sub', path: '/de/guides/', isOverview: false, hasOutline: true, locale: 'de' },
  { id: 'A-fr-sub', path: '/fr/guides/', isOverview: false, hasOutline: true, locale: 'fr' },
];

const SYNTHETIC_TOUCH_PAIRS = [
  { portrait: { width: 768, height: 1024 }, landscape: { width: 1024, height: 768 } },
  { portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } },
  { portrait: { width: 834, height: 1194 }, landscape: { width: 1194, height: 834 } },
  { portrait: { width: 1024, height: 1366 }, landscape: { width: 1366, height: 1024 } },
] as const;

const DESKTOP_AND_NARROW_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1363, height: 936 },
  { width: 1280, height: 900 },
  { width: 694, height: 800 },
  { width: 507, height: 800 },
  { width: 375, height: 812 },
  { width: 1440, height: 520 },
] as const;

interface EvidenceRow {
  buildSha: string;
  os: string;
  browser: string;
  routeId: string;
  route: string;
  locale: string;
  theme: string;
  orientationBefore: string;
  orientationAfter: string;
  layoutViewport: string;
  visualViewport: string;
  zoom: string;
  keyboard: string;
  testId: string;
  expected: string;
  actual: Record<string, unknown>;
  status: 'pass' | 'fail' | 'blocked';
  tracePath: string | null;
}

function appendEvidenceRow(row: EvidenceRow): void {
  const dir = path.dirname(EVIDENCE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const lockDir = `${EVIDENCE_PATH}.lock`;
  const deadline = Date.now() + 3000;
  let acquired = false;
  while (Date.now() < deadline) {
    try {
      fs.mkdirSync(lockDir);
      acquired = true;
      break;
    } catch {
      const waitUntil = Date.now() + 5;
      while (Date.now() < waitUntil) {
        // brief synchronous backoff for cross-worker JSON merge
      }
    }
  }
  try {
    let rows: EvidenceRow[] = [];
    if (fs.existsSync(EVIDENCE_PATH)) {
      try {
        rows = JSON.parse(fs.readFileSync(EVIDENCE_PATH, 'utf8'));
        if (!Array.isArray(rows)) rows = [];
      } catch {
        rows = [];
      }
    }
    rows.push(row);
    fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(rows, null, 2));
  } finally {
    if (acquired) {
      try {
        fs.rmdirSync(lockDir);
      } catch {
        // ignore lock cleanup race
      }
    }
  }
}

async function waitForSettledLayout(page: Page, isOverview: boolean): Promise<void> {
  if (isOverview) {
    await page.waitForSelector('#identity-showcase-host .sc-show-platform', { timeout: 10000 }).catch(() => {});
  } else {
    await page
      .waitForFunction(
        () => {
          const w = window as unknown as Record<string, unknown>;
          if (w.__SC_MYST_HYDRATED__ !== true) return false;
          if (!document.getElementById('sc-canonical-sidebar')) return false;
          if (!document.querySelector('[data-sc-shell-header="1"]')) return false;
          if (window.innerWidth >= 1280) {
            const outlineBtn = document.querySelector('[data-sc-shell-outline="1"] .myst-outline-collapsible');
            if (outlineBtn && outlineBtn.getAttribute('aria-expanded') !== 'true') return false;
          }
          return true;
        },
        { timeout: 10_000 }
      )
      .catch(() => {});
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    );
  });
}

async function applyThemeBeforeNav(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript((t: string) => {
    try {
      localStorage.setItem('myst:theme', t);
      localStorage.setItem('softcloud-theme', t);
    } catch {
      // ignore storage restrictions
    }
  }, theme);
}

async function ensureThemeActive(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.evaluate((t: string) => {
    const root = document.documentElement;
    if (root.getAttribute('data-theme') !== t || !root.classList.contains(t)) {
      (window as unknown as { SoftCloudTheme?: { setTheme?: (val: string) => void } }).SoftCloudTheme?.setTheme?.(t);
    }
  }, theme);
}

async function measureShellState(page: Page, route: RouteDef) {
  return page.evaluate((startsAtTop: boolean) => {
    function shellMetrics(
      header: Element,
      rail: Element | null,
      article: Element,
      isTopStart: boolean
    ): ShellMetrics {
      const root = document.documentElement;
      const headerRect = header.getBoundingClientRect();
      const railRect = rail ? rail.getBoundingClientRect() : new DOMRect();
      const articleRect = article.getBoundingClientRect();
      const bottom = window.visualViewport?.height ?? window.innerHeight;
      return {
        overflow: Math.round((root.scrollWidth - root.clientWidth) * 10) / 10,
        drift: Math.round(Math.abs(window.scrollX) * 10) / 10,
        articleLeft: Math.round(articleRect.left * 10) / 10,
        articleWidth: Math.round(articleRect.width * 10) / 10,
        headerHeight: Math.round(headerRect.height * 10) / 10,
        seam: Math.round(Math.abs(railRect.top - (isTopStart ? 0 : headerRect.bottom)) * 10) / 10,
        leftGap: Math.round(Math.abs(railRect.left) * 10) / 10,
        bottomGap: Math.round(Math.abs(railRect.bottom - bottom) * 10) / 10,
      };
    }

    const isVisible = (el: Element | null): boolean => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const header = document.querySelector('[data-sc-shell-header="1"]')!;
    const dockRail = document.querySelector('[data-sc-shell-rail="1"]');
    const sidebarAside = startsAtTop ? document.querySelector('#dock #sidebar') : null;
    const rail = startsAtTop ? sidebarAside : dockRail;
    const article = document.querySelector('[data-sc-shell-article="1"]')!;
    const navList = document.querySelector('[data-sc-shell-nav-list="1"]');
    const outline = document.querySelector('[data-sc-shell-outline="1"]');
    const drawer = document.querySelector('[data-sc-shell-drawer="1"]');
    const menuBtn = document.querySelector(
      startsAtTop ? '#openNav' : 'button.myst-top-nav-menu-button'
    );

    const railVisible = startsAtTop ? isVisible(dockRail) && isVisible(sidebarAside) : isVisible(dockRail);
    const outlineVisible = isVisible(outline);
    const outlineWrapper = outline?.closest('.lg\\:col-margin-right') || outline?.parentElement?.parentElement || null;
    const outlineSticky = outlineWrapper ? getComputedStyle(outlineWrapper).position === 'sticky' : false;

    const m = shellMetrics(header, rail, article, startsAtTop);
    const dockRect = dockRail?.getBoundingClientRect();
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const dockCoversBottom = dockRect ? dockRect.left <= 1 && dockRect.bottom >= vh - 2 : false;

    const navLinks = Array.from(document.querySelectorAll('.myst-top-nav-item > a'))
      .map((a) => a.getBoundingClientRect())
      .filter((r) => r.width > 0);
    const navRows = new Set(navLinks.map((r) => Math.round(r.top))).size;

    const mystSidebar = document.querySelector('#myst-primary-sidebar');
    const mystSidebarCs = mystSidebar ? getComputedStyle(mystSidebar) : null;

    const drawerVisible = startsAtTop
      ? isVisible(drawer)
      : Boolean(drawer && (drawer.getAttribute('data-sc-drawer-open') === 'true' || (window.innerWidth < 1024 && isVisible(drawer))));

    return {
      metrics: m,
      railVisible,
      dockCoversBottom,
      navListVisible: isVisible(navList),
      outlineVisible,
      outlineSticky,
      drawerVisible,
      menuButtonVisible: isVisible(menuBtn),
      navRows,
      mystSidebarOverflowY: mystSidebarCs?.overflowY ?? null,
      mystSidebarPointerEvents: mystSidebarCs?.pointerEvents ?? null,
      layoutViewport: `${window.innerWidth}x${window.innerHeight}`,
      visualViewport: window.visualViewport
        ? `${Math.round(window.visualViewport.width)}x${Math.round(window.visualViewport.height)}`
        : `${window.innerWidth}x${window.innerHeight}`,
      shellMode: document.documentElement.getAttribute('data-sc-shell-mode') || 'unset',
    };
  }, route.isOverview);
}

function expectedModeForWidth(width: number, isOverview: boolean): 'compact' | 'intermediate' | 'wide' {
  if (width < 1024) return 'compact';
  if (isOverview || width >= 1280) return 'wide';
  return 'intermediate';
}

function assertShellMetricsForMode(
  state: Awaited<ReturnType<typeof measureShellState>>,
  width: number,
  route: RouteDef
): void {
  const mode = expectedModeForWidth(width, route.isOverview);
  expect(state.metrics.overflow, `${route.id} @ ${width}: overflow <= 1`).toBeLessThanOrEqual(1);
  expect(state.metrics.drift, `${route.id} @ ${width}: drift <= 1`).toBeLessThanOrEqual(1);

  if (mode === 'compact') {
    expect(state.railVisible, `${route.id} @ ${width}: compact rail hidden`).toBe(false);
    expect(state.drawerVisible, `${route.id} @ ${width}: compact starts with drawer closed`).toBe(false);
    expect(state.menuButtonVisible, `${route.id} @ ${width}: compact menu button visible`).toBe(true);
    if (!route.isOverview && route.hasOutline) {
      expect(state.outlineVisible, `${route.id} @ ${width}: compact inline outline visible`).toBe(true);
      expect(state.outlineSticky, `${route.id} @ ${width}: compact outline inline (not sticky)`).toBe(false);
    }
  } else {
    expect(state.railVisible, `${route.id} @ ${width}: docked rail visible`).toBe(true);
    expect(state.navListVisible, `${route.id} @ ${width}: docked nav list visible`).toBe(true);
    expect(state.menuButtonVisible, `${route.id} @ ${width}: docked menu button hidden`).toBe(false);
    expect(state.metrics.seam, `${route.id} @ ${width}: seam <= 1`).toBeLessThanOrEqual(1);
    expect(state.metrics.leftGap, `${route.id} @ ${width}: leftGap <= 1`).toBeLessThanOrEqual(1);
    expect(state.metrics.bottomGap, `${route.id} @ ${width}: bottomGap <= 2`).toBeLessThanOrEqual(2);
    if (route.isOverview) {
      expect(state.dockCoversBottom, `${route.id} @ ${width}: #dock painted column covers viewport bottom`).toBe(true);
    }

    if (!route.isOverview) {
      expect(state.navRows, `${route.id} @ ${width}: top nav on single row (or hidden in unified header)`).toBeLessThanOrEqual(1);
      expect(state.mystSidebarOverflowY, `${route.id} @ ${width}: no duplicate wrapper scroll`).not.toBe('auto');
      expect(state.mystSidebarPointerEvents, `${route.id} @ ${width}: transparent overlay pointer-events:none`).toBe('none');
      if (route.hasOutline) {
        expect(state.outlineVisible, `${route.id} @ ${width}: outline visible`).toBe(true);
        expect(
          state.outlineSticky,
          `${route.id} @ ${width}: outline sticky=${mode === 'wide'}`
        ).toBe(mode === 'wide');
      }
    }
  }
}

async function runWithEvidence(
  testInfo: TestInfo,
  meta: Omit<EvidenceRow, 'buildSha' | 'os' | 'browser' | 'actual' | 'status' | 'tracePath'>,
  fn: () => Promise<Record<string, unknown>>
): Promise<void> {
  const base = {
    buildSha: BUILD_SHA,
    os: process.platform,
    browser: `playwright-${testInfo.project.name}`,
    ...meta,
  };
  try {
    const actual = await fn();
    appendEvidenceRow({ ...base, actual, status: 'pass', tracePath: null });
  } catch (err) {
    appendEvidenceRow({
      ...base,
      actual: { error: err instanceof Error ? err.message : String(err) },
      status: 'fail',
      tracePath: testInfo.outputDir,
    });
    throw err;
  }
}

// Keep R01-R12 WebKit assertions strict (zero retries even in CI).
test.describe.configure({ retries: 0 });

test.describe('R01–R02 First Paint, Viewport Meta, and Layout Stability (AS-01, AS-02, AS-03, AS-15)', () => {
  for (const route of CORE_ROUTES) {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 375, height: 812 },
    ]) {
      test(`${route.id} @ ${vp.width}x${vp.height} first-paint vs settled stability & viewport meta`, async ({
        page,
      }, testInfo) => {
        await runWithEvidence(
          testInfo,
          {
            routeId: route.id,
            route: route.path,
            locale: route.locale,
            theme: 'light',
            orientationBefore: `${vp.width}x${vp.height}`,
            orientationAfter: `${vp.width}x${vp.height}`,
            layoutViewport: `${vp.width}x${vp.height}`,
            visualViewport: `${vp.width}x${vp.height}`,
            zoom: '100%',
            keyboard: 'none',
            testId: 'R02/AS-01..AS-03',
            expected: 'No horizontal overflow/clipping at DOMContentLoaded or settled; <=2px header/article shift; single pinch-enabled viewport meta',
          },
          async () => {
            await page.setViewportSize(vp);
            await page.addInitScript((isOverview: boolean) => {
              (window as unknown as Record<string, unknown>).__scFirstPaint = null;
              document.addEventListener(
                'DOMContentLoaded',
                () => {
                  const header = document.querySelector('[data-sc-shell-header="1"]');
                  const article = document.querySelector('[data-sc-shell-article="1"]');
                  const logo = document.querySelector(
                    isOverview ? '.mobile-logo img, #sidebar .logo img' : '.myst-home-link img'
                  );
                  const h1 = document.querySelector('main h1');
                  const vw = document.documentElement.clientWidth;
                  const hRect = header?.getBoundingClientRect();
                  const aRect = article?.getBoundingClientRect();
                  const h1Rect = h1?.getBoundingClientRect();
                  const logoRect = logo?.getBoundingClientRect();
                  (window as unknown as Record<string, unknown>).__scFirstPaint = {
                    overflow: document.documentElement.scrollWidth - vw,
                    headerHeight: hRect ? Math.round(hRect.height * 10) / 10 : null,
                    articleLeft: aRect ? Math.round(aRect.left * 10) / 10 : null,
                    h1InBounds: h1Rect ? h1Rect.left >= -1 && h1Rect.right <= vw + 1 : true,
                    logoInBounds: logoRect ? logoRect.left >= -1 && logoRect.right <= vw + 1 : true,
                    mode: document.documentElement.getAttribute('data-sc-shell-mode') || null,
                  };
                },
                { once: true }
              );
            }, route.isOverview);

            const res = await page.goto(route.path, { waitUntil: 'load' });
            expect(res?.ok()).toBeTruthy();
            await waitForSettledLayout(page, route.isOverview);

            const firstPaint = await page.evaluate(
              () => (window as unknown as { __scFirstPaint: Record<string, unknown> | null }).__scFirstPaint
            );
            expect(firstPaint).not.toBeNull();
            expect(Number(firstPaint!.overflow)).toBeLessThanOrEqual(1);
            expect(firstPaint!.h1InBounds).toBe(true);
            expect(firstPaint!.logoInBounds).toBe(true);

            const settled = await measureShellState(page, route);
            assertShellMetricsForMode(settled, vp.width, route);

            if (firstPaint!.headerHeight !== null) {
              expect(
                Math.abs(settled.metrics.headerHeight - Number(firstPaint!.headerHeight)),
                'Header height drift from DOMContentLoaded to settled <= 2px'
              ).toBeLessThanOrEqual(2);
            }
            if (firstPaint!.articleLeft !== null) {
              expect(
                Math.abs(settled.metrics.articleLeft - Number(firstPaint!.articleLeft)),
                'Article left edge drift from DOMContentLoaded to settled <= 2px'
              ).toBeLessThanOrEqual(2);
            }

            const viewportCheck = await page.evaluate(() => {
              const metas = Array.from(document.querySelectorAll('meta[name="viewport"]'));
              return {
                count: metas.length,
                contents: metas.map((m) => m.getAttribute('content') || ''),
              };
            });
            expect(viewportCheck.count).toBe(1);
            expect(viewportCheck.contents[0]).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\D|$)/i);

            // 3 consecutive rAFs stability within 1px
            const frameJitter = await page.evaluate(async () => {
              const sample = () => {
                const h = document.querySelector('[data-sc-shell-header="1"]')!.getBoundingClientRect();
                const a = document.querySelector('[data-sc-shell-article="1"]')!.getBoundingClientRect();
                return [h.height, a.left, a.width];
              };
              const s1 = sample();
              await new Promise((r) => requestAnimationFrame(r));
              const s2 = sample();
              await new Promise((r) => requestAnimationFrame(r));
              const s3 = sample();
              return Math.max(
                Math.abs(s2[0] - s1[0]),
                Math.abs(s3[0] - s2[0]),
                Math.abs(s2[1] - s1[1]),
                Math.abs(s3[1] - s2[1]),
                Math.abs(s2[2] - s1[2]),
                Math.abs(s3[2] - s2[2])
              );
            });
            expect(frameJitter).toBeLessThanOrEqual(1);

            return { firstPaint, settled: settled.metrics, frameJitter };
          }
        );
      });
    }
  }
});

test.describe('R03–R05 Cold-Start Viewport, Theme, and Locale Matrix (AS-01, AS-04, AS-06, AS-07, AS-14)', () => {
  for (const route of CORE_ROUTES) {
    for (const vp of DESKTOP_AND_NARROW_VIEWPORTS) {
      test(`${route.id} light cold start @ ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
        await runWithEvidence(
          testInfo,
          {
            routeId: route.id,
            route: route.path,
            locale: route.locale,
            theme: 'light',
            orientationBefore: `${vp.width}x${vp.height}`,
            orientationAfter: `${vp.width}x${vp.height}`,
            layoutViewport: `${vp.width}x${vp.height}`,
            visualViewport: `${vp.width}x${vp.height}`,
            zoom: '100%',
            keyboard: 'none',
            testId: 'R03/AS-01..AS-07',
            expected: 'Zero horizontal overflow/drift and deterministic mode geometry',
          },
          async () => {
            await page.setViewportSize(vp);
            await applyThemeBeforeNav(page, 'light');
            const res = await page.goto(route.path, { waitUntil: 'load' });
            expect(res?.ok()).toBeTruthy();
            await ensureThemeActive(page, 'light');
            await waitForSettledLayout(page, route.isOverview);
            const state = await measureShellState(page, route);
            assertShellMetricsForMode(state, vp.width, route);
            return state;
          }
        );
      });
    }
  }

  for (const route of CORE_ROUTES.filter((r) => ['H', 'E', 'D'].includes(r.id))) {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1180, height: 820 },
      { width: 820, height: 1180 },
      { width: 375, height: 812 },
    ]) {
      test(`${route.id} dark cold start @ ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
        await runWithEvidence(
          testInfo,
          {
            routeId: route.id,
            route: route.path,
            locale: route.locale,
            theme: 'dark',
            orientationBefore: `${vp.width}x${vp.height}`,
            orientationAfter: `${vp.width}x${vp.height}`,
            layoutViewport: `${vp.width}x${vp.height}`,
            visualViewport: `${vp.width}x${vp.height}`,
            zoom: '100%',
            keyboard: 'none',
            testId: 'R03/AS-14',
            expected: 'Dark theme preserved with zero overflow and deterministic shell geometry',
          },
          async () => {
            await page.setViewportSize(vp);
            await applyThemeBeforeNav(page, 'dark');
            const res = await page.goto(route.path, { waitUntil: 'load' });
            expect(res?.ok()).toBeTruthy();
            await ensureThemeActive(page, 'dark');
            await waitForSettledLayout(page, route.isOverview);
            await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
            await expect(page.locator('html')).toHaveClass(/\bwa-dark\b/);
            const state = await measureShellState(page, route);
            assertShellMetricsForMode(state, vp.width, route);
            return state;
          }
        );
      });
    }
  }

  for (const route of LOCALE_ROUTES) {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1180, height: 820 },
      { width: 820, height: 1180 },
      { width: 375, height: 812 },
    ]) {
      test(`locale ${route.id} (${route.path}) @ ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
        await runWithEvidence(
          testInfo,
          {
            routeId: route.id,
            route: route.path,
            locale: route.locale,
            theme: 'light',
            orientationBefore: `${vp.width}x${vp.height}`,
            orientationAfter: `${vp.width}x${vp.height}`,
            layoutViewport: `${vp.width}x${vp.height}`,
            visualViewport: `${vp.width}x${vp.height}`,
            zoom: '100%',
            keyboard: 'none',
            testId: 'R05/AS-01..AS-14',
            expected: 'Localized shell fits without overflow/wrapping regressions',
          },
          async () => {
            await page.setViewportSize(vp);
            const res = await page.goto(route.path, { waitUntil: 'load' });
            expect(res?.ok()).toBeTruthy();
            await expect(page.locator('html')).toHaveAttribute('lang', route.locale);
            await waitForSettledLayout(page, route.isOverview);
            const state = await measureShellState(page, route);
            assertShellMetricsForMode(state, vp.width, route);
            return state;
          }
        );
      });
    }
  }
});

test.describe('R06–R07 Boundary Sweeps (B1=1024, B2=1280), Collapsed Groups, Short Page, & Nav Scroll Isolation (AS-04, AS-05, AS-07)', () => {
  test('B1 (1023, 1024, 1025) & B2 (1279, 1280, 1281) deterministic boundary sweep across H, V, D', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/V/D',
        route: '/, /video/, /design-tokens-preview/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1023x900',
        orientationAfter: '1281x900',
        layoutViewport: '1023..1281x900',
        visualViewport: '1023..1281x900',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R06/AS-06..AS-07',
        expected: 'Exact deterministic modes at B1-1/B1/B1+1 and B2-1/B2/B2+1 with zero oscillation',
      },
      async () => {
        const results: Record<string, unknown> = {};
        for (const route of [CORE_ROUTES[0], CORE_ROUTES[1], CORE_ROUTES[4]]) {
          await page.setViewportSize({ width: 1023, height: 900 });
          await page.goto(route.path, { waitUntil: 'load' });
          await waitForSettledLayout(page, route.isOverview);
          for (const width of [1023, 1024, 1025, 1279, 1280, 1281]) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate(
              () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
            );
            const state = await measureShellState(page, route);
            assertShellMetricsForMode(state, width, route);
            results[`${route.id}@${width}`] = {
              railVisible: state.railVisible,
              outlineSticky: state.outlineSticky,
              seam: state.metrics.seam,
              bottomGap: state.metrics.bottomGap,
              overflow: state.metrics.overflow,
            };
          }
        }
        return results;
      }
    );
  });

  test('AS-04 docked rail extends to viewport bottom with collapsed groups (H) and short page (E) & stays sticky at footer', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/E',
        route: '/, /experiment/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1440x900',
        orientationAfter: '1024x1366',
        layoutViewport: '1440x900 / 1024x1366',
        visualViewport: '1440x900 / 1024x1366',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R07/AS-04',
        expected: 'Docked rail reaches bottom within <=2px even with all groups collapsed, short page E, and when scrolled to footer',
      },
      async () => {
        const H = CORE_ROUTES[0];
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(H.path, { waitUntil: 'load' });
        await waitForSettledLayout(page, true);

        // Collapse all <details> groups in Overview sidebar
        await page.evaluate(() => {
          document.querySelectorAll('#sidebar details').forEach((d) => d.removeAttribute('open'));
        });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const collapsedState = await measureShellState(page, H);
        assertShellMetricsForMode(collapsedState, 1440, H);

        // Scroll to document end and verify sticky #sidebar & branding remain pinned at top=0
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const footerPin = await page.evaluate(() => {
          const sidebar = document.querySelector('#sidebar')!.getBoundingClientRect();
          const branding = document.querySelector('#sidebar .branding')!.getBoundingClientRect();
          return { sidebarTop: sidebar.top, sidebarBottom: sidebar.bottom, brandingTop: branding.top };
        });
        expect(Math.abs(footerPin.sidebarTop)).toBeLessThanOrEqual(1);
        expect(Math.abs(footerPin.brandingTop)).toBeLessThanOrEqual(1);
        expect(Math.abs(footerPin.sidebarBottom - 900)).toBeLessThanOrEqual(2);

        // Short page E at 1024x1366 and 1366x1024
        const E = CORE_ROUTES[3];
        await page.setViewportSize({ width: 1024, height: 1366 });
        await page.goto(E.path, { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        const ePortrait = await measureShellState(page, E);
        assertShellMetricsForMode(ePortrait, 1024, E);

        await page.setViewportSize({ width: 1366, height: 1024 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const eLandscape = await measureShellState(page, E);
        assertShellMetricsForMode(eLandscape, 1366, E);

        return { collapsed: collapsedState.metrics, footerPin, ePortrait: ePortrait.metrics, eLandscape: eLandscape.metrics };
      }
    );
  });

  test('AS-05 long navigation scrolls independently to last item without moving document scrollY', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/D',
        route: '/, /design-tokens-preview/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1280x520',
        orientationAfter: '1280x700',
        layoutViewport: '1280x520 / 1280x700',
        visualViewport: '1280x520 / 1280x700',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R07/AS-05',
        expected: 'Nav list scrolls to final link with <=2px document scrollY change; document scroll leaves rail attached',
      },
      async () => {
        // Overview at reduced height 1280x520
        await page.setViewportSize({ width: 1280, height: 520 });
        await page.goto('/', { waitUntil: 'load' });
        await waitForSettledLayout(page, true);
        const hNavResult = await page.evaluate(() => {
          const navList = document.querySelector<HTMLElement>('[data-sc-shell-nav-list="1"]')!;
          const beforeDocY = window.scrollY;
          navList.scrollTop = navList.scrollHeight;
          const visibleItems = Array.from(navList.querySelectorAll<HTMLElement>('a, summary')).filter(
            (el) => !el.parentElement?.closest('details:not([open])')
          );
          const lastVisibleItem = visibleItems[visibleItems.length - 1];
          const listRect = navList.getBoundingClientRect();
          const lastVisibleRect = lastVisibleItem?.getBoundingClientRect();

          const closedGroups = Array.from(navList.querySelectorAll<HTMLDetailsElement>('details:not([open])'));
          for (const g of closedGroups) g.open = true;
          navList.scrollTop = navList.scrollHeight;
          const allLinks = navList.querySelectorAll('a');
          const lastExpandedLink = allLinks[allLinks.length - 1] as HTMLElement | undefined;
          const expandedLinkRect = lastExpandedLink?.getBoundingClientRect();
          const expandedScrollable = navList.scrollHeight > navList.clientHeight;
          const docYDelta = Math.abs(window.scrollY - beforeDocY);
          for (const g of closedGroups) g.open = false;

          return {
            scrollable: expandedScrollable,
            docYDelta,
            lastVisibleItemVisible: lastVisibleRect ? lastVisibleRect.bottom <= listRect.bottom + 2 : false,
            lastLinkVisible: expandedLinkRect ? expandedLinkRect.bottom <= listRect.bottom + 2 : false,
          };
        });
        expect(hNavResult.scrollable).toBe(true);
        expect(hNavResult.docYDelta).toBeLessThanOrEqual(2);
        expect(hNavResult.lastVisibleItemVisible).toBe(true);
        expect(hNavResult.lastLinkVisible).toBe(true);

        // MyST D at 1280x700
        const D = CORE_ROUTES[4];
        await page.setViewportSize({ width: 1280, height: 700 });
        await page.goto(D.path, { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        const dNavResult = await page.evaluate(() => {
          const navList = document.querySelector<HTMLElement>('[data-sc-shell-nav-list="1"]')!;
          const beforeDocY = window.scrollY;
          navList.scrollTop = navList.scrollHeight;
          const visibleItems = Array.from(navList.querySelectorAll<HTMLElement>('a, summary')).filter(
            (el) => !el.parentElement?.closest('details:not([open])')
          );
          const lastVisibleItem = visibleItems[visibleItems.length - 1];
          const listRect = navList.getBoundingClientRect();
          const lastVisibleRect = lastVisibleItem?.getBoundingClientRect();

          const closedGroups = Array.from(navList.querySelectorAll<HTMLDetailsElement>('details:not([open])'));
          for (const g of closedGroups) g.open = true;
          navList.scrollTop = navList.scrollHeight;
          const allLinks = navList.querySelectorAll('a');
          const lastExpandedLink = allLinks[allLinks.length - 1] as HTMLElement | undefined;
          const expandedLinkRect = lastExpandedLink?.getBoundingClientRect();
          const expandedScrollable = navList.scrollHeight > navList.clientHeight;
          const docYDelta = Math.abs(window.scrollY - beforeDocY);
          for (const g of closedGroups) g.open = false;

          return {
            scrollable: expandedScrollable,
            docYDelta,
            lastVisibleItemVisible: lastVisibleRect ? lastVisibleRect.bottom <= listRect.bottom + 2 : false,
            lastLinkVisible: expandedLinkRect ? expandedLinkRect.bottom <= listRect.bottom + 2 : false,
          };
        });
        expect(dNavResult.scrollable).toBe(true);
        expect(dNavResult.docYDelta).toBeLessThanOrEqual(2);
        expect(dNavResult.lastVisibleItemVisible).toBe(true);
        expect(dNavResult.lastLinkVisible).toBe(true);

        // Scroll article and verify rail remains attached
        await page.evaluate(() => window.scrollTo(0, 600));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const afterScroll = await measureShellState(page, D);
        assertShellMetricsForMode(afterScroll, 1280, D);

        return { hNavResult, dNavResult, afterScroll: afterScroll.metrics };
      }
    );
  });
});

test.describe('R08 Synthetic Touch Rotation & Reading-Context Preservation (AS-01, AS-08)', () => {
  for (const route of [CORE_ROUTES[0], CORE_ROUTES[2], CORE_ROUTES[4]]) {
    test(`${route.id} synthetic touch rotation pairs preserve geometry & reading anchor`, async ({
      page,
    }, testInfo) => {
      await runWithEvidence(
        testInfo,
        {
          routeId: route.id,
          route: route.path,
          locale: route.locale,
          theme: 'light',
          orientationBefore: 'portrait',
          orientationAfter: 'landscape',
          layoutViewport: '768..1366',
          visualViewport: '768..1366',
          zoom: '100%',
          keyboard: 'none',
          testId: 'R08/AS-01..AS-08',
          expected: 'All 4 touch rotation pairs keep <=1px overflow and anchor within 1 computed body line-height',
        },
        async () => {
          await page.setViewportSize(SYNTHETIC_TOUCH_PAIRS[0].portrait);
          await page.goto(route.path, { waitUntil: 'load' });
          await waitForSettledLayout(page, route.isOverview);

          const pairSummaries: Record<string, unknown> = {};
          for (const pair of SYNTHETIC_TOUCH_PAIRS) {
            await page.setViewportSize(pair.portrait);
            await page.evaluate(
              () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
            );
            const pState = await measureShellState(page, route);
            assertShellMetricsForMode(pState, pair.portrait.width, route);

            await page.setViewportSize(pair.landscape);
            await page.evaluate(
              () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
            );
            const lState = await measureShellState(page, route);
            assertShellMetricsForMode(lState, pair.landscape.width, route);
            pairSummaries[`${pair.portrait.width}->${pair.landscape.width}`] = {
              pOv: pState.metrics.overflow,
              lOv: lState.metrics.overflow,
            };
          }

          // Specific AS-08 reading-context preservation check on 820x1180 <-> 1180x820
          await page.setViewportSize({ width: 820, height: 1180 });
          await page.waitForTimeout(450);
          await page.evaluate(
            () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          );
          await page.evaluate(() => window.scrollTo(0, 1000));
          await page.evaluate(
            () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          );

          const anchorBefore = await page.evaluate(() => {
            const header = document.querySelector('[data-sc-shell-header="1"]')!;
            const headerBottom = header.getBoundingClientRect().bottom;
            const scope = document.querySelector('main') || document.body;
            const blocks = Array.from(
              scope.querySelectorAll('h1, h2, h3, h4, p, pre, .myst-code, table, figure, .myst-admonition')
            );
            const idx = blocks.findIndex((el) => {
              if (el.closest('dialog, #myst-primary-sidebar, nav.myst-outline, .sc-breadcrumbs-host')) return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.bottom > headerBottom + 1;
            });
            const el = blocks[idx];
            (window as unknown as { __scTestAnchor?: Element }).__scTestAnchor = el;
            const p = document.querySelector('main article p, main p') || el;
            const cs = getComputedStyle(p);
            const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.5;
            return {
              tag: el.tagName,
              offset: el.getBoundingClientRect().top - headerBottom,
              lineHeight: lh,
              scrollY: window.scrollY,
            };
          });

          await page.setViewportSize({ width: 1180, height: 820 });
          await page.waitForTimeout(450);
          await page.evaluate(
            () =>
              new Promise<void>((r) =>
                requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))
              )
          );

          const anchorAfter = await page.evaluate(() => {
            const header = document.querySelector('[data-sc-shell-header="1"]')!;
            const headerBottom = header.getBoundingClientRect().bottom;
            const el = (window as unknown as { __scTestAnchor: Element }).__scTestAnchor;
            return {
              offset: el.getBoundingClientRect().top - headerBottom,
              scrollY: window.scrollY,
            };
          });

          expect(anchorAfter.scrollY).toBeGreaterThan(50);
          expect(
            Math.abs(anchorAfter.offset - anchorBefore.offset),
            `${route.id} anchor offset delta <= 1 body line-height (${anchorBefore.lineHeight}px)`
          ).toBeLessThanOrEqual(anchorBefore.lineHeight + 2);

          return { pairSummaries, anchorBefore, anchorAfter };
        }
      );
    });
  }
});

test.describe('R09–R10 Overlays, Docking, Search Rotation/Keyboard Bounds, & 5x Height Cycles (AS-09, AS-10, AS-11)', () => {
  test('AS-09 Overview & MyST overlay lifecycle: single-overlay, cancel focus+scroll, link navigation, & B1 docking', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/A',
        route: '/, /authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '820x1180',
        orientationAfter: '1180x820',
        layoutViewport: '820x1180 -> 1180x820',
        visualViewport: '820x1180 -> 1180x820',
        zoom: '100%',
        keyboard: 'Escape',
        testId: 'R09/AS-09',
        expected: 'Single overlay active, Escape restores trigger & scrollY <=2px, B1 docking closes drawer & clears inert, link click navigates cleanly',
      },
      async () => {
        // 1. Overview (H)
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/', { waitUntil: 'load' });
        await waitForSettledLayout(page, true);
        // At scrollY=180, Control+k opens search without auto-scrolling header into view, and Escape preserves scrollY
        await page.evaluate(() => window.scrollTo(0, 180));
        const hScrollBeforeSearch = await page.evaluate(() => window.scrollY);
        await page.keyboard.press('Control+k');
        await expect(page.locator('#finder')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#finder')).toBeHidden();
        const hSearchScrollAfterEsc = await page.evaluate(() => window.scrollY);
        expect(Math.abs(hSearchScrollAfterEsc - hScrollBeforeSearch)).toBeLessThanOrEqual(2);
        // Let the 2-rAF overlay focus-restoration scroll guard finish before programmatically scrolling to y=10
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

        // Scroll to y=10 where #openNav in relative toolbar is in-viewport (no Playwright click auto-scroll)
        await page.evaluate(() => window.scrollTo(0, 10));
        const hOpenBtn = page.getByRole('button', { name: /open navigation|menu/i });
        const hDrawer = page.locator('[data-sc-shell-drawer="1"]');
        await hOpenBtn.click();
        await expect(hDrawer).toBeVisible();

        // Single-overlay rule: opening search closes drawer
        await page.keyboard.press('Control+k');
        await expect(page.locator('#finder')).toBeVisible();
        await expect(hDrawer).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page.locator('#finder')).toBeHidden();

        // Re-open drawer, test Escape restores trigger & scrollY
        await hOpenBtn.click();
        await expect(hDrawer).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(hDrawer).toBeHidden();
        await expect(hOpenBtn).toBeFocused();
        const hScrollAfterEsc = await page.evaluate(() => window.scrollY);
        expect(Math.abs(hScrollAfterEsc - 10)).toBeLessThanOrEqual(2);

        // Open drawer, expand Projects/Guides group, then dock across B1 (820 -> 1180)
        await hOpenBtn.click();
        await expect(hDrawer).toBeVisible();
        await page.setViewportSize({ width: 1180, height: 820 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        await expect(hDrawer).toBeHidden();
        await expect(page.locator('[data-sc-shell-rail="1"]')).toBeVisible();
        const hMainInert = await page.evaluate(() => Boolean((document.querySelector('main#main') as HTMLElement | null)?.inert));
        expect(hMainInert).toBe(false);

        // 2. MyST (A)
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/authoring-guide/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.evaluate(() => window.scrollTo(0, 360));

        const aMenuBtn = page.getByRole('button', { name: /open menu/i });
        const aDrawer = page.locator('[data-sc-shell-drawer="1"]');
        await expect(aMenuBtn).toBeInViewport();
        const aBtnBox = (await aMenuBtn.boundingBox())!;
        await page.mouse.click(aBtnBox.x + aBtnBox.width / 2, aBtnBox.y + aBtnBox.height / 2);
        await expect(aDrawer).toBeVisible();
        await expect(page.locator('main')).toHaveJSProperty('inert', true);

        await page.keyboard.press('Escape');
        await expect(aDrawer).toBeHidden();
        await expect(page.locator('main')).toHaveJSProperty('inert', false);
        await expect(aMenuBtn).toBeFocused();
        const aScrollAfterEsc = await page.evaluate(() => window.scrollY);
        expect(Math.abs(aScrollAfterEsc - 360)).toBeLessThanOrEqual(2);

        // Link activation opens requested destination without restoring focus to menu button
        await page.mouse.click(aBtnBox.x + aBtnBox.width / 2, aBtnBox.y + aBtnBox.height / 2);
        await expect(aDrawer).toBeVisible();
        const contribLink = aDrawer.locator('#sc-canonical-sidebar').getByRole('link', { name: 'Contributor guide', exact: true }).first();
        await contribLink.click();
        await expect(page).toHaveURL(/\/contributing\/?$/);
        await expect(aDrawer).toBeHidden();
        await expect(page.locator('button.myst-top-nav-menu-button')).not.toBeFocused();

        return { hScrollAfterEsc, aScrollAfterEsc };
      }
    );
  });

  test('AS-10 Search survives rotation and respects simulated visualViewport keyboard height', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/A',
        route: '/, /authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '820x1180',
        orientationAfter: '1180x820',
        layoutViewport: '820x1180 / 375x812',
        visualViewport: '375x380 (simulated keyboard)',
        zoom: '100%',
        keyboard: 'simulated 432px software keyboard',
        testId: 'R10/AS-10',
        expected: 'Query and focus survive rotation; input, close, and result fit inside simulated visualViewport',
      },
      async () => {
        // Overview #finder
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/', { waitUntil: 'load' });
        await waitForSettledLayout(page, true);

        await page.locator('#openSearch').click();
        const finder = page.locator('#finder');
        await expect(finder).toBeVisible();
        const hQuery = finder.locator('#query');
        await hQuery.fill('FreeBSD');
        await expect(hQuery).toBeFocused();

        await page.setViewportSize({ width: 1180, height: 820 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        await expect(finder).toBeVisible();
        await expect(hQuery).toHaveValue('FreeBSD');
        await expect(hQuery).toBeFocused();

        // Simulate mobile software keyboard shrinking visualViewport to 380px
        await page.setViewportSize({ width: 375, height: 812 });
        const hVvBounds = await page.evaluate(async () => {
          const vv = window.visualViewport;
          if (vv) {
            Object.defineProperty(vv, 'height', { configurable: true, get: () => 380 });
            Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
            vv.dispatchEvent(new Event('resize'));
          }
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          const q = document.querySelector('#query')!.getBoundingClientRect();
          const c = document.querySelector('#closeSearch')!.getBoundingClientRect();
          const r1 = document.querySelector('#results a')!.getBoundingClientRect();
          return { queryBottom: q.bottom, closeBottom: c.bottom, firstResultTop: r1.top, firstResultBottom: r1.bottom };
        });
        expect(hVvBounds.queryBottom).toBeLessThanOrEqual(382);
        expect(hVvBounds.closeBottom).toBeLessThanOrEqual(382);
        expect(hVvBounds.firstResultTop).toBeLessThan(380);
        await page.keyboard.press('Escape');
        await expect(finder).toBeHidden();

        // MyST shared #finder dialog on A
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/authoring-guide/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.locator('button.myst-search-bar').click();
        const mystDialog = page.locator('#finder');
        await expect(mystDialog).toBeVisible();
        const mystInput = mystDialog.locator('#query');
        await mystInput.fill('button');
        await expect(mystInput).toBeFocused();

        await page.setViewportSize({ width: 1180, height: 820 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        await expect(mystDialog).toBeVisible();
        await expect(mystInput).toHaveValue('button');

        await page.setViewportSize({ width: 375, height: 812 });
        const aVvBounds = await page.evaluate(async () => {
          const vv = window.visualViewport;
          if (vv) {
            Object.defineProperty(vv, 'height', { configurable: true, get: () => 380 });
            Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
            vv.dispatchEvent(new Event('resize'));
          }
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          const dlg = document.querySelector('#finder')!.getBoundingClientRect();
          const inp = document.querySelector('#finder #query')!.getBoundingClientRect();
          return { dialogBottom: dlg.bottom, inputBottom: inp.bottom };
        });
        expect(aVvBounds.inputBottom).toBeLessThanOrEqual(382);
        expect(aVvBounds.dialogBottom).toBeLessThanOrEqual(382);
        await page.keyboard.press('Escape');
        await expect(mystDialog).toBeHidden();

        return { hVvBounds, aVvBounds };
      }
    );
  });

  test('AS-11 5x simulated viewport/toolbar height collapse & expansion cycles preserve mode and scroll', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/A',
        route: '/, /authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1180x820',
        orientationAfter: '1180x820',
        layoutViewport: '1180x740..820',
        visualViewport: '1180x740..820',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R10/AS-11',
        expected: '5x height-only cycles produce no mode switch, persistent gap, stuck scroll, extra overlay, or horizontal drift',
      },
      async () => {
        const results: Record<string, unknown> = {};
        for (const route of [CORE_ROUTES[0], CORE_ROUTES[2]]) {
          await page.setViewportSize({ width: 1180, height: 820 });
          await page.goto(route.path, { waitUntil: 'load' });
          await waitForSettledLayout(page, route.isOverview);
          await page.evaluate(() => window.scrollTo(0, 400));
          const before = await measureShellState(page, route);

          for (let i = 0; i < 5; i++) {
            await page.setViewportSize({ width: 1180, height: 740 });
            await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
            await page.setViewportSize({ width: 1180, height: 820 });
            await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
          }

          const after = await measureShellState(page, route);
          const scrollAfter = await page.evaluate(() => window.scrollY);
          expect(after.railVisible).toBe(before.railVisible);
          expect(after.drawerVisible).toBe(false);
          expect(Math.abs(scrollAfter - 400)).toBeLessThanOrEqual(2);
          assertShellMetricsForMode(after, 1180, route);
          results[route.id] = { scrollAfter, bottomGap: after.metrics.bottomGap, overflow: after.metrics.overflow };
        }
        return results;
      }
    );
  });
});

test.describe('R11–R12 Code Controls, Deep Links/Outline, & 200% Zoom/Accessibility (AS-12, AS-13, AS-15)', () => {
  test('AS-12 5x Wrap lines toggle + Copy on V, D, A at 1280x900 and 375x812', async ({ page }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'V/D/A',
        route: '/video/, /design-tokens-preview/, /authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1280x900',
        orientationAfter: '375x812',
        layoutViewport: '1280x900 / 375x812',
        visualViewport: '1280x900 / 375x812',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R11/AS-12',
        expected: 'Toolbar outside scroll viewport, <=1px shell edge shift across 5 toggles, Copy returns clean raw source',
      },
      async () => {
        await page.addInitScript(() => {
          (window as unknown as { __copiedTexts: string[] }).__copiedTexts = [];
          const fakeClipboard = {
            writeText: async (text: string) => {
              (window as unknown as { __copiedTexts: string[] }).__copiedTexts.push(text);
            },
          };
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            get: () => fakeClipboard,
          });
        });

        const summary: Record<string, unknown> = {};
        for (const route of [CORE_ROUTES[1], CORE_ROUTES[4], CORE_ROUTES[2]]) {
          for (const vp of [
            { width: 1280, height: 900 },
            { width: 375, height: 812 },
          ]) {
            await page.setViewportSize(vp);
            await page.goto(route.path, { waitUntil: 'load' });
            await waitForSettledLayout(page, false);

            // Pick the visible code block with longest raw source
            const targetIdx = await page.evaluate(() => {
              const blocks = Array.from(document.querySelectorAll('.myst-code'));
              let best = 0;
              let bestLen = -1;
              blocks.forEach((b, idx) => {
                const rect = b.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const len = (b.querySelector('code')?.textContent || '').length;
                if (len > bestLen) {
                  bestLen = len;
                  best = idx;
                }
              });
              return best;
            });

            const block = page.locator('.myst-code').nth(targetIdx);
            const toolbar = block.locator('.myst-code-toolbar');
            const viewport = block.locator('[data-sc-code-viewport="1"]');
            const wrapBtn = toolbar.getByRole('button', { name: /wrap lines/i });
            const copyBtn = toolbar.getByRole('button', { name: /copy/i });

            await expect(toolbar).toBeVisible();
            await expect(viewport).toBeVisible();
            await expect(wrapBtn).toBeVisible();
            await expect(copyBtn).toBeVisible();

            const outsideViewport = await block.evaluate((el) => {
              const tb = el.querySelector('.myst-code-toolbar')!;
              const vpEl = el.querySelector('[data-sc-code-viewport="1"]')!;
              return !vpEl.contains(tb);
            });
            expect(outsideViewport).toBe(true);

            const beforeShell = await measureShellState(page, route);
            const beforeRailRight = await page.evaluate(
              () => document.querySelector('[data-sc-shell-rail="1"]')?.getBoundingClientRect().right ?? 0
            );

            let sawWrapped = false;
            let sawUnwrapped = false;
            let unwrappedScrollChecked = false;
            let wrappedFitChecked = false;

            for (let i = 0; i < 5; i++) {
              await wrapBtn.click();
              await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
              const wrapAttr = await block.getAttribute('data-sc-code-wrap');
              const isWrapped = wrapAttr === '1' || wrapAttr === 'true';
              const pressed = await wrapBtn.getAttribute('aria-pressed');
              expect(pressed).toBe(isWrapped ? 'true' : 'false');

              const vpMetrics = await block.evaluate((el) => {
                const vpEl = el.querySelector<HTMLElement>('[data-sc-code-viewport="1"]')!;
                const preEl = vpEl.querySelector<HTMLElement>('pre');
                const scroller = vpEl.scrollWidth > vpEl.clientWidth ? vpEl : preEl || vpEl;
                const codeEl = vpEl.querySelector('code') || preEl || vpEl;
                const whiteSpace = getComputedStyle(codeEl).whiteSpace;
                const sw = scroller.scrollWidth;
                const cw = scroller.clientWidth;
                let maxScrollReached = 0;
                if (sw > cw) {
                  scroller.scrollLeft = sw - cw;
                  maxScrollReached = scroller.scrollLeft;
                  scroller.scrollLeft = 0;
                }
                return { whiteSpace, sw, cw, maxScrollReached };
              });

              if (isWrapped) {
                sawWrapped = true;
                expect(vpMetrics.whiteSpace).toBe('pre-wrap');
                expect(vpMetrics.sw, `${route.id}@${vp.width}: wrapped scrollWidth <= clientWidth + 2`).toBeLessThanOrEqual(
                  vpMetrics.cw + 2
                );
                wrappedFitChecked = true;
              } else {
                sawUnwrapped = true;
                expect(vpMetrics.whiteSpace).toBe('pre');
                if (route.id === 'V' || route.id === 'D') {
                  expect(vpMetrics.sw, `${route.id}@${vp.width}: unwrapped code scrolls locally`).toBeGreaterThan(
                    vpMetrics.cw
                  );
                  expect(
                    vpMetrics.maxScrollReached,
                    `${route.id}@${vp.width}: scrollLeft reaches longest line end`
                  ).toBeGreaterThanOrEqual(vpMetrics.sw - vpMetrics.cw - 2);
                  unwrappedScrollChecked = true;
                }
              }
            }

            expect(sawWrapped && sawUnwrapped, `${route.id}@${vp.width}: tested both wrapped and unwrapped states`).toBe(true);
            expect(wrappedFitChecked).toBe(true);
            if (route.id === 'V' || route.id === 'D') {
              expect(unwrappedScrollChecked).toBe(true);
            }

            const afterShell = await measureShellState(page, route);
            const afterRailRight = await page.evaluate(
              () => document.querySelector('[data-sc-shell-rail="1"]')?.getBoundingClientRect().right ?? 0
            );
            expect(Math.abs(afterShell.metrics.articleWidth - beforeShell.metrics.articleWidth)).toBeLessThanOrEqual(1);
            expect(Math.abs(afterRailRight - beforeRailRight)).toBeLessThanOrEqual(1);
            expect(afterShell.metrics.overflow).toBeLessThanOrEqual(1);

            await page.evaluate(() => {
              (window as unknown as { __copiedTexts: string[] }).__copiedTexts = [];
            });
            await copyBtn.click();
            const copied = await page.evaluate(
              () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts.at(-1) ?? ''
            );
            expect(copied.length).toBeGreaterThan(10);
            expect(copied).not.toContain('Wrap lines');
            expect(copied).not.toMatch(/\r/);

            summary[`${route.id}@${vp.width}`] = {
              copiedLen: copied.length,
              articleWidthDelta: Math.abs(afterShell.metrics.articleWidth - beforeShell.metrics.articleWidth),
            };
          }
        }
        return summary;
      }
    );
  });

  test('AS-13 Fragment navigation, Back without spurious jump, outline recalc, & last section reachable', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'D/A/V',
        route: '/design-tokens-preview/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1280x700',
        orientationAfter: '820x1180',
        layoutViewport: '1280x700 / 820x1180',
        visualViewport: '1280x700 / 820x1180',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R12/AS-13',
        expected: 'Deep links expose heading below header, outline updates across wrap/rotation/Back, last section reachable',
      },
      async () => {
        await page.setViewportSize({ width: 1280, height: 700 });
        await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);

        const outline = page.locator('[data-sc-shell-outline="1"]');
        const links = outline.locator('li a[href^="#"]');
        await expect.poll(() => links.count(), { timeout: 5_000 }).toBeGreaterThan(2);
        const count = await links.count();
        expect(count).toBeGreaterThan(2);

        const midLink = links.nth(Math.floor(count / 2));
        const midHref = (await midLink.getAttribute('href'))!;
        await midLink.click();
        await expect(page).toHaveURL(new RegExp(`${midHref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));

        const headingExposure = await page.evaluate((id: string) => {
          const headerBottom = document.querySelector('[data-sc-shell-header="1"]')!.getBoundingClientRect().bottom;
          const h = document.getElementById(id.slice(1))!;
          return { top: h.getBoundingClientRect().top, headerBottom };
        }, midHref);
        expect(headingExposure.top).toBeGreaterThanOrEqual(headingExposure.headerBottom - 2);
        await expect(outline.locator('a[aria-current="location"]')).toHaveAttribute('href', midHref);

        // Toggle code wrap + rotate and ensure outline remains synced
        await page.locator('.myst-code .sc-code-wrap-btn').first().click();
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        await page.setViewportSize({ width: 1280, height: 700 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

        // Navigate to last section (pushing a history entry) and verify reachability + Back navigation
        const lastLink = links.last();
        const lastHref = (await lastLink.getAttribute('href'))!;
        await lastLink.scrollIntoViewIfNeeded();
        await lastLink.click();
        await expect(page).toHaveURL(new RegExp(`${lastHref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
        await expect(outline.locator('a[aria-current="location"]')).toHaveAttribute('href', lastHref);

        // Also verify browser history Back across fragment navigation (goto mid -> goto last -> goBack)
        await page.goto(`/design-tokens-preview/${midHref}`, { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.goto(`/design-tokens-preview/${lastHref}`, { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await expect(outline.locator('a[aria-current="location"]')).toHaveAttribute('href', lastHref);

        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`${midHref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
        await expect(outline.locator('a[aria-current="location"]')).toHaveAttribute('href', midHref);

        return { count, midHref, lastHref, headingExposure };
      }
    );
  });

  test('AS-15 Accessibility semantics, skip link, keyboard disclosure, Escape, & 200% zoom reachability', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'H/A',
        route: '/, /authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '1280x900',
        orientationAfter: '640x450 (200% zoom)',
        layoutViewport: '640x450',
        visualViewport: '640x450',
        zoom: '200% (640x450 CSS px)',
        keyboard: 'Tab/Enter/Space/Escape',
        testId: 'R12/AS-15',
        expected: 'Skip link, keyboard disclosure, Escape, and all actions remain reachable at 200% zoom via compact mode',
      },
      async () => {
        // Overview skip link & keyboard disclosure
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto('/', { waitUntil: 'load' });
        await waitForSettledLayout(page, true);

        const skip = page.locator('a.skip');
        await skip.focus();
        await expect(skip).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/#main$/);

        // 200% page zoom on 1280x900 corresponds to 640x450 CSS viewport (compact mode)
        await page.setViewportSize({ width: 640, height: 450 });
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        const hZoomState = await measureShellState(page, CORE_ROUTES[0]);
        assertShellMetricsForMode(hZoomState, 640, CORE_ROUTES[0]);

        await page.getByRole('button', { name: /open navigation|menu/i }).click();
        const hDrawer = page.locator('[data-sc-shell-drawer="1"]');
        await expect(hDrawer).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(hDrawer).toBeHidden();

        // MyST (A) at 200% zoom (640x450): header actions, drawer, inline outline, and Wrap/Copy reachable
        await page.setViewportSize({ width: 640, height: 450 });
        await page.goto('/authoring-guide/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        const aZoomState = await measureShellState(page, CORE_ROUTES[2]);
        assertShellMetricsForMode(aZoomState, 640, CORE_ROUTES[2]);

        await page.locator('[data-sc-shell-outline="1"] .myst-outline-collapsible').click();
        await page.locator('[data-sc-shell-outline="1"] .myst-outline-collapsible').click();
        await expect(page.locator('.myst-code .sc-code-wrap-btn').first()).toBeVisible();
        await expect(page.locator('.myst-code .sc-code-copy-btn').first()).toBeVisible();

        return { hZoomOverflow: hZoomState.metrics.overflow, aZoomOverflow: aZoomState.metrics.overflow };
      }
    );
  });
});

test.describe('Gate 2 Challenger Regression Tests (AS-08, AS-09)', () => {
  test('AS-09 MyST Search Meta+k + Escape preserves scrollY on scrolled page', async ({ page }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'A',
        route: '/authoring-guide/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '820x1180',
        orientationAfter: '820x1180',
        layoutViewport: '820x1180',
        visualViewport: '820x1180',
        zoom: '100%',
        keyboard: 'Meta+k / Escape',
        testId: 'R09/AS-09-myst-search-escape',
        expected: 'Opening MyST Search via Meta+k and closing with Escape preserves scrollY within <=2px',
      },
      async () => {
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/authoring-guide/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.evaluate(() => window.scrollTo(0, 450));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

        await page.keyboard.press('Meta+k');
        const dialog = page.locator('#finder');
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        const scrollAfter = await page.evaluate(() => window.scrollY);
        expect(Math.abs(scrollAfter - 450)).toBeLessThanOrEqual(2);
        return { scrollAfter };
      }
    );
  });

  test('AS-09 Language Switcher Escape preserves scrollY and restores trigger focus on MyST & Overview', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'D/H',
        route: '/design-tokens-preview/, /',
        locale: 'en',
        theme: 'light',
        orientationBefore: '820x1180',
        orientationAfter: '820x1180',
        layoutViewport: '820x1180',
        visualViewport: '820x1180',
        zoom: '100%',
        keyboard: 'Escape',
        testId: 'R09/AS-09-lang-switcher-escape',
        expected: 'Closing Language Switcher via Escape restores trigger focus and preserves scrollY within <=2px',
      },
      async () => {
        // 1. MyST (/design-tokens-preview/) at scrollY = 450
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.evaluate(() => window.scrollTo(0, 450));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

        const mystTrigger = page.locator('button.sc-lang-trigger');
        await expect(mystTrigger).toBeVisible();
        const mystBox = (await mystTrigger.boundingBox())!;
        await page.mouse.click(mystBox.x + mystBox.width / 2, mystBox.y + mystBox.height / 2);
        await expect(mystTrigger).toHaveAttribute('aria-expanded', 'true');

        await page.keyboard.press('Escape');
        await expect(mystTrigger).toHaveAttribute('aria-expanded', 'false');
        await expect(mystTrigger).toBeFocused();
        const dScrollAfter = await page.evaluate(() => window.scrollY);
        expect(Math.abs(dScrollAfter - 450)).toBeLessThanOrEqual(2);

        // 2. Overview (/) at scrollY = 180
        await page.goto('/', { waitUntil: 'load' });
        await waitForSettledLayout(page, true);
        await page.evaluate(() => window.scrollTo(0, 180));
        await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
        const savedHScroll = await page.evaluate(() => window.scrollY);

        const hTrigger = page.locator('#langButton');
        await page.evaluate(() => (document.getElementById('langButton') as HTMLElement)?.click());
        await expect(hTrigger).toHaveAttribute('aria-expanded', 'true');

        await page.keyboard.press('Escape');
        await expect(hTrigger).toHaveAttribute('aria-expanded', 'false');
        await expect(hTrigger).toBeFocused();
        const hScrollAfter = await page.evaluate(() => window.scrollY);
        expect(Math.abs(hScrollAfter - savedHScroll)).toBeLessThanOrEqual(2);

        return { dScrollAfter, savedHScroll, hScrollAfter };
      }
    );
  });

  test('AS-08 Rapid 10x width-flip race preserves reading anchor on /design-tokens-preview/', async ({
    page,
  }, testInfo) => {
    await runWithEvidence(
      testInfo,
      {
        routeId: 'D',
        route: '/design-tokens-preview/',
        locale: 'en',
        theme: 'light',
        orientationBefore: '820x1180',
        orientationAfter: '820x1180',
        layoutViewport: '820x1180 <-> 1180x820 (10x rapid)',
        visualViewport: '820x1180 <-> 1180x820',
        zoom: '100%',
        keyboard: 'none',
        testId: 'R08/AS-08-rapid-10x-width-flip',
        expected: 'Anchor remains visible below header within <=1 line-height after 10 rapid 0-20ms width flips',
      },
      async () => {
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto('/design-tokens-preview/', { waitUntil: 'load' });
        await waitForSettledLayout(page, false);
        await page.evaluate(() => window.scrollTo(0, 2373));
        await page.evaluate(
          () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
        );

        const anchorBefore = await page.evaluate(() => {
          const header = document.querySelector('[data-sc-shell-header="1"]')!;
          const headerBottom = header.getBoundingClientRect().bottom;
          const scope = document.querySelector('main') || document.body;
          const blocks = Array.from(
            scope.querySelectorAll('h1, h2, h3, h4, p, pre, .myst-code, table, figure, .myst-admonition')
          );
          const el = blocks.find((node) => {
            if (node.closest('dialog, #myst-primary-sidebar, nav.myst-outline, .sc-breadcrumbs-host')) return false;
            const r = node.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.top >= headerBottom && r.bottom > headerBottom + 1;
          })!;
          (window as unknown as { __scRapidAnchor?: Element }).__scRapidAnchor = el;
          const p = document.querySelector('main article p, main p') || el;
          const cs = getComputedStyle(p);
          const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.5;
          return {
            tag: el.tagName,
            offset: el.getBoundingClientRect().top - headerBottom,
            lineHeight: lh,
            scrollY: window.scrollY,
          };
        });

        for (let i = 0; i < 10; i++) {
          await page.setViewportSize({ width: 1180, height: 820 });
          await page.waitForTimeout(10);
          await page.setViewportSize({ width: 820, height: 1180 });
          await page.waitForTimeout(10);
        }

        await waitForSettledLayout(page, false);
        await page.waitForTimeout(100);

        const anchorAfter = await page.evaluate(() => {
          const header = document.querySelector('[data-sc-shell-header="1"]')!;
          const headerBottom = header.getBoundingClientRect().bottom;
          const el = (window as unknown as { __scRapidAnchor: Element }).__scRapidAnchor;
          const rect = el.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            headerBottom,
            offset: rect.top - headerBottom,
            scrollY: window.scrollY,
          };
        });

        expect(anchorAfter.scrollY).toBeGreaterThan(200);
        expect(anchorAfter.top).toBeGreaterThanOrEqual(anchorAfter.headerBottom - anchorBefore.lineHeight);
        expect(anchorAfter.bottom).toBeGreaterThan(anchorAfter.headerBottom);
        expect(Math.abs(anchorAfter.offset - anchorBefore.offset)).toBeLessThanOrEqual(anchorBefore.lineHeight + 2);
        return { anchorBefore, anchorAfter };
      }
    );
  });
});
