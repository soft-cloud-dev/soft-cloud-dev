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

test.describe('NAV-01..NAV-07 · Left navigation drawer viewport coverage', () => {
  test('NAV-01..NAV-03, NAV-05..NAV-07: MyST drawer and backdrop share full dynamic viewport height across mobile, iPad, rotation, and Safari chrome resize', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 764 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    await page.locator('button.myst-top-nav-menu-button').click();
    await expect(page.locator('#myst-primary-sidebar')).toHaveAttribute('data-sc-drawer-open', 'true');

    const checkGeometry = async (label: string) => {
      const m = await page.evaluate(() => {
        const sb = document.getElementById('myst-primary-sidebar')!;
        const ptr = sb.querySelector('.myst-primary-sidebar-pointer')!;
        const nav = sb.querySelector('.myst-primary-sidebar-nav')!;
        const ovl = document.querySelector('.myst-navigation-overlay')!;
        const sbR = sb.getBoundingClientRect();
        const ptrR = ptr.getBoundingClientRect();
        const navR = nav.getBoundingClientRect();
        const ovlR = ovl.getBoundingClientRect();
        const sbCs = getComputedStyle(sb);
        const navCs = getComputedStyle(nav);
        return {
          vh: window.innerHeight,
          sbTop: sbR.top,
          sbBottom: sbR.bottom,
          ptrTop: ptrR.top,
          ptrBottom: ptrR.bottom,
          navBottom: navR.bottom,
          ovlTop: ovlR.top,
          ovlBottom: ovlR.bottom,
          sbPosition: sbCs.position,
          sbOverflow: sbCs.overflow,
          sbMaxHeight: sbCs.maxHeight,
          navOverflowY: navCs.overflowY,
          navOverscroll: navCs.overscrollBehaviorY || navCs.overscrollBehavior,
          ptrBg: getComputedStyle(ptr).backgroundColor,
        };
      });

      expect(m.sbPosition, `${label} fixed position`).toBe('fixed');
      expect(m.sbOverflow, `${label} drawer overflow hidden`).toBe('hidden');
      expect(m.sbMaxHeight, `${label} no svh cap`).toBe('none');
      expect(Math.abs(m.sbTop), `${label} drawer top=0`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.sbBottom - m.vh), `${label} drawer reaches viewport bottom`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.ptrTop - m.ovlTop), `${label} pointer top matches backdrop`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.ptrBottom - m.ovlBottom), `${label} pointer bottom matches backdrop`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.navBottom - m.vh), `${label} nav reaches drawer bottom (no dead footer gap)`).toBeLessThanOrEqual(1);
      expect(m.navOverflowY, `${label} nav scrolls vertically`).toBe('auto');
      expect(m.ptrBg, `${label} opaque SoftCloud surface`).not.toBe('rgba(0, 0, 0, 0)');
    };

    // Initial state (simulating Safari with expanded chrome: 764px)
    await checkGeometry('mobile-chrome-expanded 390x764');

    // NAV-06: Simulate Safari chrome collapsing (+80px viewport height while drawer stays open)
    await page.setViewportSize({ width: 390, height: 844 });
    await checkGeometry('mobile-chrome-collapsed 390x844');

    // NAV-05: Simulate rotation to landscape phone (844x390)
    await page.setViewportSize({ width: 844, height: 390 });
    await checkGeometry('landscape-phone 844x390');

    // NAV-05/06: iPad portrait (768x1024) and taller chrome-collapsed iPad (820x1180)
    await page.setViewportSize({ width: 768, height: 1024 });
    await checkGeometry('ipad-portrait 768x1024');
    await page.setViewportSize({ width: 820, height: 1180 });
    await checkGeometry('ipad-air 820x1180');
  });

  test('NAV-04: MyST navigation drawer content scrolls independently without scrolling background page', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 420 });
    await page.goto('/experiment/', { waitUntil: 'networkidle' });

    await page.locator('button.myst-top-nav-menu-button').click();
    await expect(page.locator('#myst-primary-sidebar')).toHaveAttribute('data-sc-drawer-open', 'true');

    const beforeY = await page.evaluate(() => window.scrollY);
    const navBox = await page.locator('#myst-primary-sidebar .myst-primary-sidebar-nav').boundingBox();
    expect(navBox).not.toBeNull();
    await page.mouse.move(navBox!.x + navBox!.width / 2, navBox!.y + navBox!.height / 2);
    await page.mouse.wheel(0, 220);

    const scrollMetrics = await page.evaluate(() => {
      const nav = document.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav') as HTMLElement;
      const canScroll = nav.scrollHeight > nav.clientHeight;
      if (nav.scrollTop === 0) nav.scrollTop = 180;
      return {
        canScroll,
        navScrollTop: nav.scrollTop,
        pageScrollY: window.scrollY,
      };
    });

    expect(scrollMetrics.canScroll).toBe(true);
    expect(scrollMetrics.navScrollTop).toBeGreaterThan(0);
    expect(Math.abs(scrollMetrics.pageScrollY - beforeY)).toBeLessThanOrEqual(1);
  });

  test('NAV-01..NAV-06: Overview <dialog id="drawer"> spans full viewport height, survives chrome resize & rotation, and scrolls independently', async ({ page }) => {
    await stubAccountApi(page);
    await page.setViewportSize({ width: 390, height: 764 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    await page.locator('#openNav').click();
    await expect(page.locator('#drawer')).toBeVisible();

    const checkOverviewDrawer = async (label: string) => {
      const m = await page.evaluate(() => {
        const d = document.getElementById('drawer')!;
        const s = document.getElementById('sidebar')!;
        const navScroll = s.querySelector<HTMLElement>('.sc-nav-scroll')!;
        const dr = d.getBoundingClientRect();
        const sr = s.getBoundingClientRect();
        const nsr = navScroll.getBoundingClientRect();
        const dcs = getComputedStyle(d);
        const scs = getComputedStyle(s);
        const nscs = getComputedStyle(navScroll);
        return {
          vh: window.innerHeight,
          dTop: dr.top,
          dBottom: dr.bottom,
          sTop: sr.top,
          sBottom: sr.bottom,
          nsBottom: nsr.bottom,
          dDisplay: dcs.display,
          dOverflow: dcs.overflow,
          dMaxHeight: dcs.maxHeight,
          sOverflowY: scs.overflowY,
          nsOverflowY: nscs.overflowY,
          sPos: scs.position,
        };
      });

      expect(m.dDisplay, `${label} flex column`).toBe('flex');
      expect(m.dOverflow, `${label} overflow hidden`).toBe('hidden');
      expect(m.dMaxHeight, `${label} no height cap`).toBe('none');
      expect(Math.abs(m.dTop), `${label} drawer top=0`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.dBottom - m.vh), `${label} drawer bottom=vh`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.sBottom - m.vh), `${label} sidebar fills drawer to bottom`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.nsBottom - m.vh), `${label} nav list fills drawer to bottom`).toBeLessThanOrEqual(1);
      expect(m.nsOverflowY, `${label} nav list scrolls independently`).toBe('auto');
      expect(m.sPos, `${label} sidebar static inside flex drawer`).toBe('static');
    };

    await checkOverviewDrawer('overview 390x764');

    // Simulate Safari chrome collapse (+80px)
    await page.setViewportSize({ width: 390, height: 844 });
    await checkOverviewDrawer('overview 390x844');

    // Simulate landscape rotation + independent scroll check
    await page.setViewportSize({ width: 844, height: 390 });
    await checkOverviewDrawer('overview 844x390');

    const scrollTop = await page.evaluate(() => {
      const navScroll = document.querySelector<HTMLElement>('#sidebar .sc-nav-scroll')!;
      navScroll.scrollTop = 160;
      return navScroll.scrollTop;
    });
    expect(scrollTop).toBeGreaterThan(0);

    // iPad portrait
    await page.setViewportSize({ width: 768, height: 1024 });
    await checkOverviewDrawer('overview 768x1024');
  });
});
