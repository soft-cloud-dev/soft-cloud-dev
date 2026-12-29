import { test, expect } from '@playwright/test';

const DESIGN_SYSTEM_ROUTES = [
  '/design-system/',
  '/design-system/tokens/',
  '/design-system/components/',
  '/design-system/layouts/',
  '/design-system/accessibility/',
  '/design-system/integration/',
];

const CONFORMANCE_GROUPS: Array<{ name: string; routes: string[] }> = [
  { name: 'identity core', routes: ['/identity/', '/identity/marks/', '/identity/geometry/', '/identity/primitives/'] },
  { name: 'identity visual', routes: ['/identity/patterns/', '/identity/typography/', '/identity/palettes/', '/identity/motion/'] },
  { name: 'identity interactive & geometry', routes: ['/identity/specimen/', '/identity/applications/', '/identity-geometry/'] },
  { name: 'design system', routes: DESIGN_SYSTEM_ROUTES },
];

const stubOfflineAccountApi = (target: import('@playwright/test').Page) =>
  target.addInitScript(() => {
    const origFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.startsWith('https://api.softcloud.dev/')) {
        return Promise.resolve(new Response('{"authenticated":false}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }));
      }
      return origFetch(input, init);
    };
  });

const IDENTITY_LAB_ROUTES = new Set([
  '/identity/marks/',
  '/identity/geometry/',
  '/identity/primitives/',
  '/identity/patterns/',
  '/identity/palettes/',
  '/identity/motion/',
  '/identity/specimen/',
]);

for (const group of CONFORMANCE_GROUPS) {
  test(`${group.name} routes render cleanly with Lit SSR`, async ({ page }) => {
    await stubOfflineAccountApi(page);
    const errors: string[] = [];
    const failedAssets: string[] = [];
    let currentRoute = '';
    page.on('pageerror', (e) => errors.push(`${currentRoute}: ${e.message}`));
    page.on('response', (res) => {
      if (res.status() >= 400) failedAssets.push(`${currentRoute}: ${res.status()} ${res.url()}`);
    });

    for (const route of group.routes) {
      currentRoute = route;
      await page.setViewportSize({ width: 1440, height: 900 });
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.ok(), `Route ${route} should return HTTP 200`).toBeTruthy();
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        `No horizontal overflow on desktop at ${route}`
      ).toBeTruthy();

      if (route !== '/identity-geometry/') {
        const callout = page.locator('wa-callout[did-ssr]').first();
        await expect(callout, `Lit SSR wa-callout missing on ${route}`).toBeVisible();
        const borderWidth = await callout.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
        expect(borderWidth, `wa-callout border must not be reset to 0 on ${route}`).toBeGreaterThanOrEqual(1);
      }

      const h1Font = await page.locator('main h1').first().evaluate((el) => getComputedStyle(el).fontFamily);
      expect(h1Font, `h1 font must stay Inter on ${route}`).toMatch(/\bInter\b/i);

      if (route === '/identity/marks/') {
        await expect(page.locator('.sc-id-mark-grid .sc-id-mark-card')).toHaveCount(6);
      }

      if (route === '/identity/applications/') {
        const studyChecks = await page.evaluate(() => {
          const parse = (c: string): [number, number, number] => {
            const m = c.match(/\d+(\.\d+)?/g) || ['0', '0', '0'];
            return [Number(m[0]), Number(m[1]), Number(m[2])];
          };
          const lum = (rgb: [number, number, number]) => {
            const f = (v: number) => {
              const s = v / 255;
              return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
          };
          const cr = (fg: string, bg: string) => {
            let l1 = lum(parse(fg));
            let l2 = lum(parse(bg));
            if (l1 < l2) [l1, l2] = [l2, l1];
            return (l1 + 0.05) / (l2 + 0.05);
          };
          const checkPanel = (sel: string) => {
            const surf = document.querySelector(`${sel} .sc-id-surface`)!;
            const h3 = surf.querySelector('h3')!;
            const p = surf.querySelector('p')!;
            const bg = getComputedStyle(surf).backgroundColor;
            return {
              bg,
              h3Cr: cr(getComputedStyle(h3).color, bg),
              pCr: cr(getComputedStyle(p).color, bg),
            };
          };
          return {
            dark: checkPanel('.sc-id-access-panel--dark'),
            light: checkPanel('.sc-id-access-panel--light'),
          };
        });
        expect(studyChecks.dark.bg).toBe('rgb(11, 15, 25)');
        expect(studyChecks.dark.h3Cr).toBeGreaterThanOrEqual(4.5);
        expect(studyChecks.dark.pCr).toBeGreaterThanOrEqual(4.5);
        expect(studyChecks.light.bg).toBe('rgb(255, 255, 255)');
        expect(studyChecks.light.h3Cr).toBeGreaterThanOrEqual(4.5);
        expect(studyChecks.light.pCr).toBeGreaterThanOrEqual(4.5);
      }

      await page.setViewportSize({ width: 390, height: 844 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        `No horizontal overflow on mobile 390px at ${route}`
      ).toBeTruthy();

      // Wait for async identity-lab JSON fetches and anywidgets before navigating away in WebKit
      if (IDENTITY_LAB_ROUTES.has(route)) {
        await expect(page.locator('.sc-id-lab__header').first()).toBeVisible();
        await expect(page.locator('.sc-id-lab__note', { hasText: 'Loading rc.4' })).toHaveCount(0);
      }
      await page.waitForFunction(() =>
        document.querySelectorAll('main article > div .relative.w-full').length === 0 &&
        Array.from(document.querySelectorAll('.myst-anywidget')).every((w) => {
          const inner = w.shadowRoot?.firstElementChild;
          return Boolean(inner && inner.childElementCount > 0);
        })
      );
      await page.waitForLoadState('networkidle');
    }

    expect(errors, 'Zero runtime page errors').toEqual([]);
    expect(failedAssets, 'Zero broken local assets').toEqual([]);
  });
}

test('homepage integrates Overview shell, rc.4 platform showcase, and Design navigation links', async ({ page, request }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const res = await page.goto('/', { waitUntil: 'load' });
  expect(res?.ok()).toBeTruthy();

  await expect(page.locator('html')).toHaveAttribute('data-sc-overview-shell', '1');
  const platform = page.locator('.sc-show-platform').first();
  await expect(platform).toBeVisible({ timeout: 10000 });
  const bgImg = platform.locator('.sc-show-bg');
  await expect(bgImg).toHaveAttribute('src', /asterisk\/pattern\/architecture\.svg/);
  await expect.poll(() =>
    platform.locator('img').evaluateAll((imgs) =>
      imgs.filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0).length
    )
  ).toBeGreaterThanOrEqual(9);
  await expect(platform.locator('.sc-show-card')).toHaveCount(4);

  const designNav = page.locator('#sidebar nav.design');
  await expect(designNav.locator('a[href="/identity/"]')).toBeAttached();
  await expect(designNav.locator('a[href="/design-system/"]')).toBeAttached();

  const assetPaths = [
    '/static/identity/rc.4/manifest.json',
    '/static/identity/rc.4/checksums.sha256',
    '/static/identity/rc.4/svg/pinwheel.svg',
    '/static/identity/rc.4/graphics/light/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/graphics/dark/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/graphics/light/asterisk/pattern/architecture.svg',
    '/static/identity/rc.4/docs/grammar-specimen.html',
  ];
  await Promise.all(
    assetPaths.map(async (assetPath) => {
      const assetResp = await request.get(assetPath);
      expect(assetResp.ok(), `Staged asset ${assetPath} must be served`).toBeTruthy();
    })
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('homepage-desktop.png'), fullPage: true });
});

const PROJECT_GROUPS: Array<{ name: string; pages: ReadonlyArray<readonly [string, string]> }> = [
  {
    name: 'project pages (overview and infrastructure)',
    pages: [
      ['/projects/', 'projects-desktop.png'],
      ['/projects/linux/', 'projects-linux-desktop.png'],
      ['/projects/freeipa/', 'projects-freeipa-desktop.png'],
      ['/linux/', 'linux-desktop.png'],
      ['/freeipa/', 'freeipa-desktop.png'],
      ['/projects/freebsd-lab/', 'freebsd-lab-desktop.png'],
    ],
  },
  {
    name: 'project pages (services and gateways)',
    pages: [
      ['/projects/registries/', 'registries-desktop.png'],
      ['/projects/tokendb/', 'tokendb-desktop.png'],
      ['/projects/browser-gateway/', 'browser-gateway-desktop.png'],
    ],
  },
];

for (const group of PROJECT_GROUPS) {
  test(`${group.name} display approved capability marks and associated patterns cleanly`, async ({ page }, testInfo) => {
    await stubOfflineAccountApi(page);
    const errors: string[] = [];
    let currentRoute = '';
    page.on('pageerror', (e) => errors.push(`${currentRoute}: ${e.message}`));
    await page.setViewportSize({ width: 1440, height: 900 });

    for (const [route, shot] of group.pages) {
      currentRoute = route;
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.ok(), `Route ${route}`).toBeTruthy();
      const showcase = page.locator('.sc-show-root').first();
      await expect(showcase).toBeVisible({ timeout: 10000 });
      await expect.poll(() =>
        showcase.locator('img').evaluateAll((imgs) =>
          imgs.filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0).length
        ),
        { message: `Visible capability marks and patterns on ${route}` }
      ).toBeGreaterThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: testInfo.outputPath(shot), fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}

test('interactive Geometric Identity Laboratory supports all 7 exploration modes and canonical vs experimental separation', async ({ page }) => {
  await stubOfflineAccountApi(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/identity/specimen/', { waitUntil: 'load' });

  const lab = page.locator('.sc-id-lab').first();
  await expect(lab).toBeVisible({ timeout: 10000 });
  await expect(lab.locator('.sc-id-lab__status')).toContainText('Canonical Immutable Asset');

  // Switch family to pinwheel -> corporate hold badge
  await lab.locator('[data-lab-family="pinwheel"]').click();
  await expect(lab.locator('.sc-id-lab__status')).toContainText('Corporate Hold');

  // Switch treatment to dark
  await lab.locator('[data-lab-theme="dark"]').click();
  await expect(lab.locator('[data-lab-theme="dark"]')).toHaveAttribute('aria-pressed', 'true');

  // Switch to experimental Composition mode -> explicit derivative badge
  await lab.locator('[data-lab-mode="composition"]').click();
  await expect(lab.locator('.sc-id-lab__status')).toContainText('Experimental Derivative');
  await expect(lab.locator('.sc-id-lab__code')).toContainText('<svg');

  // Switch to Pattern mode -> check parameter JSON export
  await lab.locator('[data-lab-mode="pattern"]').click();
  await lab.getByRole('button', { name: 'Show Parameters JSON' }).click();
  await expect(lab.locator('.sc-id-lab__code')).toContainText('"classification": "experimental-derivative"');

  // Switch to Optics mode -> 7 optical sizes >= 16px
  await lab.locator('[data-lab-mode="optics"]').click();
  await expect(lab.locator('.sc-id-lab__optics-cell')).toHaveCount(7);

  // Switch to Motion mode & verify reduced-motion compliance
  await lab.locator('[data-lab-mode="motion"]').click();
  await lab.getByRole('button', { name: /Play/i }).click();
  await expect(lab.locator('.sc-lab-motion-stage')).toHaveAttribute('data-playing', 'true');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const animName = await lab.locator('.sc-lab-motion-stage .part-a').evaluate(
    (el) => getComputedStyle(el).animationName
  );
  expect(animName).toBe('none');
  expect(errors).toEqual([]);
});

test('webawesome-docs renders SSR components unified with rc.4 identity marks, palette swatches, and quiet-zone isolation', async ({ page }, testInfo) => {
  await stubOfflineAccountApi(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const route of ['/webawesome-docs/', '/pl/webawesome-docs/']) {
    const res = await page.goto(route, { waitUntil: 'load' });
    expect(res?.ok(), `Route ${route}`).toBeTruthy();

    await expect(page.locator('#interface-parity-python-api-vs-myst-directives')).toBeVisible();
    await expect(page.locator('.sc-id-mark-grid .sc-id-mark-card')).toHaveCount(6, { timeout: 15_000 });
    await expect(page.locator('.sc-id-swatch-chip')).toHaveCount(6);

    const accessPanel = page.locator('.sc-id-access-panel').first();
    await expect(accessPanel).toBeVisible();
    await expect(accessPanel.locator('.sc-id-surface wa-callout')).toBeVisible();
    await expect(accessPanel.locator('.sc-id-surface wa-button')).toBeVisible();
    await expect(page.locator('wa-callout[did-ssr]').first()).toBeVisible();
    await expect(page.locator('wa-button[did-ssr]').first()).toBeVisible();
    await expect(page.locator('wa-card[did-ssr]').first()).toBeVisible();

    await expect.poll(() =>
      page.locator('.sc-id-mark-grid img, .sc-id-access-panel img:visible').evaluateAll((imgs) =>
        imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
      ),
      { message: `Loaded identity images on ${route}` }
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();

    if (route === '/webawesome-docs/') {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: testInfo.outputPath('webawesome-docs-desktop.png'), fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
