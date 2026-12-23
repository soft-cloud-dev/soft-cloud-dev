/**
 * widgets/handbook-shell.mjs
 * Unified client shell for all MyST book-theme documentation subpages:
 * - Waits for post-commit React hydration (sc:myst-hydrated) before mutating DOM.
 * - Renders #sc-canonical-sidebar inside #myst-primary-sidebar .myst-primary-sidebar-nav
 *   from window.__SC_SHELL_DATA__.sidebar with contextual <details open> and .selected.
 * - Intercepts .myst-search-bar clicks and shortcuts to open shared #finder.
 * - Injects /experiment/ notebook action bar (Download notebook >= 44x44px, runtime,
 *   source revision) and inline Compare version button inside [data-name="outputs-container"].
 * - Synchronizes across Remix SPA transitions (pushState, replaceState, popstate, DOM swaps).
 */

import { initSearchModal, openFinder, openCompareModal, sanitizeSafeHref } from './search-modal.mjs';

function isMystSubpage(doc = document) {
  if (doc?.documentElement?.hasAttribute?.('data-sc-overview-shell')) return false;
  return Boolean(
    (typeof window !== 'undefined' && (window.__remixContext || window.__remixManifest)) ||
      doc?.querySelector?.('.myst-top-nav-bar, #myst-primary-sidebar, script[src*="entry.client"]')
  );
}

function isHydrationReady(doc = document) {
  if (!isMystSubpage(doc)) return true;
  return typeof window !== 'undefined' && window.__SC_MYST_HYDRATED__ === true;
}

function waitForPostHydration(doc = document, timeoutMs = 5000) {
  if (isHydrationReady(doc)) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('sc:myst-hydrated', finish);
      }
      resolve();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('sc:myst-hydrated', finish, { once: true });
    }
    timer = setTimeout(finish, timeoutMs);
  });
}

function normalizeRoutePath(pathname, baseUrl = '') {
  let p = String(pathname || '/').trim();
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  if (cleanBase && (p === cleanBase || p.startsWith(`${cleanBase}/`))) {
    p = p.slice(cleanBase.length) || '/';
  }
  p = p.replace(/\/index\.html$/i, '').replace(/\.html$/i, '').replace(/\/+$/, '');
  return p || '/';
}

function stripLocalePrefix(relPath, locale = 'en') {
  const code = String(locale || 'en').slice(0, 2).toLowerCase();
  if (code !== 'en') {
    if (relPath === `/${code}`) return '/';
    if (relPath.startsWith(`/${code}/`)) return relPath.slice(code.length + 1) || '/';
  }
  return relPath;
}

function resolveCanonicalAlias(noLocalePath) {
  if (noLocalePath === '/linux') return '/projects/linux';
  if (noLocalePath === '/freeipa') return '/projects/freeipa';
  if (noLocalePath === '/notebooks/experiment') return '/experiment';
  if (noLocalePath === '/components/index') return '/components';
  return noLocalePath;
}

function getShellContext(doc = document) {
  const shellData = (typeof window !== 'undefined' && window.__SC_SHELL_DATA__) || {};
  const searchData = (typeof window !== 'undefined' && window.__SC_SEARCH_INDEX__) || {};
  const baseUrl = String(
    shellData.baseUrl ?? searchData.baseUrl ?? (typeof window !== 'undefined' ? window.__SC_ROOT_BASE_URL__ : '') ?? ''
  ).replace(/\/+$/, '');
  const locale = String(
    shellData.locale ?? searchData.locale ?? doc.documentElement?.getAttribute?.('lang') ?? 'en'
  )
    .trim()
    .toLowerCase()
    .slice(0, 2);
  const strings = shellData.strings || {};
  return { shellData, searchData, baseUrl, locale, strings };
}

function appendEnBadge(doc, targetEl, strings, wrapSpanClass = '') {
  targetEl.setAttribute('hreflang', 'en');
  targetEl.setAttribute('data-sc-en-only', '1');
  const badge = doc.createElement('span');
  badge.className = 'lang-tag';
  badge.textContent = 'EN';
  badge.title = strings.englishOnlyDoc || 'English documentation';
  if (wrapSpanClass) {
    const labelSpan = targetEl.querySelector(`.${wrapSpanClass}`);
    if (labelSpan) {
      labelSpan.append(' ', badge);
      return;
    }
  }
  targetEl.append(' ', badge);
}

function buildSidebarLink(doc, item, strings, docLang) {
  const a = doc.createElement('a');
  a.className = 'entry';
  const href = sanitizeSafeHref(item.href || '/');
  a.href = href;
  if (item.external) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  if (Array.isArray(item.aliases) && item.aliases.length > 0) {
    a.dataset.scAliases = item.aliases.join(',');
  }

  if (item.icon) {
    const icon = doc.createElement('i');
    icon.className = `icon ${item.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    a.appendChild(icon);
  }

  const isEnOnly = Boolean(item.enOnly && docLang !== 'en');
  if (isEnOnly) {
    const span = doc.createElement('span');
    span.className = 'entry-text';
    span.textContent = item.title || '';
    a.appendChild(span);
    appendEnBadge(doc, a, strings, 'entry-text');
  } else {
    a.appendChild(doc.createTextNode(item.title || ''));
  }

  if (item.trailingIcon) {
    const trail = doc.createElement('i');
    trail.className = `icon ${item.trailingIcon}`;
    trail.setAttribute('aria-hidden', 'true');
    a.appendChild(trail);
  }

  return a;
}

function buildCanonicalSidebar(doc, shellData, locale, strings) {
  const sections = Array.isArray(shellData.sidebar) ? shellData.sidebar : [];
  if (sections.length === 0) return null;

  const aside = doc.createElement('aside');
  aside.id = 'sc-canonical-sidebar';
  aside.className = 'sc-canonical-sidebar';
  aside.setAttribute('aria-label', strings.navLabel || 'Handbook navigation');
  aside.addEventListener('click', (event) => {
    const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (targetEl?.closest?.('a[href]') && typeof window !== 'undefined' && typeof window.__scNavDrawerDismiss === 'function') {
      window.__scNavDrawerDismiss('navigation');
    }
  });

  for (const section of sections) {
    const nav = doc.createElement('nav');
    if (section.className) {
      nav.className = String(section.className);
    }
    const headingId = `sc-nav-h-${section.id || 'section'}`;
    nav.setAttribute('aria-labelledby', headingId);

    const h2 = doc.createElement('h2');
    h2.id = headingId;
    h2.textContent = section.heading || '';
    nav.appendChild(h2);

    const items = Array.isArray(section.items) ? section.items : [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (item.type === 'group') {
        const details = doc.createElement('details');
        if (item.id) details.dataset.groupId = item.id;

        const summary = doc.createElement('summary');
        summary.className = 'entry';
        if (item.icon) {
          const icon = doc.createElement('i');
          icon.className = `icon ${item.icon}`;
          icon.setAttribute('aria-hidden', 'true');
          summary.appendChild(icon);
        }
        summary.appendChild(doc.createTextNode(item.title || ''));
        const downIcon = doc.createElement('i');
        downIcon.className = 'icon down';
        downIcon.setAttribute('aria-hidden', 'true');
        summary.appendChild(downIcon);

        const childrenBox = doc.createElement('div');
        childrenBox.className = 'children';
        const children = Array.isArray(item.children) ? item.children : [];
        for (const child of children) {
          const a = doc.createElement('a');
          a.href = sanitizeSafeHref(child.href || '/');
          a.textContent = child.title || '';
          if (Array.isArray(child.aliases) && child.aliases.length > 0) {
            a.dataset.scAliases = child.aliases.join(',');
          }
          if (child.enOnly && locale !== 'en') {
            appendEnBadge(doc, a, strings);
          }
          childrenBox.appendChild(a);
        }

        details.append(summary, childrenBox);
        nav.appendChild(details);
      } else {
        nav.appendChild(buildSidebarLink(doc, item, strings, locale));
      }
    }

    aside.appendChild(nav);
  }

  return aside;
}

function updateSidebarState(doc, shellData, searchData, baseUrl, locale, strings, routeChanged) {
  const sidebar = doc.getElementById('sc-canonical-sidebar');
  if (!sidebar) return;

  const relPath = normalizeRoutePath(window.location?.pathname, baseUrl);
  const noLocalePath = stripLocalePrefix(relPath, locale);
  const canonicalNoLocale = resolveCanonicalAlias(noLocalePath);

  for (const dyn of sidebar.querySelectorAll('[data-sc-dynamic-leaf="1"]')) {
    dyn.remove();
  }

  let matchedLink = null;
  for (const a of sidebar.querySelectorAll('a[href]')) {
    a.classList.remove('selected');
    a.removeAttribute('aria-current');

    const rawHref = a.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('http://') || rawHref.startsWith('https://')) continue;

    let linkPath = rawHref;
    try {
      linkPath = new URL(rawHref, window.location.origin).pathname;
    } catch {
      // keep rawHref
    }
    const linkRel = normalizeRoutePath(linkPath, baseUrl);
    const linkNoLocale = stripLocalePrefix(linkRel, locale);
    const aliases = (a.dataset.scAliases || '')
      .split(',')
      .map((s) => normalizeRoutePath(s, ''))
      .filter(Boolean);

    const isMatch =
      linkRel === relPath ||
      linkNoLocale === canonicalNoLocale ||
      aliases.includes(noLocalePath);

    if (isMatch && !matchedLink) {
      matchedLink = a;
      a.classList.add('selected');
      a.setAttribute('aria-current', 'page');
    }
  }

  // Contextual <details open> expansion
  const groupPrefixMap = new Map();
  for (const section of Array.isArray(shellData.sidebar) ? shellData.sidebar : []) {
    for (const item of Array.isArray(section.items) ? section.items : []) {
      if (item?.type === 'group' && item.id) {
        groupPrefixMap.set(item.id, Array.isArray(item.matchPrefixes) ? item.matchPrefixes : []);
      }
    }
  }

  const components = Array.isArray(searchData?.components) ? searchData.components : [];
  const matchedComponent = components.find((comp) => {
    const compRel = normalizeRoutePath(comp.href || '', baseUrl);
    const compNoLocale = stripLocalePrefix(compRel, locale);
    return compRel === relPath || compNoLocale === canonicalNoLocale;
  });

  const isComponentLeaf =
    Boolean(matchedComponent) ||
    noLocalePath.startsWith('/components/');

  for (const details of sidebar.querySelectorAll('details[data-group-id]')) {
    const groupId = details.dataset.groupId || '';
    const prefixes = groupPrefixMap.get(groupId) || [];
    const containsSelected = Boolean(matchedLink && details.contains(matchedLink));
    const matchesPrefix = prefixes.some((p) => {
      const cleanP = normalizeRoutePath(p, '');
      if (cleanP === '/') return false;
      return (
        noLocalePath === cleanP ||
        noLocalePath.startsWith(`${cleanP}/`) ||
        canonicalNoLocale === cleanP ||
        canonicalNoLocale.startsWith(`${cleanP}/`)
      );
    });
    const isUiLeaf = groupId === 'ui-library' && isComponentLeaf;
    const shouldOpen = containsSelected || matchesPrefix || isUiLeaf;

    if (routeChanged || shouldOpen) {
      details.open = shouldOpen;
    }

    if (isUiLeaf && !matchedLink) {
      const childrenBox = details.querySelector('.children');
      if (childrenBox) {
        const leafTitle =
          matchedComponent?.title ||
          doc.querySelector('main article h1')?.textContent?.trim() ||
          noLocalePath.replace(/^\//, '');
        const leaf = doc.createElement('a');
        leaf.href = sanitizeSafeHref(window.location?.pathname || '/');
        leaf.className = 'selected';
        leaf.setAttribute('aria-current', 'page');
        leaf.dataset.scDynamicLeaf = '1';
        leaf.textContent = leafTitle;
        if (locale !== 'en') {
          appendEnBadge(doc, leaf, strings);
        }
        childrenBox.appendChild(leaf);
        matchedLink = leaf;
      }
    }
  }
}

function syncExperimentControls(doc, shellData, baseUrl, locale, strings) {
  const relPath = normalizeRoutePath(window.location?.pathname, baseUrl);
  const noLocalePath = stripLocalePrefix(relPath, locale);
  const isExperiment = noLocalePath === '/experiment' || noLocalePath === '/notebooks/experiment';

  if (!isExperiment) {
    for (const el of doc.querySelectorAll('.sc-nb-actions, .sc-nb-compare')) {
      el.remove();
    }
    return;
  }

  const pinnedPython = String(shellData.pinnedPython || '3.12.14');
  const pinnedKernel = String(shellData.pinnedKernel || 'jb2-python');
  const sourceRevision = String(shellData.sourceRevision || '').trim();
  const notebookHref = sanitizeSafeHref(
    shellData.notebookAssetHref || `${baseUrl}/static/overview/notebooks/experiment-${locale}.ipynb`
  );

  const article = doc.querySelector('main article') || doc.querySelector('main');
  if (article && !article.querySelector('.sc-nb-actions')) {
    const bar = doc.createElement('div');
    bar.className = 'sc-nb-actions not-prose col-body';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', strings.notebookDownload || 'Download notebook');

    const dl = doc.createElement('a');
    dl.className = 'sc-nb-download';
    dl.href = notebookHref;
    dl.setAttribute('download', 'experiment.ipynb');
    const dlIcon = doc.createElement('i');
    dlIcon.className = 'icon doc';
    dlIcon.setAttribute('aria-hidden', 'true');
    const dlLabel = doc.createElement('span');
    dlLabel.textContent = strings.notebookDownload || 'Download notebook';
    dl.append(dlIcon, dlLabel);

    const metaList = doc.createElement('div');
    metaList.className = 'sc-nb-meta';

    const runtimeItem = doc.createElement('span');
    runtimeItem.className = 'sc-nb-meta-item';
    const runtimeLabel = doc.createElement('strong');
    runtimeLabel.textContent = `${strings.notebookRuntimeLabel || 'Pinned runtime'}: `;
    const runtimeVal = doc.createElement('code');
    runtimeVal.textContent = `Python ${pinnedPython} (${pinnedKernel})`;
    runtimeItem.append(runtimeLabel, runtimeVal);
    metaList.appendChild(runtimeItem);

    if (sourceRevision) {
      const revItem = doc.createElement('span');
      revItem.className = 'sc-nb-meta-item';
      const revLabel = doc.createElement('strong');
      revLabel.textContent = `${strings.notebookRevisionLabel || 'Source revision'}: `;
      const revVal = doc.createElement('code');
      revVal.textContent = sourceRevision;
      revItem.append(revLabel, revVal);
      metaList.appendChild(revItem);
    }

    bar.append(dl, metaList);

    const fmBlock = article.querySelector('.myst-fm-block');
    const skipAnchor = article.querySelector('#skip-to-article');
    const firstNbBlock = article.querySelector('.myst-jp-nb-block');
    if (skipAnchor && skipAnchor.parentElement === article) {
      article.insertBefore(bar, skipAnchor.nextSibling);
    } else if (fmBlock && fmBlock.parentElement === article) {
      article.insertBefore(bar, fmBlock.nextSibling);
    } else if (firstNbBlock && firstNbBlock.parentElement === article) {
      article.insertBefore(bar, firstNbBlock);
    } else {
      article.prepend(bar);
    }
  }

  const outputs = doc.querySelector('[data-name="outputs-container"]');
  if (outputs && !outputs.querySelector('.sc-nb-compare')) {
    const compareBtn = doc.createElement('button');
    compareBtn.type = 'button';
    compareBtn.className = 'sc-nb-compare';
    compareBtn.textContent = strings.compareVersion || 'Compare version';
    compareBtn.addEventListener('click', () => {
      openCompareModal({
        pinnedVersion: pinnedPython,
        baseUrl,
        locale,
        strings,
      });
    });
    outputs.appendChild(compareBtn);
  }
}

export async function initHandbookShell(options = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const doc = options.document || document;
  if (doc.documentElement?.hasAttribute?.('data-sc-overview-shell')) {
    return null;
  }
  if (!options.document && window.__SC_HANDBOOK_SHELL_CONTROLLER__) {
    window.__SC_HANDBOOK_SHELL_CONTROLLER__.syncShell();
    return window.__SC_HANDBOOK_SHELL_CONTROLLER__;
  }

  await waitForPostHydration(doc, 5000);

  const ctx = getShellContext(doc);
  initSearchModal({
    baseUrl: ctx.baseUrl,
    locale: ctx.locale,
    strings: ctx.strings,
  });

  if (!window.__SC_SEARCH_INTERCEPT_BOUND__) {
    window.__SC_SEARCH_INTERCEPT_BOUND__ = true;
    doc.addEventListener(
      'click',
      (event) => {
        const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
        const searchBtn = targetEl?.closest?.('.myst-search-bar');
        if (!searchBtn) return;
        event.preventDefault();
        event.stopPropagation();
        const latest = getShellContext(doc);
        openFinder({
          baseUrl: latest.baseUrl,
          locale: latest.locale,
          strings: latest.strings,
        });
      },
      true
    );
  }

  let isSyncing = false;
  let lastPath = '';
  let observedNav;
  // Reveal the active page inside the rail only. scrollIntoView can move the article.
  function revealSelection() {
    const nav = observedNav;
    const link = nav?.querySelector('#sc-canonical-sidebar a[aria-current="page"]');
    if (!link || !nav.clientHeight || !link.getClientRects().length) return;
    const bounds = nav.getBoundingClientRect();
    const row = link.getBoundingClientRect();
    if (row.top < bounds.top || row.bottom > bounds.bottom) {
      nav.scrollTop += row.top - bounds.top - (nav.clientHeight - row.height) / 2;
    }
  }
  // The drawer can be hidden when the route changes. Recheck when it gains height.
  const railResize = typeof ResizeObserver === 'function' ? new ResizeObserver(revealSelection) : null;

  function syncShell() {
    if (isSyncing || !isHydrationReady(doc)) return;
    isSyncing = true;
    try {
      const { shellData, searchData, baseUrl, locale, strings } = getShellContext(doc);
      const curPath = normalizeRoutePath(window.location?.pathname, baseUrl);
      const routeChanged = curPath !== lastPath;
      lastPath = curPath;

      const sidebarNav = doc.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav');
      if (sidebarNav && !sidebarNav.querySelector('#sc-canonical-sidebar')) {
        const canonical = buildCanonicalSidebar(doc, shellData, locale, strings);
        if (canonical) {
          sidebarNav.appendChild(canonical);
        }
      }

      updateSidebarState(doc, shellData, searchData, baseUrl, locale, strings, routeChanged);
      if (sidebarNav !== observedNav) {
        railResize?.disconnect();
        observedNav = sidebarNav;
        if (sidebarNav) railResize?.observe(sidebarNav);
      }
      if (routeChanged) window.requestAnimationFrame(revealSelection);

      const search = doc.querySelector('.myst-search-bar');
      if (search && strings.searchLabel) {
        search.setAttribute('aria-label', strings.searchLabel);
        const placeholder = search.querySelector('.myst-search-text-placeholder');
        if (placeholder) placeholder.textContent = strings.searchLabel;
      }
      syncExperimentControls(doc, shellData, baseUrl, locale, strings);
    } finally {
      isSyncing = false;
    }
  }

  syncShell();

  if (!window.__SC_HANDBOOK_SHELL_HOOKED__) {
    window.__SC_HANDBOOK_SHELL_HOOKED__ = true;
    let scheduled = false;
    const scheduleSync = () => {
      if (scheduled) return;
      scheduled = true;
      const run = () => {
        scheduled = false;
        syncShell();
      };
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(run);
      } else {
        Promise.resolve().then(run);
      }
    };

    window.addEventListener('popstate', scheduleSync);
    window.addEventListener('hashchange', scheduleSync);

    if (window.history) {
      for (const method of ['pushState', 'replaceState']) {
        const orig = window.history[method];
        if (typeof orig === 'function') {
          window.history[method] = function (...args) {
            const res = orig.apply(this, args);
            scheduleSync();
            return res;
          };
        }
      }
    }

    if (typeof MutationObserver !== 'undefined' && doc.body) {
      const observer = new MutationObserver(() => {
        if (isSyncing || !isHydrationReady(doc)) return;
        const sidebarNav = doc.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav');
        const existingSidebar = sidebarNav?.querySelector('#sc-canonical-sidebar');
        const needsSidebar = Boolean(sidebarNav && (!existingSidebar || !existingSidebar.isConnected));

        const { baseUrl, locale } = getShellContext(doc);
        const relPath = normalizeRoutePath(window.location?.pathname, baseUrl);
        const noLocalePath = stripLocalePrefix(relPath, locale);
        const isExperiment = noLocalePath === '/experiment' || noLocalePath === '/notebooks/experiment';
        const article = doc.querySelector('main article') || doc.querySelector('main');
        const outputs = doc.querySelector('[data-name="outputs-container"]');
        const needsExp =
          isExperiment &&
          ((article && !article.querySelector('.sc-nb-actions')) ||
            (outputs && !outputs.querySelector('.sc-nb-compare')));
        const needsCleanup = !isExperiment && Boolean(doc.querySelector('.sc-nb-actions, .sc-nb-compare'));

        if (needsSidebar || needsExp || needsCleanup || relPath !== lastPath) {
          scheduleSync();
        }
      });
      observer.observe(doc.body, { childList: true, subtree: true });
    }
  }

  const controller = { syncShell };
  if (!options.document) {
    window.__SC_HANDBOOK_SHELL_CONTROLLER__ = controller;
  }
  return controller;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        void initHandbookShell();
      },
      { once: true }
    );
  } else {
    void initHandbookShell();
  }
}

export default {
  initHandbookShell,
};
