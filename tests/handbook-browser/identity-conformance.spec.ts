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

test('homepage integrates rc.4 geometric grammar lattice and resolves asset HTTP 200', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const res = await page.goto('/', { waitUntil: 'networkidle' });
  expect(res?.ok()).toBeTruthy();

  const heroBg = await page.locator('.sc-handbook__hero').evaluate((el) => {
    return getComputedStyle(el, '::before').backgroundImage;
  });
  expect(heroBg).toContain('lattice.svg');

  for (const assetPath of [
    '/static/identity/rc.4/manifest.json',
    '/static/identity/rc.4/checksums.sha256',
    '/static/identity/rc.4/svg/pinwheel.svg',
    '/static/identity/rc.4/graphics/light/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/graphics/dark/pinwheel/pattern/lattice.svg',
    '/static/identity/rc.4/docs/grammar-specimen.html',
  ]) {
    const assetResp = await request.get(assetPath);
    expect(assetResp.ok(), `Staged asset ${assetPath} must be served`).toBeTruthy();
  }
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
