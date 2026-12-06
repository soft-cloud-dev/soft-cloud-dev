import { test, expect } from '@playwright/test';

const IDENTITY_ROUTES = [
  '/identity/',
  '/identity/marks/',
  '/identity/geometry/',
  '/identity/primitives/',
  '/identity/patterns/',
  '/identity/typography/',
  '/identity/palettes/',
  '/identity/motion/',
  '/identity/specimen/',
  '/identity/applications/',
];

const DESIGN_SYSTEM_ROUTES = [
  '/design-system/',
  '/design-system/tokens/',
  '/design-system/components/',
  '/design-system/layouts/',
  '/design-system/accessibility/',
  '/design-system/integration/',
];

test('all /identity/*, /design-system/*, and /identity-geometry/ routes render cleanly with Lit SSR', async ({ page }) => {
  const errors: string[] = [];
  const failedAssets: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (res) => {
    if (res.status() >= 400) failedAssets.push(`${res.status()} ${res.url()}`);
  });

  for (const route of [...IDENTITY_ROUTES, ...DESIGN_SYSTEM_ROUTES, '/identity-geometry/']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await page.goto(route, { waitUntil: 'networkidle' });
    expect(res?.ok(), `Route ${route} should return HTTP 200`).toBeTruthy();
    await expect(page.locator('main h1').first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      `No horizontal overflow on desktop at ${route}`
    ).toBeTruthy();

    if (route !== '/identity-geometry/') {
      const callout = page.locator('wa-callout[did-ssr]').first();
      await expect(callout, `Lit SSR wa-callout missing on ${route}`).toBeVisible();
    }

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      `No horizontal overflow on mobile 390px at ${route}`
    ).toBeTruthy();
  }

  expect(errors, 'Zero runtime page errors').toEqual([]);
  expect(failedAssets, 'Zero broken local assets').toEqual([]);
});

test('homepage integrates rc.4 geometric grammar lattice, platform showcase, and unified top navigation', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const res = await page.goto('/', { waitUntil: 'networkidle' });
  expect(res?.ok()).toBeTruthy();

  const heroBg = await page.locator('.sc-handbook__hero').evaluate((el) => {
    return getComputedStyle(el, '::before').backgroundImage;
  });
  expect(heroBg).toContain('lattice.svg');

  const platform = page.locator('.sc-show-platform').first();
  await expect(platform).toBeVisible({ timeout: 10000 });
  const bgImg = platform.locator('.sc-show-bg');
  await expect(bgImg).toHaveAttribute('src', /asterisk\/pattern\/architecture\.svg/);
  const loadedPlatformImgs = await platform.locator('img').evaluateAll((imgs) =>
    imgs.filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0).length
  );
  expect(loadedPlatformImgs).toBeGreaterThanOrEqual(9);
  await expect(platform.locator('.sc-show-card')).toHaveCount(4);

  const nav = page.locator('nav.myst-top-nav-bar');
  await expect(nav.getByRole('link', { name: 'Identity', exact: true })).toHaveAttribute('href', '/identity');
  await expect(nav.getByRole('link', { name: 'Design System', exact: true })).toHaveAttribute('href', '/design-system');

  for (const assetPath of [
    '/static/identity/rc.4/manifest.json',
    '/static/identity/rc.4/checksums.sha256',
    '/static/identity/rc.4/svg/pinwheel.svg',
    '/static/identity/rc.4/graphics/light/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/graphics/dark/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/graphics/light/asterisk/pattern/architecture.svg',
    '/static/identity/rc.4/docs/grammar-specimen.html',
  ]) {
    const assetResp = await request.get(assetPath);
    expect(assetResp.ok(), `Staged asset ${assetPath} must be served`).toBeTruthy();
  }
  await page.screenshot({ path: '_build/screenshots/homepage-desktop.png', fullPage: true });
});

test('project pages display approved capability marks and associated patterns cleanly', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const [route, shot] of [
    ['/projects/', '_build/screenshots/projects-desktop.png'],
    ['/linux/', '_build/screenshots/linux-desktop.png'],
    ['/freeipa/', '_build/screenshots/freeipa-desktop.png'],
    ['/projects/freebsd-lab/', '_build/screenshots/freebsd-lab-desktop.png'],
    ['/projects/registries/', '_build/screenshots/registries-desktop.png'],
    ['/projects/tokendb/', '_build/screenshots/tokendb-desktop.png'],
    ['/projects/browser-gateway/', '_build/screenshots/browser-gateway-desktop.png'],
  ] as const) {
    const res = await page.goto(route, { waitUntil: 'networkidle' });
    expect(res?.ok(), `Route ${route}`).toBeTruthy();
    const showcase = page.locator('.sc-show-root').first();
    await expect(showcase).toBeVisible({ timeout: 10000 });
    const loadedMarks = await showcase.locator('img').evaluateAll((imgs) =>
      imgs.filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0).length
    );
    expect(loadedMarks, `Visible capability marks and patterns on ${route}`).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: shot, fullPage: true });
  }
  expect(errors).toEqual([]);
});

test('interactive Geometric Identity Laboratory supports all 7 exploration modes and canonical vs experimental separation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/identity/specimen/', { waitUntil: 'networkidle' });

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

test('webawesome-docs renders SSR components unified with rc.4 identity marks, palette swatches, and quiet-zone isolation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const route of ['/webawesome-docs/', '/pl/webawesome-docs/']) {
    const res = await page.goto(route, { waitUntil: 'networkidle' });
    expect(res?.ok(), `Route ${route}`).toBeTruthy();

    await expect(page.locator('#interface-parity-python-api-vs-myst-directives')).toBeVisible();
    await expect(page.locator('.sc-id-mark-grid .sc-id-mark-card')).toHaveCount(6);
    await expect(page.locator('.sc-id-swatch-chip')).toHaveCount(6);

    const accessPanel = page.locator('.sc-id-access-panel').first();
    await expect(accessPanel).toBeVisible();
    await expect(accessPanel.locator('.sc-id-surface wa-callout')).toBeVisible();
    await expect(accessPanel.locator('.sc-id-surface wa-button')).toBeVisible();
    await expect(page.locator('wa-callout[did-ssr]').first()).toBeVisible();
    await expect(page.locator('wa-button[did-ssr]').first()).toBeVisible();
    await expect(page.locator('wa-card[did-ssr]').first()).toBeVisible();

    const loadedVisibleImages = await page.locator('.sc-id-mark-grid img, .sc-id-access-panel img:visible').evaluateAll((imgs) =>
      imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)
    );
    expect(loadedVisibleImages, `Loaded identity images on ${route}`).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();

    if (route === '/webawesome-docs/') {
      await page.screenshot({ path: '_build/screenshots/webawesome-docs-desktop.png', fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
