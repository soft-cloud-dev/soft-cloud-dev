import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { resolve } from 'node:path';

const locales = [
  { code: 'en', prefix: '', headline: 'Executable Handbook', quickHeading: 'Quick links', designFoundations: 'Design foundations', nav: ['Guides', 'Notebooks', 'UI Library', 'Projects'], cta: 'Open notebook' },
  { code: 'pl', prefix: '/pl', headline: 'Podręcznik wykonywalny', quickHeading: 'Szybkie linki', designFoundations: 'Podstawy projektowania', nav: ['Poradniki', 'Notatniki', 'Biblioteka UI', 'Projekty'], cta: 'Otwórz notatnik' },
  { code: 'de', prefix: '/de', headline: 'Ausführbares Handbuch', quickHeading: 'Schnellzugriff', designFoundations: 'Gestaltungsgrundlagen', nav: ['Anleitungen', 'Notebooks', 'UI-Bibliothek', 'Projekte'], cta: 'Notebook öffnen' },
  { code: 'es', prefix: '/es', headline: 'Manual ejecutable', quickHeading: 'Enlaces rápidos', designFoundations: 'Fundamentos de diseño', nav: ['Guías', 'Cuadernos', 'Biblioteca UI', 'Proyectos'], cta: 'Abrir cuaderno' },
  { code: 'fr', prefix: '/fr', headline: 'Manuel exécutable', quickHeading: 'Liens rapides', designFoundations: 'Bases du design', nav: ['Guides', 'Notebooks', 'Bibliothèque UI', 'Projets'], cta: 'Ouvrir le notebook' },
] as const;

const slugs = ['guides', 'notebooks', 'ui-library', 'projects'] as const;

const outputLabels: Record<string, string> = {
  en: 'Recorded output',
  pl: 'Zapisany wynik',
  de: 'Aufgezeichnete Ausgabe',
  es: 'Salida registrada',
  fr: 'Sortie enregistrée',
};

async function expectNotebookFits(page: Page) {
  const card = page.locator('article.notebook');
  await expect(card).toBeVisible();
  const codeWhitespace = await card.locator('pre code').evaluate(el => getComputedStyle(el).whiteSpace);
  expect(codeWhitespace).toBe('pre');
  const overflow = await card.locator('pre').evaluate(node => {
    const style = getComputedStyle(node);
    return {
      overflowX: style.overflowX,
      docOverflow: document.documentElement.scrollWidth - window.innerWidth,
      needsScroll: node.scrollWidth > node.clientWidth + 1,
    };
  });
  expect(overflow.docOverflow, 'Page must stay fixed horizontally even when code scrolls locally').toBeLessThanOrEqual(1);
  if (overflow.needsScroll) {
    expect(overflow.overflowX).toBe('auto');
  }
}

async function checkPlatform(page: Page, prefix: string, testInfo: TestInfo) {
  const host = page.locator('#identity-showcase-host');
  const link = host.locator('.sc-show-head a.project-directory');
  await expect(link).toBeVisible();
  await expect(host.locator('.sc-show-grid')).toBeVisible();
  await expect(link).toHaveAttribute('href', prefix + '/projects/');
  await expect(host.locator('a.project-directory')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const metrics = await host.evaluate(root => {
    const grid = root.querySelector<HTMLElement>('.sc-show-grid')!;
    const head = root.querySelector<HTMLElement>('.sc-show-head')!;
    return {
      viewport: window.innerWidth,
      gridWidth: grid.clientWidth,
      gridOverflow: grid.scrollWidth - grid.clientWidth,
      headerOverflow: head.scrollWidth - head.clientWidth,
      descriptionSizes: Array.from(grid.querySelectorAll('.sc-show-card p'),
        p => parseFloat(getComputedStyle(p).fontSize)),
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      diagramBoxes: Array.from(grid.querySelectorAll('.diagram svg'), svg => {
        const r = svg.getBoundingClientRect();
        return { width: r.width, height: r.height };
      }),
      sublinkBottoms: Array.from(grid.querySelectorAll('.sc-show-sublinks'),
        row => Math.round(row.getBoundingClientRect().bottom)),
    };
  });
  writeFileSync(testInfo.outputPath('platform-' + metrics.viewport + '.json'), JSON.stringify(metrics, null, 2));
  await testInfo.attach('platform-' + metrics.viewport + '.json', {
    body: JSON.stringify(metrics), contentType: 'application/json',
  });
  expect(metrics.gridOverflow).toBeLessThanOrEqual(1);
  expect(metrics.headerOverflow).toBeLessThanOrEqual(1);
  expect(metrics.descriptionSizes).toHaveLength(4);
  expect(Math.min(...metrics.descriptionSizes)).toBeGreaterThanOrEqual(16);
  expect(metrics.diagramBoxes).toHaveLength(4);
  for (const box of metrics.diagramBoxes) {
    expect(box.width).toBeGreaterThan(20);
    expect(box.height).toBeGreaterThan(20);
  }
  const expectedColumns = metrics.viewport <= 760 ? 1 : 2;
  expect(metrics.columns).toBe(expectedColumns);
  if (prefix) {
    await expect(host.locator('.sc-show-sublinks a[data-sc-en-only="1"] .sc-show-lang').first()).toHaveText('EN');
    await expect(host.locator(`.sc-show-sublinks a[href="${prefix}/projects/linux/"] .sc-show-lang`)).toHaveCount(0);
    await expect(host.locator(`.sc-show-sublinks a[href="${prefix}/projects/freeipa/"] .sc-show-lang`)).toHaveCount(0);
  } else {
    await expect(host.locator('.sc-show-lang')).toHaveCount(0);
  }
}

const stubOfflineAccountApi = (target: Page | import('@playwright/test').BrowserContext) =>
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

for (const locale of locales) {
  test(locale.code + ' overview homepage, sidebar, quick links, projects, and showcase', async ({ page }, testInfo) => {
    await stubOfflineAccountApi(page);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    const response = await page.goto(locale.prefix + '/', { waitUntil: 'load' });
    expect(response?.ok()).toBeTruthy();

    await expect(page.locator('html')).toHaveAttribute('lang', locale.code);
    await expect(page.locator('html')).toHaveAttribute('data-sc-overview-shell', '1');
    await expect(page.locator('#dock #sidebar')).toBeVisible();
    await expect(page.locator('main#main h1')).toHaveText(locale.headline);
    await expect(page.locator('nav.quick h2')).toHaveText(locale.quickHeading);
    await expect(page.locator('nav.quick a')).toHaveCount(3);
    await expect(page.locator('.overview-projects')).toHaveCount(0);
    await expect(page.locator('#identity-showcase-host .sc-show-platform')).toBeVisible({ timeout: 10000 });
    await checkPlatform(page, locale.prefix, testInfo);
    await expect(page.locator('#design-foundations-host .sc-show-layers strong')).toHaveText(locale.designFoundations);
    expect(await page.locator('#identity-showcase-host .sc-show-grid').evaluate((el) =>
      getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
    await expect(page.locator('.feature a.primary')).toContainText(locale.cta);
    await expect(page.locator('.feature a.primary')).toHaveAttribute(
      'href',
      new RegExp('^' + locale.prefix + '/(?:notebooks/)?experiment/$')
    );

    const sectionOrder = await page.locator('main#main > div, main#main > section, main#main > nav').evaluateAll(els =>
      els.map(el => el.className)
    );
    expect(sectionOrder.slice(0, 7)).toEqual([
      expect.stringContaining('intro'),
      expect.stringContaining('feature'),
      expect.stringContaining('stats'),
      expect.stringContaining('overview-showcase'),
      expect.stringContaining('quick'),
      expect.stringContaining('design-foundations'),
      expect.stringContaining('gallery'),
    ]);
    await expect(page.locator('nav.quick a').first()).toHaveAttribute(
      'href',
      new RegExp('^' + locale.prefix + '/guides/#.+$')
    );

    await expect(page.locator('#softcloud-account-menu-root')).toBeAttached();
    await expect(page.locator('.listenBox #listen')).toBeVisible();
    await expect(page.locator('#copy')).toBeVisible();
    await expect(page.locator('.feature .contours svg path')).toHaveCount(55);
    await expect(page.locator('nav.stats a[data-group]')).toHaveCount(4);
    await expect(page.locator('section.gallery#library .categories button[data-cat]')).toHaveCount(4);
    await expect(page.locator('section.gallery#library .gallery-pills button.gallery-pill[data-cat]')).toHaveCount(4);
    await expect(page.locator('section.gallery#library .catalog-all')).toBeVisible();

    const footerLinks = await page.locator('footer.overview-meta a').evaluateAll(els =>
      els.map(el => el.getAttribute('class') || el.getAttribute('title') || '')
    );
    expect(footerLinks.indexOf('source-link')).toBeGreaterThanOrEqual(0);
    expect(footerLinks.indexOf('Edit This Page')).toBeGreaterThan(footerLinks.indexOf('source-link'));

    if (locale.code === 'en') {
      await expect(page.locator('#openSearch')).toBeVisible();
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('overview-' + locale.code + '-desktop.png'), fullPage: true });

    for (const [vpWidth, expectedColumns] of [[1280, 2], [1024, 2], [760, 1]] as const) {
      await page.setViewportSize({ width: vpWidth, height: 900 });
      const metrics = await page.locator('#identity-showcase-host .sc-show-grid').evaluate((el) => ({
        columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
        overflow: el.scrollWidth - el.clientWidth,
      }));
      expect(metrics.columns).toBe(expectedColumns);
      expect(metrics.overflow).toBeLessThanOrEqual(1);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    await test.step(locale.code + ' search aliases find the notebook', async () => {
      await page.locator('#openSearch').click();
      for (const alias of ['python', 'py']) {
        await page.locator('#query').fill(alias);
        await expect(page.locator('#results a').first()).toHaveAttribute('href', locale.prefix + '/experiment/');
      }
      await page.keyboard.press('Escape');
    });

    await test.step(locale.code + ' output label CSS is localized', async () => {
      await page.addStyleTag({ url: '/static/handbook.css' });
      await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div data-name="outputs-container"></div>'));
      const output = page.locator('[data-name="outputs-container"]').first();
      await expect(output).toBeVisible();
      expect(await output.evaluate(el => getComputedStyle(el, '::before').content)).toBe(JSON.stringify(outputLabels[locale.code]));
    });
  });

  test(locale.code + ' mobile overview homepage at 390px and 320px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto(locale.prefix + '/', { waitUntil: 'load' });
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator('#openNav')).toBeVisible();
    await expect.poll(async () => {
      return page.locator('.mobile-logo img[alt="SoftCloud"]').evaluateAll(images =>
        images.some(element => {
          const img = element as HTMLImageElement;
          const rect = img.getBoundingClientRect();
          return img.complete && img.naturalWidth > 0 &&
            rect.width > 0 && rect.height > 0 &&
            rect.right > 0 && rect.left < window.innerWidth &&
            getComputedStyle(img).visibility === 'visible';
        })
      );
    }, { message: 'A loaded SoftCloud logo must be visible in the mobile toolbar' }).toBe(true);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      await expectNotebookFits(page);
      await checkPlatform(page, locale.prefix, testInfo);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBeTruthy();
      await page.screenshot({
        path: testInfo.outputPath('overview-' + locale.code + '-mobile-' + width + '.png'),
        fullPage: true,
      });
    }
  });

  test(locale.code + ' tablet overview fits cleanly without clipping', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const response = await page.goto(locale.prefix + '/', { waitUntil: 'load' });
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator('#identity-showcase-host .sc-show-platform')).toBeVisible({ timeout: 10000 });
    for (const width of [768, 820, 834, 900, 1024]) {
      await page.setViewportSize({ width, height: 1024 });
      await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      await expectNotebookFits(page);
      await checkPlatform(page, locale.prefix, testInfo);
      expect(await page.locator('#identity-showcase-host .sc-show-grid').evaluate((el) =>
        getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBeTruthy();
      await page.screenshot({
        path: testInfo.outputPath('overview-' + locale.code + '-tablet-' + width + '.png'),
        fullPage: true,
      });
    }
  });

  test(locale.code + ' canonical sidebar navigation remains in selected language during SPA transitions', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const origin = (baseURL ?? 'http://127.0.0.1:4174').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await page.goto(locale.prefix + '/guides/', { waitUntil: 'load' });
    await expect(page.locator('#sc-canonical-sidebar')).toBeVisible();
    for (const idx of [1, 2, 3, 0]) {
      const targetHref = `${locale.prefix}/${slugs[idx]}/`;
      const targetLink = page.locator(`#sc-canonical-sidebar a[href="${targetHref}"]`);
      const parentDetails = targetLink.locator('xpath=ancestor::details[1]');
      if ((await parentDetails.count()) > 0) {
        const isOpen = await parentDetails.evaluate((el) => (el as HTMLDetailsElement).open);
        if (!isOpen) {
          await parentDetails.locator('summary').click();
        }
      }
      await targetLink.click();
      await expect(page).toHaveURL(new RegExp('^' + origin + locale.prefix + '/' + slugs[idx] + '/?$'));
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await expect(page.locator(`#sc-canonical-sidebar a.selected[href="${targetHref}"]`)).toHaveAttribute('aria-current', 'page');
    }
  });
}

test('overview search dialog supports Ctrl+K, filtering, keyboard arrows, and light-dismiss', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  const finder = page.locator('#finder');
  await expect(finder).toBeHidden();

  await page.keyboard.press('Control+k');
  await expect(finder).toBeVisible();
  await expect(page.locator('#results a')).toHaveCount(8);

  await page.locator('#query').fill('FreeBSD');
  await expect(page.locator('#results a').first()).toContainText(/FreeBSD/i);

  await page.keyboard.press('ArrowDown');
  const firstHref = await page.locator('#results a').first().getAttribute('href');
  expect(firstHref).toContain('freebsd');

  await page.keyboard.press('Escape');
  await expect(finder).toBeHidden();
});

test('overview mobile drawer supports open, close button, Escape, and backdrop dismiss', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'load' });

  const openBtn = page.locator('#openNav');
  const drawer = page.locator('#drawer');
  const closeBtn = page.locator('#closeNav');

  await openBtn.click();
  await expect(drawer).toBeVisible();
  await expect(openBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(drawer.locator('#sidebar')).toBeVisible();

  await closeBtn.click();
  await expect(drawer).toBeHidden();
  await expect(openBtn).toHaveAttribute('aria-expanded', 'false');

  await openBtn.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  await openBtn.click();
  await expect(drawer).toBeVisible();
  await page.mouse.click(365, 400);
  await expect(drawer).toBeHidden();
});

test('overview theme toggle meets WCAG AA contrast and persists onto book-theme subpages', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/', { waitUntil: 'load' });

  const measureContrast = async () => page.evaluate(() => {
    const parseRgb = (cssColor: string): [number, number, number] => {
      const m = cssColor.match(/\d+(\.\d+)?/g);
      if (!m || m.length < 3) return [0, 0, 0];
      return [Number(m[0]), Number(m[1]), Number(m[2])];
    };
    const relLum = (rgb: [number, number, number]) => {
      const lin = rgb.map(v => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    const ratio = (fg: string, bg: string) => {
      let l1 = relLum(parseRgb(fg));
      let l2 = relLum(parseRgb(bg));
      if (l1 < l2) [l1, l2] = [l2, l1];
      return (l1 + 0.05) / (l2 + 0.05);
    };
    const effectiveBg = (el: Element | null): string => {
      let cur: Element | null = el;
      while (cur) {
        const bg = getComputedStyle(cur).backgroundColor;
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (m && (m[4] === undefined || parseFloat(m[4]) > 0.1)) return bg;
        cur = cur.parentElement;
      }
      return 'rgb(255, 255, 255)';
    };
    const targets: Array<[string, Element | null]> = [
      ['eyebrow', document.querySelector('.story .eyebrow')],
      ['primary-cta', document.querySelector('.feature a.primary')],
      ['quick-link', document.querySelector('nav.quick a')],
      ['sidebar-selected', document.querySelector('#sidebar .selected')],
      ['edit-link', document.querySelector('a[title="Edit This Page"]')],
    ];
    return targets
      .filter(([, el]) => el !== null)
      .map(([label, el]) => ({ label, ratio: ratio(getComputedStyle(el!).color, effectiveBg(el)) }));
  });

  const lightItems = await measureContrast();
  for (const item of lightItems) {
    expect(item.ratio, 'Light mode contrast for ' + item.label).toBeGreaterThanOrEqual(4.5);
  }

  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const darkItems = await measureContrast();
  for (const item of darkItems) {
    expect(item.ratio, 'Dark mode contrast for ' + item.label).toBeGreaterThanOrEqual(4.5);
  }
  await page.screenshot({ path: testInfo.outputPath('overview-en-dark-desktop.png'), fullPage: true });

  // Verify theme state is persisted for both Overview and book-theme subpages
  const persisted = await page.evaluate(() => ({
    softcloudTheme: localStorage.getItem('softcloud-theme'),
    mystTheme: localStorage.getItem('myst:theme'),
  }));
  expect(persisted).toEqual({ softcloudTheme: 'dark', mystTheme: 'dark' });

  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('nav.quick a').first().click();
  await expect(page).toHaveURL(/\/guides\/(?:#.+)?$/);
  const hasBookThemeShell = (await page.locator('nav.myst-top-nav-bar').count()) > 0;
  if (hasBookThemeShell) {
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  }
});

test('overview copy button announces feedback and handles storage SecurityError cleanly', async ({ page, baseURL }) => {
  const origin = (baseURL ?? 'http://127.0.0.1:4174').replace(/\/+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.addInitScript(() => {
    const blocked = {
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    };
    Object.defineProperty(window, 'localStorage', blocked);
    Object.defineProperty(window, 'sessionStorage', blocked);
  });

  const pageErrors: string[] = [];
  await stubOfflineAccountApi(page);
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('#copy').click();
  await expect(page.locator('#feedback')).not.toBeEmpty();

  await page.locator('#langButton').click();
  await page.locator('#languages a[lang="pl"]').click();
  await expect(page).toHaveURL(new RegExp('^' + origin + '/pl/$'));
  await expect(page.locator('main h1')).toHaveText('Podręcznik wykonywalny');
  expect(pageErrors).toEqual([]);
});

test('introduction and architecture remain reachable in all five locales', async ({ page }) => {
  for (const locale of locales) {
    for (const slug of ['introduction', 'architecture']) {
      const response = await page.request.get(locale.prefix + '/' + slug + '/');
      expect(response.ok(), locale.code + ' ' + slug).toBeTruthy();
    }
  }
});

test('localized UI Library entry identifies the English-only catalog', async ({ page, baseURL, context }) => {
  const errors: string[] = [];
  const failedResources: string[] = [];
  await stubOfflineAccountApi(context);
  const collectErrors = (target: Page) => {
    target.on('pageerror', error => errors.push(error.message));
    target.on('response', response => {
      if (response.status() >= 400) failedResources.push(`${response.status()} ${response.url()}`);
    });
  };
  collectErrors(page);
  context.on('page', collectErrors);
  const proxyCache = new Map<string, { status: number; headers: Record<string, string>; body: Buffer }>();
  await context.route('https://my.softcloud.dev/**', async route => {
    const reqUrl = new URL(route.request().url());
    const pathname = reqUrl.pathname === '/components' ? '/components/' : reqUrl.pathname;
    const localUrl = `${baseURL}${pathname}${reqUrl.search}`;
    let cached = proxyCache.get(localUrl);
    if (!cached) {
      const response = await route.fetch({ url: localUrl });
      const headers = { ...response.headers() };
      delete headers['content-encoding'];
      delete headers['content-length'];
      delete headers['transfer-encoding'];
      headers['cache-control'] = 'public, max-age=3600';
      cached = { status: response.status(), headers, body: await response.body() };
      proxyCache.set(localUrl, cached);
    }
    await route.fulfill(cached);
  });
  const catalogResponse = await page.goto('/components/');
  expect(catalogResponse?.ok(), '/components/ route must return HTTP 200').toBeTruthy();
  await expect(page.locator('main h1').first()).toContainText('Web Awesome — Component Catalog');

  for (const locale of locales) {
    const response = await page.goto(locale.prefix + '/ui-library/');
    expect(response?.ok(), locale.code + ' /ui-library/').toBeTruthy();
    const cta = page.locator('main a[href="https://my.softcloud.dev/components"]').first();
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute('target', '_blank');
    await expect(cta).toHaveAttribute('rel', 'noreferrer');
    if (locale.code === 'en' || locale.code === 'pl') {
      const [catalog] = await Promise.all([page.waitForEvent('popup'), cta.click()]);
      await catalog.waitForLoadState('load');
      await expect(catalog).toHaveURL('https://my.softcloud.dev/components');
      await expect(catalog.locator('main h1').first()).toContainText('Web Awesome — Component Catalog');
      await catalog.close();
    }
  }
  expect(errors).toEqual([]);
  expect(failedResources.filter(url => url.includes('127.0.0.1:4174'))).toEqual([]);
});

test('all published page payloads point to existing authoritative repository sources', async ({ request }) => {
  const response = await request.get('/i18n/route-manifest.json');
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  const entries: Array<{ localeCode: string; route: string; jsonPath: string }> = [];
  for (const page of Object.values(manifest.pages) as any[]) {
    for (const locale of locales) {
      const translation = page.translations[locale.code];
      if (!translation?.available) continue;
      const route = translation.route.replace(/\/$/, '');
      entries.push({
        localeCode: locale.code,
        route: translation.route,
        jsonPath: (route || '') + (page.slug ? '.json' : '/index.json'),
      });
    }
  }
  const chunkSize = 16;
  for (let i = 0; i < entries.length; i += chunkSize) {
    await Promise.all(entries.slice(i, i + chunkSize).map(async (entry) => {
      const payloadResponse = await request.get(entry.jsonPath);
      expect(payloadResponse.ok(), `${entry.localeCode} ${entry.route}`).toBeTruthy();
      const payload = await payloadResponse.json();
      const source = (entry.localeCode === 'en' ? '' : `i18n/${entry.localeCode}/`) + payload.location.replace(/^\//, '');
      expect(existsSync(resolve(source)), `repository source ${source}`).toBeTruthy();
      expect(payload.frontmatter.edit_url).toBe(`https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/${source}`);
      expect(payload.frontmatter.source_url).toBe(`https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/${source}`);
    }));
  }
  expect(entries.length).toBeGreaterThan(150);
});

test('non-handbook mobile navbar keeps visible clickable SoftCloud logo on /linux/', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto('/linux/', { waitUntil: 'load' });
  expect(response?.ok()).toBeTruthy();

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

    const linkBox = await page.locator('nav.myst-top-nav-bar .myst-home-link').boundingBox();
    expect(linkBox).not.toBeNull();
    expect(linkBox!.width, `Home link width at ${width}px`).toBeGreaterThanOrEqual(50);
    expect(linkBox!.height, `Home link height at ${width}px`).toBeGreaterThanOrEqual(16);

    const visibleLogo = await page.locator('nav.myst-top-nav-bar img[alt="SoftCloud"]').evaluateAll(images =>
      images.some(element => {
        const img = element as HTMLImageElement;
        const rect = img.getBoundingClientRect();
        return img.complete && img.naturalWidth > 0 &&
          rect.width >= 50 && rect.height >= 16 &&
          rect.right > 0 && rect.left < window.innerWidth &&
          getComputedStyle(img).visibility === 'visible';
      })
    );
    expect(visibleLogo, `Visible SoftCloud logo on /linux/ at ${width}px`).toBe(true);
  }
});

test('book-theme subpage mobile and tablet navigation drawer works on /guides/ and /pl/guides/', async ({ page }) => {
  await stubOfflineAccountApi(page);
  const pageErrors: string[] = [];
  await stubOfflineAccountApi(page);
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guides/', { waitUntil: 'load' });
  for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1010, height: 768 }]) {
    await page.setViewportSize(vp);
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const menuButton = page.locator('button.myst-top-nav-menu-button');
    const drawer = page.locator('#myst-primary-sidebar');
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('.myst-drawer-close-button')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  }

  await page.setViewportSize({ width: 980, height: 768 });
  await page.goto('/pl/guides/', { waitUntil: 'load' });
  await page.locator('button.myst-top-nav-menu-button').click();
  const plDrawer = page.locator('#myst-primary-sidebar');
  await expect(plDrawer).toBeVisible();
  await expect(plDrawer).toHaveAttribute('aria-label', 'Menu nawigacji');
  await expect(plDrawer.locator('.myst-drawer-close-button')).toHaveAttribute('aria-label', 'Zamknij menu');
  await page.keyboard.press('Escape');
  await expect(plDrawer).toBeHidden();
  expect(pageErrors).toEqual([]);
});

for (const locale of locales) {
  test(locale.code + ' built notebook output label and visual', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const response = await page.goto(locale.prefix + '/experiment/', { waitUntil: 'load' });
    expect(response?.ok()).toBeTruthy();
    const home = page.locator('nav.sc-breadcrumbs').getByRole('link', { name: 'SoftCloud Hub', exact: true });
    await expect(home).toHaveAttribute('href', locale.prefix + '/');
    await expect(home).toBeVisible();
    const icon = home.locator('wa-icon');
    await expect(icon).toHaveAttribute('src', /\/vendor\/fontawesome\/svgs\/regular\/house\.svg$/);
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(icon.locator('svg path').first()).toBeAttached();
    await expect(icon).toBeVisible();
    const output = page.locator('[data-name="outputs-container"]').first();
    await expect(output).toBeVisible();
    expect(await output.evaluate(el => getComputedStyle(el, '::before').content)).toBe(JSON.stringify(outputLabels[locale.code]));
    const streamOutput = output.locator('.myst-jp-stream-output').first();
    await expect(streamOutput).toBeVisible();
    const recordedText = (await streamOutput.innerText()).trim();
    expect(recordedText).toBe('3.12.14');
    await expect(output.locator('button.sc-nb-compare')).toBeVisible();
    const fullOutputText = await output.innerText();
    expect(fullOutputText).not.toContain('.gemini');
    expect(fullOutputText).not.toContain('worktrees');
    expect(fullOutputText).not.toContain('Executable:');
    await page.screenshot({ path: testInfo.outputPath('handbook-' + locale.code + '-notebook.png'), fullPage: true });
  });
}

test('projects catalog unifies four Reference Platform categories, six projects, and Polish EN badges', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const enRes = await page.goto('/projects/', { waitUntil: 'load' });
  expect(enRes?.ok()).toBeTruthy();
  await expect(page.locator('main article h2')).toHaveCount(4);
  await expect(page.locator('main .sc-show-root .sc-show-card')).toHaveCount(4);
  for (const [containerWidth, expectedColumns] of [[959, 2], [1160, 4]] as const) {
    await page.locator('main .sc-show-root').evaluate((el, width) => {
      (el as HTMLElement).style.width = width + 'px';
    }, containerWidth);
    const cols = await page.locator('main .sc-show-root .sc-show-grid').evaluate(el =>
      getComputedStyle(el).gridTemplateColumns.split(' ').length
    );
    expect(cols).toBe(expectedColumns);
  }
  await page.locator('main .sc-show-root').evaluate((el) => {
    (el as HTMLElement).style.width = '';
  });
  for (const needle of ['/linux', 'freebsd-lab', 'registries', 'tokendb', 'browser-gateway', '/freeipa']) {
    await expect(page.locator(`main article a[href*="${needle}"]`).first()).toBeVisible();
  }

  const plRes = await page.goto('/pl/projects/', { waitUntil: 'load' });
  expect(plRes?.ok()).toBeTruthy();
  await expect(page.locator('main article h2')).toHaveCount(4);
  await expect(page.locator('main .sc-show-root .sc-show-card')).toHaveCount(4);
  const plFreebsdBadge = await page
    .locator('main article a[href*="freebsd-lab"]:not(.sc-show-root *)')
    .first()
    .evaluate(el => getComputedStyle(el, '::after').content);
  expect(plFreebsdBadge).toBe('"EN"');
  const plLinuxLocalBadge = await page
    .locator('main article a[href="/pl/linux"]:not(.sc-show-root *)')
    .first()
    .evaluate(el => getComputedStyle(el, '::after').content);
  expect(plLinuxLocalBadge).toBe('none');
  await expect(page.locator('main .sc-show-root a[href="/projects/freebsd-lab"] .sc-show-lang')).toHaveText('EN');
  await expect(page.locator('main .sc-show-root a[href="/pl/projects/linux/"] .sc-show-lang')).toHaveCount(0);
});

test('notebook visual parity, compact mobile breadcrumbs, and theme sync across browser Back navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('.feature a.primary').click();
  await expect(page).toHaveURL(/\/experiment\/?$/);
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('#sc-canonical-sidebar a.selected[aria-current="page"]')).toBeVisible();

  await expect(page.locator('nav.sc-breadcrumbs .sc-breadcrumbs__expand')).toBeHidden();
  const desktopNb = await page.evaluate(() => {
    const code = document.querySelector('main article .myst-code-body code')!;
    const activeToc = document.querySelector('#sc-canonical-sidebar a.selected[aria-current="page"]')!;
    return {
      bodyBg: getComputedStyle(document.body).backgroundColor,
      codeSize: parseFloat(getComputedStyle(code).fontSize),
      tocBorderLeft: getComputedStyle(activeToc).borderLeftWidth,
    };
  });
  expect(desktopNb.bodyBg).toBe('rgb(8, 13, 24)');
  expect(desktopNb.codeSize).toBeGreaterThanOrEqual(16);
  expect(desktopNb.tocBorderLeft).toBe('4px');

  // Toggle notebook to light, go Back: Overview must follow the last choice.
  await page.locator('.myst-theme-button').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.goBack({ waitUntil: 'load' });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/experiment/', { waitUntil: 'networkidle' });
  await expect(page.locator('.sc-nb-actions')).toBeVisible();
  const gap390 = await page.evaluate(() => {
    const h1 = document.querySelector('main h1')!;
    const outline = document.querySelector('main article .myst-outline-section');
    const actions = document.querySelector('main article .sc-nb-actions')!;
    return {
      outlineTopDelta: outline ? outline.getBoundingClientRect().top - h1.getBoundingClientRect().bottom : 0,
      actionsTopDelta: actions.getBoundingClientRect().top - (outline ? outline.getBoundingClientRect().bottom : h1.getBoundingClientRect().bottom),
    };
  });
  expect(gap390.outlineTopDelta).toBeGreaterThanOrEqual(8);
  expect(gap390.outlineTopDelta).toBeLessThanOrEqual(60);
  expect(gap390.actionsTopDelta).toBeGreaterThanOrEqual(0);
  expect(gap390.actionsTopDelta).toBeLessThanOrEqual(48);

  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator('nav.sc-breadcrumbs li:visible')).toHaveCount(3);
  await page.goto('/design-system/tokens/', { waitUntil: 'load' });
  const expandBtn = page.locator('nav.sc-breadcrumbs .sc-breadcrumbs__expand');
  await expect(page.locator('nav.sc-breadcrumbs li:visible')).toHaveCount(2);
  await expect(expandBtn).toBeVisible();
  await expandBtn.click();
  await expect(page.locator('nav.sc-breadcrumbs')).toHaveAttribute('data-sc-expanded', '1');
  await expect(page.locator('nav.sc-breadcrumbs li:visible')).toHaveCount(4);
});

test('search no-match hint excludes the typed term and offers the notebook catalog', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('#openSearch').click();
  await page.locator('#query').fill('Python 999');
  await expect(page.locator('#matches')).toHaveText('No results. Try “Linux” or “FreeBSD”.');
  await expect(page.locator('#results a').first()).toHaveAttribute('href', '/notebooks/');
});

test('MyST keeps unified utility header on one row and aligns desktop rail with >= 32px content gutter', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });
  const overview = await page.evaluate(() => ({
    rail: document.querySelector('#dock')!.getBoundingClientRect().right,
    logo: document.querySelector('#sidebar img')!.getBoundingClientRect().left,
    height: document.querySelector('header')!.getBoundingClientRect().height,
  }));

  await page.locator('.feature a.primary').click();
  await expect(page.locator('.myst-top-nav')).toBeVisible();
  await expect(page.locator('.sc-lang-trigger')).toBeVisible();
  await expect(page.locator('#sc-canonical-sidebar')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const topNavLinks = Array.from(document.querySelectorAll('.myst-top-nav-item'),
        el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      const utilities = ['.myst-search-bar', '#softcloud-lang-switcher-root', '.myst-theme-button']
        .map(sel => rect(sel))
        .filter(r => r.width > 0 && r.height > 0);
      const rail = rect('.myst-primary-sidebar-pointer');
      return {
        visibleOldNavItems: topNavLinks.length,
        utilityCount: utilities.length,
        utilityRows: new Set(utilities.map(r => Math.round((r.top + r.height / 2) / 10))).size,
        logo: rect('.myst-home-link img').left,
        header: rect('.myst-top-nav').bottom,
        rail: { left: rail.left, right: rail.right, top: rail.top, bottom: rail.bottom },
        title: rect('main h1').left,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(layout.visibleOldNavItems).toBe(0);
    expect(layout.utilityCount).toBe(3);
    expect(layout.utilityRows).toBe(1);
    expect(layout.overflow).toBeLessThanOrEqual(1);
    if (width >= 1280) {
      expect(layout.rail.left).toBe(0);
      expect(Math.abs(layout.rail.top - layout.header)).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.rail.bottom - 800)).toBeLessThanOrEqual(1);
      expect(layout.title - layout.rail.right).toBeGreaterThanOrEqual(32);
    }
    if (width === 1440) {
      expect(Math.abs(layout.rail.right - overview.rail)).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.logo - overview.logo)).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.header - overview.height)).toBeLessThanOrEqual(1);
    }
  }
});

test('Overview and notebook keep the same mobile logo position and toolbar height', async ({ page }) => {
  for (const width of [320, 390, 600]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const logo = page.locator('.mobile-logo img:visible');
    await expect(logo).toBeVisible();
    const before = await logo.boundingBox();
    const height = await page.locator('header.toolbar').evaluate(el => el.getBoundingClientRect().height);
    await page.locator('.feature a.primary').click();
    await expect(page.locator('.sc-lang-trigger')).toBeVisible();
    const after = page.locator('.myst-home-link img:visible');
    await expect(after).toBeVisible();
    await expect.poll(async () => {
      const box = await after.boundingBox();
      return box && before ? Math.max(Math.abs(box.x - before.x), Math.abs(box.width - before.width)) : Infinity;
    }).toBeLessThanOrEqual(1);
    expect(await page.locator('.myst-top-nav').evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  }
});

test('Contents follows the reader, without moving focus or scrolling the article', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto('/architecture/');
  const nav = page.locator('nav.myst-outline');
  const current = nav.locator('a[aria-current="location"]');
  const links = nav.locator('li a');
  await expect(current).toHaveAttribute('href', await links.first().getAttribute('href') as string);
  const last = await links.last().getAttribute('href') as string;
  await page.keyboard.press('End');
  await expect(current).toHaveAttribute('href', last);
  await expect(current).toBeInViewport({ ratio: 0.99 });
  await expect(nav.locator('button')).toBeInViewport();
  await expect(current).not.toBeFocused();
  const endY = await page.evaluate(() => scrollY);
  await nav.locator('button').click();
  await expect(nav.locator('button')).toHaveAttribute('aria-expanded', 'false');
  await nav.locator('button').click();
  await expect(current).toHaveAttribute('href', last);
  await expect(current).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => scrollY)).toBe(endY);
  await nav.locator('a[href="#id-3-4-myst-yml"]').click();
  await expect(page.locator('#id-3-4-myst-yml')).toBeInViewport();
  await expect(current).toHaveAttribute('href', '#id-3-4-myst-yml');
  await expect(current).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Home');
  await expect(current).toHaveAttribute('href', await links.first().getAttribute('href') as string);
  await expect(current).toBeInViewport({ ratio: 0.99 });
});

test('Contents tracks keyboard focus inside a section and leaves the inline mobile list alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/architecture/#id-3-2-gitignore');
  const current = page.locator('nav.myst-outline a[aria-current="location"]');
  await expect(current).toHaveAttribute('href', '#id-3-2-gitignore');
  const anchor = page.locator('#id-3-3-requirements-in a');
  await anchor.focus();
  await expect(current).toHaveAttribute('href', '#id-3-3-requirements-in');
  await expect(anchor).toBeFocused();
  // Focusing a heading below the fold also causes a browser scroll event.
  const next = page.locator('#id-3-5-computational-notebook-notebooks-experiment-ipynb a');
  await next.focus();
  await expect(next).toBeInViewport();
  await expect(current).toHaveAttribute('href', await next.getAttribute('href') as string);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(() => page.locator('.myst-outline').evaluate(el =>
    getComputedStyle(el.parentElement!.parentElement!).position)).not.toBe('sticky');
  await expect(next).toBeFocused();
});

test('hero contours, #compare modal, and WCAG AA contrast in light and dark modes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  await expect(page.locator('.feature .contours svg path')).toHaveCount(55);
  const mainBeforeDisplay = await page.evaluate(() => getComputedStyle(document.querySelector('main')!, '::before').display);
  expect(mainBeforeDisplay).toBe('none');

  const measureCompareContrast = async () => page.evaluate(() => {
    const parseRgb = (cssColor: string): [number, number, number] => {
      const m = cssColor.match(/\d+(\.\d+)?/g);
      if (!m || m.length < 3) return [0, 0, 0];
      return [Number(m[0]), Number(m[1]), Number(m[2])];
    };
    const relLum = (rgb: [number, number, number]) => {
      const lin = rgb.map(v => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    const ratio = (fg: string, bg: string) => {
      let l1 = relLum(parseRgb(fg));
      let l2 = relLum(parseRgb(bg));
      if (l1 < l2) [l1, l2] = [l2, l1];
      return (l1 + 0.05) / (l2 + 0.05);
    };
    const btn = document.querySelector('#compare')!;
    const card = document.querySelector('article.notebook')!;
    const fg = getComputedStyle(btn).color;
    const bg = getComputedStyle(card).backgroundColor;
    return { fg, bg, ratio: ratio(fg, bg) };
  });

  for (const mode of ['light', 'dark'] as const) {
    if (mode === 'dark') {
      await page.locator('#theme').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    const base = await measureCompareContrast();
    expect(base.ratio, `#compare default contrast in ${mode}`).toBeGreaterThanOrEqual(4.5);

    await page.locator('#compare').hover();
    const hovered = await measureCompareContrast();
    expect(hovered.ratio, `#compare hover contrast in ${mode}`).toBeGreaterThanOrEqual(4.5);

    await page.keyboard.press('Tab');
    await page.locator('#compare').focus();
    await expect(page.locator('#compare')).toBeFocused();
    const focused = await measureCompareContrast();
    expect(focused.ratio, `#compare focus-visible contrast in ${mode}`).toBeGreaterThanOrEqual(4.5);
  }

  await page.locator('#compare').click();
  const detail = page.locator('dialog#detail');
  await expect(detail).toBeVisible();
  const input = detail.locator('input[type="search"]');
  await expect(input).toBeFocused();
  const output = detail.locator('output');

  await input.fill('3.12.14');
  await expect(output.locator('.sc-compare-status.is-match')).toContainText('Python version match');
  await expect(output.locator('.sc-compare-detail')).toHaveText('Your version is 3.12.14. This matches the pinned 3.12.14 runtime.');
  await input.fill('Python 3.12.14');
  await expect(output.locator('.sc-compare-status.is-match')).toContainText('Python version match');
  await input.fill('3.12.13');
  await expect(output.locator('.sc-compare-status.is-mismatch')).toHaveText('Python version mismatch');
  await expect(output.locator('.sc-compare-detail')).toHaveText('Your version is 3.12.13. This notebook requires 3.12.14.');
  const setupLink = output.locator('a.compare-setup-link');
  await expect(setupLink).toHaveText('View environment setup →');
  await expect(setupLink).toHaveAttribute('href', '/experiment/#reproduce-locally');
  await input.fill('');
  await expect(output).toHaveText('');

  await detail.locator('button.tool').click();
  await expect(detail).toBeHidden();
});

test('nav.stats opens localized #detail inspector, preserves modifier navigation, and formats EN badges', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  const statsTiles = page.locator('nav.stats a[data-group]');
  await expect(statsTiles).toHaveCount(4);
  await expect(statsTiles.locator('strong')).toHaveText(['3', '3', '6', '90']);

  for (const [idx, expectedCount, expectedHref] of [
    ['0', 3, '/guides/'],
    ['1', 3, '/notebooks/'],
    ['2', 6, '/projects/'],
  ] as const) {
    await page.locator(`nav.stats a[data-group="${idx}"]`).click();
    const detail = page.locator('dialog#detail');
    await expect(detail).toBeVisible();
    await expect(detail.locator('.component')).toHaveCount(expectedCount);
    await expect(detail.locator('a.visit')).toHaveAttribute('href', expectedHref);
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
  }

  const ctrlNotPrevented = await page.locator('nav.stats a[data-group="0"]').evaluate((el) => {
    let notPrevented = false;
    const guard = (ev: MouseEvent) => {
      notPrevented = !ev.defaultPrevented;
      ev.preventDefault();
    };
    el.addEventListener('click', guard, { once: true });
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    return notPrevented;
  });
  expect(ctrlNotPrevented).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('dialog#detail')).toBeHidden();

  await page.locator('nav.stats a[data-group="3"]').click();
  await expect(page.locator('dialog#detail')).toBeVisible();
  await expect(page.locator('dialog#detail input[type="search"]')).toBeFocused();
  await expect(page.locator('dialog#detail .component')).toHaveCount(90);
  await page.keyboard.press('Escape');

  await page.goto('/pl/', { waitUntil: 'load' });
  const plCompTile = page.locator('nav.stats a[data-group="3"]');
  await expect(plCompTile.locator(':scope > .lang-tag')).toHaveCount(0);
  await expect(plCompTile.locator(':scope > span > .lang-tag')).toHaveText('EN');

  await page.locator('nav.stats a[data-group="2"]').click();
  const detail = page.locator('dialog#detail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('.component')).toHaveCount(6);
  await expect(detail.locator('.component a[href="/pl/projects/linux/"] .lang-tag')).toHaveCount(0);
  await expect(detail.locator('.component a[href="/projects/freebsd-lab/"] .lang-tag')).toHaveText('EN');
});

test('Reference Platform cards support selection-safe click navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  const firstCard = page.locator('#identity-showcase-host .sc-show-card').first();
  await expect(firstCard.locator('.diagram svg')).toBeVisible();
  const copy = firstCard.locator('p');
  const box = await copy.boundingBox();
  expect(box).not.toBeNull();

  await page.mouse.move(box!.x + 10, box!.y + 10);
  await page.mouse.down();
  await page.mouse.move(box!.x + 140, box!.y + 10, { steps: 6 });
  await page.mouse.up();

  const selected = await page.evaluate(() => window.getSelection()?.toString() || '');
  expect(selected.length).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/$/);

  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  const expectedHref = await firstCard.locator('a.sc-show-card-link').getAttribute('href');
  expect(expectedHref).toBeTruthy();
  await copy.click({ position: { x: 10, y: 10 } });
  await expect(page).toHaveURL(new RegExp(expectedHref!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
});

test('section.gallery#library opens component browser, filters, resets, and copies HTML snippets', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load' });

  const gallery = page.locator('section.gallery#library');
  await expect(gallery.locator('h2')).toContainText('Web Awesome');
  await expect(gallery.locator('h2 small')).toHaveText('3.16.0');
  await expect(gallery.locator('.catalog-all')).toContainText('All 90 components →');
  const catButtons = gallery.locator('.categories button[data-cat]');
  await expect(catButtons).toHaveCount(4);
  const pillButtons = gallery.locator('.gallery-pills button.gallery-pill[data-cat]');
  await expect(pillButtons).toHaveCount(4);

  const cardRows = await catButtons.evaluateAll(els =>
    new Set(els.map(el => Math.round(el.getBoundingClientRect().top / 4))).size
  );
  expect(cardRows).toBe(1);

  const miniatureSizes = await catButtons.locator('.miniature').evaluateAll(els =>
    els.map(el => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    })
  );
  for (const s of miniatureSizes) {
    expect(s.w).toBeGreaterThan(40);
    expect(s.h).toBeGreaterThan(40);
  }

  await gallery.locator('.categories button[data-cat="actions"]').click();
  const detail = page.locator('dialog#detail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('.component')).toHaveCount(5);

  const filterInput = detail.locator('input[type="search"]');
  await filterInput.fill('button');
  await expect(detail.locator('.component')).toHaveCount(3);
  await expect(detail.locator('.component a').first()).toContainText('wa-button');

  await filterInput.fill('no_matching_component_xyz');
  await expect(detail.locator('.component')).toHaveCount(0);
  await expect(detail.locator('#detailBody p')).toContainText('No matching components');
  const resetBtn = detail.locator('#detailBody button.copy-html');
  await expect(resetBtn).toHaveText('Reset');
  await resetBtn.click();
  await expect(detail.locator('.component')).toHaveCount(5);
  await expect(filterInput).toBeFocused();

  const buttonRow = detail.locator('.component', { hasText: 'wa-button' }).first();
  const detailsEl = buttonRow.locator('details');
  await detailsEl.locator('summary').click();
  await expect(detailsEl).toHaveAttribute('open', '');
  await expect(detailsEl.locator('pre code')).toContainText('<wa-button');

  const copyBtn = detailsEl.locator('button.copy-html');
  await copyBtn.click();
  await expect(copyBtn).toHaveText(/Copied/);

  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await gallery.locator('.gallery-pills button.gallery-pill[data-cat="feedback"]').click();
  await expect(detail).toBeVisible();
  await expect(detail.locator('.component').first()).toBeVisible();
  await page.keyboard.press('Escape');

  const sourceLink = page.locator('footer.overview-meta a.source-link');
  await expect(sourceLink).toHaveAttribute('href', 'https://github.com/soft-cloud-dev/soft-cloud-dev');
});

test.describe('320px toolbar fit with mounted FreeIPA account menu', () => {
  let mockUrl = '';
  let mockProc: ReturnType<typeof spawn> | null = null;

  test.beforeAll(async () => {
    const port = await new Promise<number>((resolvePort, rejectPort) => {
      const srv = net.createServer();
      srv.unref();
      srv.on('error', rejectPort);
      srv.listen(0, '127.0.0.1', () => {
        const addr = srv.address();
        const p = typeof addr === 'object' && addr ? addr.port : 0;
        srv.close((err) => (err ? rejectPort(err) : resolvePort(p)));
      });
    });
    mockUrl = `http://127.0.0.1:${port}`;
    mockProc = spawn(process.execPath, ['scripts/mock-account-server.mjs'], {
      env: {
        ...process.env,
        PORT: String(port),
        ALLOWED_ORIGIN: 'http://127.0.0.1:4174',
      },
      stdio: 'ignore',
    });
    const start = Date.now();
    while (Date.now() - start < 20_000) {
      try {
        const res = await fetch(`${mockUrl}/v1/auth/session`);
        if (res.ok) break;
      } catch {
        // retry
      }
      await new Promise(r => setTimeout(r, 100));
    }
  });

  test.afterAll(() => {
    mockProc?.kill();
    mockProc = null;
  });

  test.beforeEach(async ({ page }) => {
    await fetch(`${mockUrl}/__test__/reset`, { method: 'POST' });
    await page.addInitScript((apiBaseUrl) => {
      (window as unknown as Record<string, unknown>).__SC_ACCOUNT_CONFIG__ = {
        apiBaseUrl,
        realm: 'softcloud.dev',
        authMode: 'bff-credentials',
        freeipaPortalUrl: 'https://ipa.softcloud.dev/ipa/ui',
        syncIntervalMs: 60000,
      };
    }, mockUrl);
  });

  async function assertToolbar320Fits(page: Page, contextLabel: string) {
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const report = await page.evaluate(() => {
      const toolbar = document.querySelector('header.toolbar')!;
      const controls = ['#openNav', '.mobile-logo', '#openSearch', '#langButton', '#theme', '#sc-account-trigger']
        .map(sel => {
          const el = toolbar.querySelector<HTMLElement>(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null && x.width > 0 && x.height > 0)
        .sort((a, b) => a.left - b.left);
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        toolbarRect: toolbar.getBoundingClientRect().toJSON(),
        controls,
      };
    });
    expect(report.scrollWidth, `${contextLabel} overflow`).toBeLessThanOrEqual(report.innerWidth + 2);
    expect(report.controls.length, `${contextLabel} visible controls`).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < report.controls.length; i++) {
      const cur = report.controls[i];
      expect(cur.left, `${contextLabel} ${cur.sel} left`).toBeGreaterThanOrEqual(-1);
      expect(cur.right, `${contextLabel} ${cur.sel} right`).toBeLessThanOrEqual(321);
      if (i > 0) {
        const prev = report.controls[i - 1];
        expect(prev.right, `${contextLabel} ${prev.sel} overlaps ${cur.sel}`).toBeLessThanOrEqual(cur.left + 1);
      }
    }
  }

  test('header.toolbar fits cleanly at 320px across all locales when signed out and signed in', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });

    for (const locale of locales) {
      await page.goto(locale.prefix + '/', { waitUntil: 'load' });
      await expect(page.locator('#sc-account-trigger')).toBeVisible({ timeout: 10000 });
      await assertToolbar320Fits(page, `signed-out ${locale.code}`);
    }

    await page.goto('/', { waitUntil: 'load' });
    await page.locator('#sc-account-trigger').click();
    await page.locator('#sc-auth-username').fill('alice');
    await page.locator('#sc-auth-password').fill('softcloud-dev-pass');
    await page.locator('.sc-auth-submit').click();
    await expect(page.locator('#sc-account-trigger')).toContainText('alice');

    for (const locale of locales) {
      await page.goto(locale.prefix + '/', { waitUntil: 'load' });
      await expect(page.locator('#sc-account-trigger')).toContainText('alice', { timeout: 10000 });
      await assertToolbar320Fits(page, `signed-in ${locale.code}`);
    }
  });
});

test('unified subpage shell, canonical sidebar, >= 32px gutter, 320px fit, and zero React #418 errors', async ({ page, context }) => {
  await stubOfflineAccountApi(context);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  let activeRoute = '';
  page.on('pageerror', err => pageErrors.push(`${activeRoute}: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(`${activeRoute}: ${msg.text()}`);
  });

  for (const route of ['/guides/', '/experiment/', '/architecture/', '/projects/linux/', '/projects/freeipa/', '/linux/', '/freeipa/']) {
    activeRoute = route;
    await page.setViewportSize({ width: 1280, height: 800 });
    const res = await page.goto(route, { waitUntil: 'networkidle' });
    expect(res?.ok(), `HTTP 200 on ${route}`).toBeTruthy();

    const sidebar = page.locator('#sc-canonical-sidebar');
    await expect(sidebar).toBeVisible();
    await expect(sidebar.locator('h2')).toHaveText(['Handbook', 'Projects', 'Design']);
    for (const slug of ['linux', 'freebsd-lab', 'registries', 'tokendb', 'browser-gateway', 'freeipa']) {
      await expect(sidebar.locator(`a[href="/projects/${slug}/"]`)).toBeAttached();
    }

    const metrics = await page.evaluate(() => {
      const oldNavVisible = Array.from(document.querySelectorAll('.myst-top-nav-item'))
        .filter(el => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }).length;
      const railRight = document.querySelector('#myst-primary-sidebar .myst-primary-sidebar-pointer')!.getBoundingClientRect().right;
      const h1Left = document.querySelector('main h1')!.getBoundingClientRect().left;
      return {
        oldNavVisible,
        gutter: h1Left - railRight,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(metrics.oldNavVisible, `${route} must hide old top nav links`).toBe(0);
    expect(metrics.gutter, `${route} desktop left gutter >= 32px`).toBeGreaterThanOrEqual(32);
    expect(metrics.overflow, `${route} desktop overflow`).toBeLessThanOrEqual(1);
    if (route === '/architecture/' || route === '/guides/') {
      await expect(page.locator('nav.myst-outline')).toBeVisible();
    }
  }

  for (const route of ['/experiment/', '/guides/', '/projects/', '/architecture/']) {
    activeRoute = `${route}@320`;
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(route, { waitUntil: 'networkidle' });
    await expect(page.locator('nav.myst-top-nav-bar .myst-search-bar')).toBeVisible();
    await expect(page.locator('nav.myst-top-nav-bar #softcloud-lang-switcher-root')).toBeVisible();
    await expect(page.locator('nav.myst-top-nav-bar .myst-theme-button')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      `${route} 320px zero horizontal overflow`
    ).toBe(true);
  }

  expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
  expect(consoleErrors, 'Zero React #418 or console errors').toEqual([]);
});

test('theme icon parity (Sun in dark, Moon in light) persists across homepage, subpages, and Back navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/', { waitUntil: 'load' });

  // Light mode on /: Moon visible, Sun hidden
  await expect(page.locator('#theme .icon.moon')).toBeVisible();
  await expect(page.locator('#theme .icon.sun')).toBeHidden();

  // Switch to dark mode on /: Sun visible, Moon hidden
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#theme .icon.sun')).toBeVisible();
  await expect(page.locator('#theme .icon.moon')).toBeHidden();

  // Navigate to /guides/: dark mode persists, Sun visible, Moon hidden
  await page.locator('nav.quick a').first().click();
  await expect(page).toHaveURL(/\/guides\/#publish-your-first-page$/);
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('.myst-theme-button .myst-theme-sun-icon')).toBeVisible();
  await expect(page.locator('.myst-theme-button .myst-theme-moon-icon')).toBeHidden();

  // Switch to light mode on /guides/: Moon visible, Sun hidden
  await page.locator('.myst-theme-button').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.myst-theme-button .myst-theme-moon-icon')).toBeVisible();
  await expect(page.locator('.myst-theme-button .myst-theme-sun-icon')).toBeHidden();

  // Browser Back to /: light mode & Moon icon persist
  await page.goBack({ waitUntil: 'load' });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#theme .icon.moon')).toBeVisible();
  await expect(page.locator('#theme .icon.sun')).toBeHidden();
});

test('shared #finder returns identical grouped results for "python" and "ui" across /, /guides/, and /architecture/', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });

  for (const [term, expectedGroups, expectedFirstHref] of [
    ['python', ['Notebooks', 'Sections'], '/experiment/'],
    ['ui', ['Pages', 'Sections', 'Notebooks', 'Components'], null],
  ] as const) {
    const snapshots: Array<{ route: string; groups: string[]; hrefs: string[] }> = [];
    for (const [route, triggerSel] of [
      ['/', '#openSearch'],
      ['/guides/', 'button.myst-search-bar'],
      ['/architecture/', 'button.myst-search-bar'],
    ] as const) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.locator(triggerSel).click();
      const finder = page.locator('#finder');
      await expect(finder).toBeVisible();
      await page.locator('#query').fill(term);
      if (expectedFirstHref) {
        await expect(page.locator('#results a').first()).toHaveAttribute('href', expectedFirstHref);
      } else {
        await expect(page.locator('#results a').first()).toBeVisible();
      }
      const groups = await page.locator('#results .finder-group').allTextContents();
      const hrefs = await page.locator('#results a').evaluateAll(els =>
        els.map(el => el.getAttribute('href') || '')
      );
      expect(groups).toEqual(expect.arrayContaining([...expectedGroups]));
      snapshots.push({ route, groups, hrefs });
      await page.keyboard.press('Escape');
      await expect(finder).toBeHidden();
    }

    expect(snapshots[1].groups).toEqual(snapshots[0].groups);
    expect(snapshots[2].groups).toEqual(snapshots[0].groups);
    expect(snapshots[1].hrefs).toEqual(snapshots[0].hrefs);
    expect(snapshots[2].hrefs).toEqual(snapshots[0].hrefs);
  }
});

test('homepage 1280x800 fold shows Reference Platform heading and card tops above y=800', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/', { waitUntil: 'load' });
  const heading = page.locator('#sc-show-platform-heading');
  await expect(heading).toHaveText('Reference Platform');
  const grid = page.locator('#identity-showcase-host .sc-show-grid');
  await expect(grid).toBeVisible();
  const headingBox = await heading.boundingBox();
  const gridBox = await grid.boundingBox();
  expect(headingBox).not.toBeNull();
  expect(gridBox).not.toBeNull();
  expect(headingBox!.y + headingBox!.height).toBeLessThan(800);
  expect(gridBox!.y).toBeLessThan(800);
});

test('/experiment/ notebook utility bar, inline Compare version, #reproduce-locally, and SPA lifecycle', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/notebooks/', { waitUntil: 'networkidle' });
  await expect(page.locator('.sc-nb-actions')).toHaveCount(0);

  // SPA transition from /notebooks/ -> /experiment/
  await page.locator('#sc-canonical-sidebar a[href="/experiment/"]').click();
  await expect(page).toHaveURL(/\/experiment\/?$/);

  const downloadBtn = page.locator('a.sc-nb-download');
  await expect(downloadBtn).toBeVisible();
  await expect(downloadBtn).toContainText('Download notebook');
  await expect(downloadBtn).toHaveAttribute('href', /\/static\/overview\/notebooks\/experiment-en\.ipynb$/);
  const dlBox = await downloadBtn.boundingBox();
  expect(dlBox).not.toBeNull();
  expect(dlBox!.width).toBeGreaterThanOrEqual(44);
  expect(dlBox!.height).toBeGreaterThanOrEqual(44);

  const meta = page.locator('.sc-nb-meta');
  await expect(meta).toContainText('3.12.14');
  await expect(meta).toContainText('jb2-python');
  await expect(page.locator('#reproduce-locally')).toBeVisible();
  await expect(page.locator('main article a[href*="identity-geometry"]')).toBeVisible();

  // Inline Compare version button beside 3.12.14
  const compareBtn = page.locator('[data-name="outputs-container"] button.sc-nb-compare');
  await expect(compareBtn).toBeVisible();
  await compareBtn.click();

  const detail = page.locator('dialog#detail');
  await expect(detail).toBeVisible();
  await detail.locator('input[type="search"]').fill('3.12.13');
  await expect(detail.locator('.sc-compare-status.is-mismatch')).toHaveText('Python version mismatch');
  await expect(detail.locator('.sc-compare-detail')).toHaveText('Your version is 3.12.13. This notebook requires 3.12.14.');
  const setupLink = detail.locator('a.compare-setup-link');
  await expect(setupLink).toHaveText('View environment setup →');
  await setupLink.click();
  await expect(detail).toBeHidden();
  await expect(page).toHaveURL(/\/experiment\/#reproduce-locally$/);

  // Leaving /experiment/ cleans up notebook action bar and inline compare button
  const guidesGroup = page.locator('#sc-canonical-sidebar details[data-group-id="guides"]');
  if (!(await guidesGroup.evaluate(el => (el as HTMLDetailsElement).open))) {
    await guidesGroup.locator('summary').click();
  }
  await page.locator('#sc-canonical-sidebar a[href="/guides/"]').click();
  await expect(page).toHaveURL(/\/guides\/?$/);
  await expect(page.locator('.sc-nb-actions')).toHaveCount(0);
  await expect(page.locator('.sc-nb-compare')).toHaveCount(0);
});

test('mobile ergonomics: 13-14px code on /, >= 44x44px targets on /experiment/, collapsed Contents on /guides/', async ({ page }) => {
  for (const width of [320, 391]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/', { waitUntil: 'load' });
    const fontSize = await page.locator('.notebook pre').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize, `.notebook pre font-size at ${width}px`).toBeGreaterThanOrEqual(13);
    expect(fontSize, `.notebook pre font-size at ${width}px`).toBeLessThanOrEqual(14.5);
  }

  await page.setViewportSize({ width: 391, height: 844 });
  await page.goto('/experiment/', { waitUntil: 'networkidle' });
  for (const sel of ['a.sc-nb-download', '.myst-fm-downloads-button', '.myst-code-copy-icon']) {
    const box = await page.locator(sel).first().boundingBox();
    expect(box, `${sel} bounding box`).not.toBeNull();
    expect(box!.width, `${sel} width >= 44px`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${sel} height >= 44px`).toBeGreaterThanOrEqual(44);
  }

  await page.goto('/guides/', { waitUntil: 'networkidle' });
  const outlineSection = page.locator('.myst-outline-section').first();
  await expect(outlineSection).toHaveAttribute('data-state', 'closed');
  await expect(outlineSection.locator('.myst-outline-collapsible')).toHaveAttribute('aria-expanded', 'false');
  const firstHeadingTop = await page.locator('#publish-your-first-page').evaluate(
    el => el.getBoundingClientRect().top
  );
  expect(firstHeadingTop, '## Publish your first page within first screen at 391x844').toBeLessThan(700);
});

test('Design System keeps the active third-level link visible in the rail and drawer', async ({ page }) => {
  await stubOfflineAccountApi(page);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const selected = page.locator('#sc-canonical-sidebar a[aria-current="page"]');
  const menu = page.locator('.myst-top-nav-menu-button');
  const group = page.locator('#sc-canonical-sidebar details[data-group-id="design-system"]');
  const crumbs = page.locator('.sc-breadcrumbs');
  for (const width of [1440, 1280, 1279, 1024, 1011, 390]) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/design-system/components/');
    await expect(crumbs.locator('a[href="/design-system"]')).toHaveText('Design System');
    if (width < 1011) {
      await menu.click();
      await expect(page.locator('.myst-drawer-close-button')).toBeFocused();
    } else {
      await expect(menu).toBeHidden();
      const title = await page.locator('main h1').boundingBox();
      const rail = await page.locator('.myst-primary-sidebar-pointer').boundingBox();
      expect(title!.x).toBeGreaterThanOrEqual(rail!.x + rail!.width + 24);
    }
    if (width >= 1024 && width < 1280) {
      await expect(page.locator('.myst-outline-collapsible')).toHaveAttribute('aria-expanded', 'false');
      const outline = await page.locator('nav.myst-outline').boundingBox();
      const firstBlock = await page.locator('#component-tiers').boundingBox();
      expect(outline!.y + outline!.height).toBeLessThan(firstBlock!.y);
    }
    await expect(selected).toHaveText('Components');
    await expect(selected).toBeInViewport({ ratio: 0.99 });
    await expect(group.locator('summary .down')).toBeVisible();
    expect(await group.locator('summary').evaluate(el => getComputedStyle(el, '::after').content)).toBe('none');
    await expect(group).toHaveCSS('padding-left', '0px');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width < 1011) {
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
});
