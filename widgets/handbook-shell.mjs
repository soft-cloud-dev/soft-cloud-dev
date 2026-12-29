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

import {
  initSearchModal,
  openFinder,
  openCompareModal,
  getModalCoordinator,
  sanitizeSafeHref,
  resolveMystSpaNavigationTarget,
  performMystSpaNavigate,
} from './search-modal.mjs';

const SIDEBAR_EXPANDED_KEY = 'sc-sidebar-expanded-v1';
const SIDEBAR_SCROLL_KEY = 'sc-sidebar-scroll-v1';

let inMemoryExpandedMap = null;
let inMemoryScrollTop = null;

function readSessionJson(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return fallback;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeSessionJson(key, value) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore SecurityError / QuotaExceededError
  }
}

function getExpandedStateMap() {
  const stored = readSessionJson(SIDEBAR_EXPANDED_KEY, null);
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    inMemoryExpandedMap = { ...stored };
    return { ...stored };
  }
  return inMemoryExpandedMap ? { ...inMemoryExpandedMap } : {};
}

function saveExpandedStateMap(map) {
  inMemoryExpandedMap = { ...map };
  writeSessionJson(SIDEBAR_EXPANDED_KEY, inMemoryExpandedMap);
}

function getSavedSidebarScrollTop() {
  const stored = readSessionJson(SIDEBAR_SCROLL_KEY, null);
  if (stored && typeof stored.top === 'number' && Number.isFinite(stored.top) && stored.top >= 0) {
    inMemoryScrollTop = stored.top;
    return stored.top;
  }
  return typeof inMemoryScrollTop === 'number' && inMemoryScrollTop >= 0 ? inMemoryScrollTop : null;
}

function saveSidebarScrollTop(top) {
  const cleanTop = Math.max(0, Math.round(Number(top) || 0));
  inMemoryScrollTop = cleanTop;
  writeSessionJson(SIDEBAR_SCROLL_KEY, { top: cleanTop });
}

function getSidebarScrollContainer(sidebar) {
  if (!sidebar) return null;
  const nav = sidebar.closest?.('.myst-primary-sidebar-nav');
  if (nav) return nav;
  if (
    sidebar.parentElement &&
    sidebar.parentElement.scrollHeight > sidebar.parentElement.clientHeight
  ) {
    return sidebar.parentElement;
  }
  return sidebar;
}

function setDetailsOpenProgrammatic(details, nextOpen) {
  if (!details) return;
  const target = Boolean(nextOpen);
  if (details.open === target) return;
  details.__scIgnoreToggleState = target;
  details.__scIgnoreToggleUntil = Date.now() + 250;
  details.open = target;
}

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

function buildSidebarChildLink(doc, child, strings, locale) {
  const a = doc.createElement('a');
  a.href = sanitizeSafeHref(child.href || '/');
  a.textContent = child.title || '';
  if (Array.isArray(child.aliases) && child.aliases.length > 0) {
    a.dataset.scAliases = child.aliases.join(',');
  }
  if (child.enOnly && locale !== 'en') {
    appendEnBadge(doc, a, strings);
  }
  return a;
}

function setSubgroupExpanded(subEl, nextExpanded) {
  if (!subEl) return;
  const expanded = Boolean(nextExpanded);
  const toggle =
    subEl.querySelector(':scope > .sc-nav-sub-toggle') || subEl.querySelector('.sc-nav-sub-toggle');
  const childrenBox =
    subEl.querySelector(':scope > .sc-nav-sub-children') ||
    subEl.querySelector(':scope > .children') ||
    subEl.querySelector('.sc-nav-sub-children');
  if (toggle) {
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }
  if (childrenBox) {
    childrenBox.hidden = !expanded;
  }
}

function wireSubgroupAriaControls(subEl) {
  if (!subEl) return;
  const subgroupId = subEl.dataset.subgroupId || '';
  const toggle =
    subEl.querySelector(':scope > .sc-nav-sub-toggle') || subEl.querySelector('.sc-nav-sub-toggle');
  const childrenBox =
    subEl.querySelector(':scope > .sc-nav-sub-children') ||
    subEl.querySelector(':scope > .children') ||
    subEl.querySelector('.sc-nav-sub-children');
  if (subgroupId && toggle && childrenBox) {
    if (!childrenBox.id) {
      childrenBox.id = `sc-nav-sub-children-${subgroupId}`;
    }
    toggle.setAttribute('aria-controls', childrenBox.id);
  }
}

function buildSidebarSubgroup(doc, item, strings, locale) {
  const sub = doc.createElement('div');
  sub.className = 'sc-nav-sub';
  if (item.id) {
    sub.dataset.subgroupId = String(item.id);
  }
  if (item.category) {
    sub.dataset.category = String(item.category);
  }

  const toggle = doc.createElement('button');
  toggle.type = 'button';
  toggle.className = 'entry sc-nav-sub-entry sc-nav-sub-toggle';
  toggle.setAttribute('aria-expanded', 'false');

  if (item.icon) {
    const icon = doc.createElement('i');
    icon.className = `icon ${item.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    toggle.appendChild(icon);
  }
  if (item.enOnly && locale !== 'en') {
    const span = doc.createElement('span');
    span.className = 'entry-text';
    span.textContent = item.title || '';
    toggle.appendChild(span);
    appendEnBadge(doc, toggle, strings, 'entry-text');
  } else {
    toggle.appendChild(doc.createTextNode(item.title || ''));
  }
  const downIcon = doc.createElement('i');
  downIcon.className = 'icon down';
  downIcon.setAttribute('aria-hidden', 'true');
  toggle.appendChild(downIcon);

  const childrenBox = doc.createElement('div');
  childrenBox.className = 'children sc-nav-sub-children';
  childrenBox.hidden = true;

  const children = Array.isArray(item.children) ? item.children : [];
  for (const child of children) {
    if (!child || typeof child !== 'object') continue;
    if (child.type === 'group' || Array.isArray(child.children)) {
      childrenBox.appendChild(buildSidebarSubgroup(doc, child, strings, locale));
    } else {
      childrenBox.appendChild(buildSidebarChildLink(doc, child, strings, locale));
    }
  }

  sub.append(toggle, childrenBox);
  wireSubgroupAriaControls(sub);
  return sub;
}

function buildSidebarGroup(doc, item, strings, locale, isNested = false) {
  if (isNested) {
    return buildSidebarSubgroup(doc, item, strings, locale);
  }

  const details = doc.createElement('details');
  if (item.id) {
    details.dataset.groupId = String(item.id);
  }
  if (item.category) {
    details.dataset.category = String(item.category);
  }

  const summary = doc.createElement('summary');
  summary.className = 'entry';
  if (item.icon) {
    const icon = doc.createElement('i');
    icon.className = `icon ${item.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    summary.appendChild(icon);
  }
  if (item.enOnly && locale !== 'en') {
    const span = doc.createElement('span');
    span.className = 'entry-text';
    span.textContent = item.title || '';
    summary.appendChild(span);
    appendEnBadge(doc, summary, strings, 'entry-text');
  } else {
    summary.appendChild(doc.createTextNode(item.title || ''));
  }
  const downIcon = doc.createElement('i');
  downIcon.className = 'icon down';
  downIcon.setAttribute('aria-hidden', 'true');
  summary.appendChild(downIcon);

  const childrenBox = doc.createElement('div');
  childrenBox.className = 'children';
  const children = Array.isArray(item.children) ? item.children : [];
  for (const child of children) {
    if (!child || typeof child !== 'object') continue;
    if (child.type === 'group' || Array.isArray(child.children)) {
      childrenBox.appendChild(buildSidebarSubgroup(doc, child, strings, locale));
    } else {
      childrenBox.appendChild(buildSidebarChildLink(doc, child, strings, locale));
    }
  }

  details.append(summary, childrenBox);
  return details;
}

function populateCanonicalSidebar(doc, aside, shellData, locale, strings) {
  const sections = Array.isArray(shellData.sidebar) ? shellData.sidebar : [];
  if (sections.length === 0) return false;

  aside.setAttribute('aria-label', strings.navLabel || 'Handbook navigation');
  const frag = doc.createDocumentFragment();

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
      if (item.type === 'group' || Array.isArray(item.children)) {
        nav.appendChild(buildSidebarGroup(doc, item, strings, locale, false));
      } else {
        nav.appendChild(buildSidebarLink(doc, item, strings, locale));
      }
    }

    frag.appendChild(nav);
  }

  aside.replaceChildren(frag);
  return true;
}

function buildCanonicalSidebar(doc, shellData, locale, strings) {
  const aside = doc.createElement('aside');
  aside.id = 'sc-canonical-sidebar';
  aside.className = 'sc-canonical-sidebar';
  if (!populateCanonicalSidebar(doc, aside, shellData, locale, strings)) {
    return null;
  }
  return aside;
}

function collectShellGroupDefinitions(items, out = []) {
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'group' || Array.isArray(item.children)) {
      out.push(item);
      collectShellGroupDefinitions(item.children, out);
    }
  }
  return out;
}

function normalizeAdoptedSidebarSubgroups(doc, sidebar) {
  if (!sidebar) return;

  // Convert any SSR-rendered nested <details class="sc-nav-sub"> inside parent <details>
  // into <div class="sc-nav-sub"><button class="entry sc-nav-sub-entry sc-nav-sub-toggle">...</button><div class="children sc-nav-sub-children">...</div></div>
  // so parent <details> never contains multiple <summary> elements.
  const nestedDetailsList = Array.from(sidebar.querySelectorAll('details details')).reverse();
  for (const nestedDetails of nestedDetailsList) {
    const subgroupId = nestedDetails.dataset.subgroupId || nestedDetails.dataset.groupId || '';
    const category = nestedDetails.dataset.category || '';
    const isOpen = nestedDetails.hasAttribute('open') || Boolean(nestedDetails.open);
    const isAncestorActive = nestedDetails.getAttribute('data-sc-ancestor-active') === 'true';

    const sub = doc.createElement('div');
    sub.className = 'sc-nav-sub';
    if (subgroupId) {
      sub.dataset.subgroupId = subgroupId;
    }
    if (category) {
      sub.dataset.category = category;
    }
    if (isAncestorActive) {
      sub.setAttribute('data-sc-ancestor-active', 'true');
    }

    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'entry sc-nav-sub-entry sc-nav-sub-toggle';
    toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

    const oldSummary = nestedDetails.querySelector(':scope > summary');
    if (oldSummary) {
      while (oldSummary.firstChild) {
        toggle.appendChild(oldSummary.firstChild);
      }
    }
    if (!toggle.querySelector('.icon.down')) {
      const downIcon = doc.createElement('i');
      downIcon.className = 'icon down';
      downIcon.setAttribute('aria-hidden', 'true');
      toggle.appendChild(downIcon);
    }

    let childrenBox = nestedDetails.querySelector(':scope > .children');
    if (!childrenBox) {
      childrenBox = doc.createElement('div');
    }
    childrenBox.classList.add('children', 'sc-nav-sub-children');
    childrenBox.hidden = !isOpen;

    sub.append(toggle, childrenBox);
    wireSubgroupAriaControls(sub);
    nestedDetails.replaceWith(sub);
  }

  for (const sub of sidebar.querySelectorAll('.sc-nav-sub')) {
    if (!sub.dataset.subgroupId && sub.dataset.groupId) {
      sub.dataset.subgroupId = sub.dataset.groupId;
    }
    const toggle =
      sub.querySelector(':scope > .sc-nav-sub-toggle') || sub.querySelector('.sc-nav-sub-entry');
    if (toggle) {
      if (toggle.tagName === 'BUTTON' && !toggle.getAttribute('type')) {
        toggle.type = 'button';
      }
      toggle.classList.add('entry', 'sc-nav-sub-entry', 'sc-nav-sub-toggle');
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    const childrenBox =
      sub.querySelector(':scope > .sc-nav-sub-children') ||
      sub.querySelector(':scope > .children') ||
      sub.querySelector('.sc-nav-sub-children');
    if (childrenBox) {
      childrenBox.classList.add('children', 'sc-nav-sub-children');
      const expanded = toggle ? toggle.getAttribute('aria-expanded') === 'true' : !childrenBox.hidden;
      childrenBox.hidden = !expanded;
    }
    wireSubgroupAriaControls(sub);
  }
}

function ensureGroupIdsOnAdoptedSidebar(sidebar, shellData, doc = sidebar?.ownerDocument || document) {
  if (!sidebar) return;
  normalizeAdoptedSidebarSubgroups(doc, sidebar);

  const topGroupDefs = [];
  for (const section of Array.isArray(shellData?.sidebar) ? shellData.sidebar : []) {
    for (const item of Array.isArray(section?.items) ? section.items : []) {
      if (item && typeof item === 'object' && (item.type === 'group' || Array.isArray(item.children))) {
        topGroupDefs.push(item);
      }
    }
  }

  const detailsEls = Array.from(sidebar.querySelectorAll('nav > details'));
  const targetDetails = detailsEls.length > 0 ? detailsEls : Array.from(sidebar.querySelectorAll('details'));
  for (let i = 0; i < targetDetails.length; i++) {
    const details = targetDetails[i];
    const def = topGroupDefs[i];
    if (!details.dataset.groupId && def?.id) {
      details.dataset.groupId = String(def.id);
    }
    if (!details.dataset.category && def?.category) {
      details.dataset.category = String(def.category);
    }
    if (def && Array.isArray(def.children)) {
      const subDefs = collectShellGroupDefinitions(def.children, []);
      const subEls = Array.from(details.querySelectorAll('.sc-nav-sub'));
      for (let j = 0; j < subEls.length; j++) {
        const sub = subEls[j];
        const subDef = subDefs[j];
        if (!sub.dataset.subgroupId && subDef?.id) {
          sub.dataset.subgroupId = String(subDef.id);
        }
        if (!sub.dataset.category && subDef?.category) {
          sub.dataset.category = String(subDef.category);
        }
        wireSubgroupAriaControls(sub);
      }
    }
  }
}

function bindCanonicalSidebar(doc, sidebar) {
  if (!sidebar) return;

  for (const details of sidebar.querySelectorAll('details[data-group-id]')) {
    if (details.__scToggleBound) continue;
    details.__scToggleBound = true;
    details.addEventListener('toggle', () => {
      if (
        details.__scIgnoreToggleState === details.open &&
        typeof details.__scIgnoreToggleUntil === 'number' &&
        Date.now() <= details.__scIgnoreToggleUntil
      ) {
        delete details.__scIgnoreToggleState;
        delete details.__scIgnoreToggleUntil;
        return;
      }
      delete details.__scIgnoreToggleState;
      delete details.__scIgnoreToggleUntil;
      const groupId = details.dataset.groupId;
      if (!groupId) return;
      const map = getExpandedStateMap();
      map[groupId] = Boolean(details.open);
      saveExpandedStateMap(map);
    });
  }

  if (!sidebar.__scSidebarClickBound) {
    sidebar.__scSidebarClickBound = true;
    sidebar.addEventListener('click', (event) => {
      const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
      const toggleBtn = targetEl?.closest?.('button.sc-nav-sub-toggle');
      if (toggleBtn && sidebar.contains(toggleBtn)) {
        event.preventDefault();
        const subEl = toggleBtn.closest('.sc-nav-sub');
        if (subEl) {
          const curExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
          const nextExpanded = !curExpanded;
          setSubgroupExpanded(subEl, nextExpanded);
          const subgroupId = subEl.dataset.subgroupId || subEl.dataset.groupId || '';
          if (subgroupId) {
            const map = getExpandedStateMap();
            map[`sub:${subgroupId}`] = nextExpanded;
            saveExpandedStateMap(map);
          }
        }
        return;
      }
      if (targetEl?.closest?.('a[href]')) {
        const scroller = getSidebarScrollContainer(sidebar);
        if (scroller) {
          saveSidebarScrollTop(scroller.scrollTop);
        }
        if (typeof window !== 'undefined' && typeof window.__scNavDrawerDismiss === 'function') {
          window.__scNavDrawerDismiss('navigation');
        }
      }
    });
  }

  const scroller = getSidebarScrollContainer(sidebar);
  if (scroller && !scroller.__scScrollBound) {
    scroller.__scScrollBound = true;
    let scrollRaf = 0;
    scroller.addEventListener(
      'scroll',
      () => {
        if (scroller.__scRestoringScroll) return;
        if (scrollRaf) return;
        const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
        scrollRaf = schedule(() => {
          scrollRaf = 0;
          if (!scroller.__scRestoringScroll) {
            saveSidebarScrollTop(scroller.scrollTop);
          }
        });
      },
      { passive: true }
    );
  }
}

function updateSidebarState(
  doc,
  shellData,
  searchData,
  baseUrl,
  locale,
  strings,
  routeChanged,
  forceReconcile = false
) {
  const sidebar = doc.getElementById('sc-canonical-sidebar');
  if (!sidebar) return;

  const isFirstMount = !sidebar.__scStateInitialized;
  sidebar.__scStateInitialized = true;
  const shouldSyncExpansion = isFirstMount || routeChanged || forceReconcile;

  const prevSelectedEl = sidebar.querySelector('a.selected[aria-current="page"]');
  const prevSelectedHref = prevSelectedEl?.getAttribute('href') || '';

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

  const groupPrefixMap = new Map();
  const groupDefs = [];
  for (const section of Array.isArray(shellData.sidebar) ? shellData.sidebar : []) {
    collectShellGroupDefinitions(section?.items, groupDefs);
  }
  for (const g of groupDefs) {
    if (g.id) {
      groupPrefixMap.set(String(g.id), Array.isArray(g.matchPrefixes) ? g.matchPrefixes : []);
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

  const matchesAnyPrefix = (prefixes) =>
    prefixes.some((p) => {
      const cleanP = normalizeRoutePath(p, '');
      if (cleanP === '/') return false;
      return (
        noLocalePath === cleanP ||
        noLocalePath.startsWith(`${cleanP}/`) ||
        canonicalNoLocale === cleanP ||
        canonicalNoLocale.startsWith(`${cleanP}/`)
      );
    });

  // Insert dynamic /components/* leaf into its proper 3rd-level subgroup when applicable,
  // falling back to ui-library when no category subgroup exists.
  if (isComponentLeaf && !matchedLink) {
    const uiLibraryGroup = sidebar.querySelector('details[data-group-id="ui-library"]');
    if (uiLibraryGroup) {
      const compCategory = String(matchedComponent?.category || '').trim().toLowerCase();
      let targetGroup = uiLibraryGroup;
      if (compCategory) {
        for (const sub of uiLibraryGroup.querySelectorAll('.sc-nav-sub[data-subgroup-id], details[data-group-id]')) {
          const rawSubId = sub.dataset.subgroupId || sub.dataset.groupId || '';
          const subId = rawSubId.toLowerCase();
          const subCat = String(sub.dataset.category || '').toLowerCase();
          const subPrefixes = groupPrefixMap.get(rawSubId) || [];
          if (
            subCat === compCategory ||
            subId === compCategory ||
            subId === `wa-${compCategory}` ||
            subId === `ui-library-${compCategory}` ||
            subId === `components-${compCategory}` ||
            matchesAnyPrefix(subPrefixes)
          ) {
            targetGroup = sub;
            break;
          }
        }
      }
      const childrenBox =
        targetGroup.querySelector(':scope > .sc-nav-sub-children') ||
        targetGroup.querySelector(':scope > .children') ||
        targetGroup.querySelector('.children');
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

  const nextSelectedHref = matchedLink?.getAttribute('href') || '';
  const selectionChanged = Boolean(nextSelectedHref && nextSelectedHref !== prevSelectedHref);
  const expandedMap = shouldSyncExpansion ? getExpandedStateMap() : null;

  for (const sub of sidebar.querySelectorAll('.sc-nav-sub')) {
    const subgroupId = sub.dataset.subgroupId || sub.dataset.groupId || '';
    const prefixes = subgroupId ? groupPrefixMap.get(subgroupId) || [] : [];
    const containsSelected = Boolean(matchedLink && sub.contains(matchedLink));
    const matchesPrefix = matchesAnyPrefix(prefixes);
    const isAncestorActive = containsSelected || matchesPrefix;

    if (isAncestorActive) {
      sub.setAttribute('data-sc-ancestor-active', 'true');
    } else {
      sub.removeAttribute('data-sc-ancestor-active');
    }

    if (shouldSyncExpansion) {
      const storageKey = subgroupId ? `sub:${subgroupId}` : '';
      if (isAncestorActive) {
        setSubgroupExpanded(sub, true);
      } else if (
        storageKey &&
        expandedMap &&
        Object.prototype.hasOwnProperty.call(expandedMap, storageKey)
      ) {
        setSubgroupExpanded(sub, Boolean(expandedMap[storageKey]));
      } else if (subgroupId) {
        setSubgroupExpanded(sub, false);
      }
    } else if (selectionChanged && isAncestorActive) {
      setSubgroupExpanded(sub, true);
    }
  }

  for (const details of sidebar.querySelectorAll('details')) {
    const groupId = details.dataset.groupId || '';
    const prefixes = groupId ? groupPrefixMap.get(groupId) || [] : [];
    const containsSelected = Boolean(matchedLink && details.contains(matchedLink));
    const containsActiveSubgroup = Boolean(
      details.querySelector('.sc-nav-sub[data-sc-ancestor-active="true"]')
    );
    const matchesPrefix = matchesAnyPrefix(prefixes);
    const isUiLeaf = groupId === 'ui-library' && isComponentLeaf;
    const isAncestorActive =
      containsSelected || containsActiveSubgroup || matchesPrefix || isUiLeaf;

    if (isAncestorActive) {
      details.setAttribute('data-sc-ancestor-active', 'true');
    } else {
      details.removeAttribute('data-sc-ancestor-active');
    }

    if (shouldSyncExpansion) {
      if (isAncestorActive) {
        setDetailsOpenProgrammatic(details, true);
      } else if (groupId && expandedMap && Object.prototype.hasOwnProperty.call(expandedMap, groupId)) {
        setDetailsOpenProgrammatic(details, Boolean(expandedMap[groupId]));
      } else if (groupId) {
        setDetailsOpenProgrammatic(details, false);
      }
    } else if (selectionChanged && isAncestorActive) {
      setDetailsOpenProgrammatic(details, true);
    }
  }

  const scroller = getSidebarScrollContainer(sidebar);
  if (scroller) {
    const savedTop = getSavedSidebarScrollTop();
    if (
      typeof savedTop === 'number' &&
      savedTop > 0 &&
      (isFirstMount || (routeChanged && scroller.scrollTop === 0))
    ) {
      scroller.__scRestoringScroll = true;
      scroller.scrollTop = savedTop;
      const clearFlag = () => {
        scroller.__scRestoringScroll = false;
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(clearFlag);
      } else {
        setTimeout(clearFlag, 0);
      }
    }

    if (
      shouldSyncExpansion &&
      matchedLink &&
      scroller.clientHeight > 0 &&
      scroller.scrollHeight > scroller.clientHeight
    ) {
      const bounds = scroller.getBoundingClientRect();
      const itemRect = matchedLink.getBoundingClientRect();
      if (bounds.height > 0 && itemRect.height > 0) {
        const isOutside = itemRect.top < bounds.top || itemRect.bottom > bounds.bottom;
        if (isOutside) {
          matchedLink.scrollIntoView({ block: 'nearest' });
          saveSidebarScrollTop(scroller.scrollTop);
        }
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
  const hasRequirementsBlock = Boolean(article && article.querySelector('.sc-nb-requirements'));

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

    bar.append(dl);

    // UX-23 / UX-28: avoid duplicating runtime/revision when .sc-nb-requirements already shows them.
    if (hasRequirementsBlock) {
      const reproLink = doc.createElement('a');
      reproLink.className = 'sc-nb-reproduce-link';
      reproLink.href = '#reproduce-locally';
      reproLink.textContent = strings.notebookReproduceCta || strings.notebookReproduceHeading || 'Reproduce locally';
      bar.append(reproLink);
    } else {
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

      bar.append(metaList);
    }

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
        opener: compareBtn,
      });
    });
    outputs.appendChild(compareBtn);
  }

  // UX-17: display short 7-char revision SHA with accessible "Copy full revision" control
  for (const codeEl of doc.querySelectorAll('.sc-nb-requirements dd code, .sc-nb-meta code')) {
    if (codeEl.dataset.scRevEnhanced === '1') continue;
    const fullRev = (codeEl.textContent || '').trim();
    if (!/^[0-9a-f]{40}$/i.test(fullRev)) continue;
    codeEl.dataset.scRevEnhanced = '1';
    const shortRev = fullRev.slice(0, 7);
    codeEl.textContent = shortRev;
    codeEl.setAttribute('title', fullRev);
    codeEl.setAttribute('data-sc-full-rev', fullRev);

    const wrap = doc.createElement('span');
    wrap.className = 'sc-rev-wrap';
    codeEl.replaceWith(wrap);
    wrap.appendChild(codeEl);

    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'sc-rev-copy-btn';
    const defaultLabel = strings.copyFullRevision || 'Copy full SHA';
    btn.textContent = defaultLabel;
    btn.setAttribute('aria-label', `${defaultLabel}: ${fullRev}`);
    const status = doc.createElement('span');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    btn.addEventListener('click', async () => {
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(fullRev);
          ok = true;
        }
      } catch {
        ok = false;
      }
      const message = ok ? strings.copied || 'Copied' : strings.copyFallback || 'Copy failed';
      btn.textContent = message;
      status.textContent = message;
      setTimeout(() => {
        btn.textContent = defaultLabel;
        status.textContent = '';
      }, 2000);
    });
    wrap.appendChild(btn);
    wrap.appendChild(status);
  }
}

let lastCodeCopyMessage = '';
const codeCopyTimers = new WeakMap();

function extractExactCodeString(preEl) {
  if (!preEl) return '';
  if (preEl.hasAttribute('data-sc-raw-code')) {
    return preEl.getAttribute('data-sc-raw-code') || '';
  }
  const codeEl = preEl.querySelector('code') || preEl;
  const clone = codeEl.cloneNode(true);
  for (const strip of clone.querySelectorAll('.linenos, .linenodiv, .prompt, .gp, .go')) {
    strip.remove();
  }
  const raw = clone.textContent || '';
  return raw && !raw.endsWith('\n') ? `${raw}\n` : raw;
}

function splitCodeElementLinesForWrap(codeEl) {
  if (!codeEl || codeEl.dataset.scLinesWrapped === '1') return;
  const walkerHtml = codeEl.childNodes;
  if (!walkerHtml || walkerHtml.length === 0) return;
  const originalNodes = Array.from(walkerHtml);
  const doc = codeEl.ownerDocument;
  const lines = [[]];

  function appendPiece(node) {
    if (node.nodeType === 3) {
      const parts = String(node.nodeValue || '').split('\n');
      for (let i = 0; i < parts.length; i++) {
        if (parts[i]) {
          lines[lines.length - 1].push(doc.createTextNode(parts[i]));
        }
        if (i < parts.length - 1) {
          lines.push([]);
        }
      }
    } else if (node.nodeType === 1) {
      const text = node.textContent || '';
      if (!text.includes('\n')) {
        lines[lines.length - 1].push(node.cloneNode(true));
      } else {
        const parts = text.split('\n');
        for (let i = 0; i < parts.length; i++) {
          if (parts[i]) {
            const clone = node.cloneNode(false);
            clone.textContent = parts[i];
            lines[lines.length - 1].push(clone);
          }
          if (i < parts.length - 1) {
            lines.push([]);
          }
        }
      }
    }
  }

  for (const child of originalNodes) {
    appendPiece(child);
  }
  while (lines.length > 1 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }
  const frag = doc.createDocumentFragment();
  lines.forEach((lineNodes, idx) => {
    const span = doc.createElement('span');
    span.className = 'sc-code-line';
    for (const n of lineNodes) span.appendChild(n);
    frag.appendChild(span);
    if (idx < lines.length - 1) {
      frag.appendChild(doc.createTextNode('\n'));
    }
  });
  codeEl.__scOriginalNodes = originalNodes;
  codeEl.replaceChildren(frag);
  codeEl.dataset.scLinesWrapped = '1';
}

function restoreCodeElementLines(codeEl) {
  if (!codeEl || codeEl.dataset.scLinesWrapped !== '1') return;
  if (Array.isArray(codeEl.__scOriginalNodes)) {
    codeEl.replaceChildren(...codeEl.__scOriginalNodes);
    delete codeEl.__scOriginalNodes;
  }
  delete codeEl.dataset.scLinesWrapped;
}

function syncCodeBlocks(doc, strings) {
  const cards = doc.querySelectorAll('main article .myst-code');
  for (const card of cards) {
    if (card.dataset.scCodeEnhanced === '1') continue;
    const pre = card.querySelector('pre.myst-code-body') || card.querySelector('pre');
    if (!pre) continue;
    const codeEl = pre.querySelector('code') || pre;
    const rawCode = extractExactCodeString(pre);
    if (!pre.hasAttribute('data-sc-raw-code') && rawCode) {
      pre.setAttribute('data-sc-raw-code', rawCode);
    }

    const toolbar = doc.createElement('div');
    toolbar.className = 'sc-code-toolbar myst-code-toolbar not-prose';
    toolbar.setAttribute('data-sc-code-toolbar', '1');

    const wrapBtn = doc.createElement('button');
    wrapBtn.type = 'button';
    wrapBtn.className = 'sc-code-wrap-toggle sc-code-wrap-btn';
    wrapBtn.setAttribute('aria-pressed', 'false');
    wrapBtn.hidden = false;
    const wrapIcon = doc.createElement('i');
    wrapIcon.className = 'icon wrap';
    wrapIcon.setAttribute('aria-hidden', 'true');
    const wrapText = doc.createElement('span');
    wrapText.textContent = strings.codeWrap || 'Wrap lines';
    wrapBtn.append(wrapIcon, wrapText);

    const copyWrap = doc.createElement('span');
    copyWrap.className = 'sc-code-copy-wrap';

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sc-code-copy-btn myst-code-copy-icon';
    const copyLabelText = strings.codeCopy || 'Copy';
    copyBtn.setAttribute('aria-label', copyLabelText);
    copyBtn.setAttribute('title', copyLabelText);
    const copyIcon = doc.createElement('i');
    copyIcon.className = 'icon copy';
    copyIcon.setAttribute('aria-hidden', 'true');
    const copyText = doc.createElement('span');
    copyText.textContent = copyLabelText;
    copyBtn.append(copyIcon, copyText);

    const feedback = doc.createElement('span');
    feedback.className = 'sc-code-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');

    copyWrap.append(copyBtn, feedback);
    toolbar.append(wrapBtn, copyWrap);

    const fallbackWrap = doc.createElement('div');
    fallbackWrap.className = 'sc-code-copy-fallback-wrap not-prose';
    fallbackWrap.hidden = true;

    const fbHead = doc.createElement('div');
    fbHead.className = 'sc-code-copy-fallback-head';
    const fbLabel = doc.createElement('span');
    const fbLabelId = `sc-copy-fb-${Math.random().toString(36).slice(2, 9)}`;
    fbLabel.id = fbLabelId;
    fbLabel.textContent =
      strings.copyFallbackLabel || 'Copy failed — press Ctrl+C or Cmd+C to copy selected code';
    const fbClose = doc.createElement('button');
    fbClose.type = 'button';
    fbClose.className = 'sc-code-copy-fallback-close';
    fbClose.textContent = strings.copyFallbackClose || 'Dismiss';
    fbHead.append(fbLabel, fbClose);

    const fbArea = doc.createElement('textarea');
    fbArea.readOnly = true;
    fbArea.className = 'sc-code-copy-fallback';
    fbArea.setAttribute('aria-labelledby', fbLabelId);
    fallbackWrap.append(fbHead, fbArea);

    const hideFallback = () => {
      fallbackWrap.hidden = true;
      copyBtn.focus({ preventScroll: true });
    };
    fbClose.addEventListener('click', hideFallback);
    fbArea.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        hideFallback();
      }
    });

    // UX-26: wrap pre in scroll container for trailing overflow cue & keyboard scrollability
    const scrollWrap = doc.createElement('div');
    scrollWrap.className = 'sc-code-scroll-wrap';
    scrollWrap.setAttribute('data-sc-code-viewport', '1');
    pre.replaceWith(scrollWrap);
    scrollWrap.appendChild(pre);

    const syncOverflowState = () => {
      const wrapped = card.getAttribute('data-sc-code-wrap') === 'true';
      const overflows = !wrapped && pre.scrollWidth > pre.clientWidth + 1;
      scrollWrap.setAttribute('data-sc-overflow', overflows ? '1' : '0');
      const atEnd = !overflows || pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2;
      scrollWrap.setAttribute('data-sc-scrolled-end', atEnd ? '1' : '0');
      if (overflows) {
        if (!pre.hasAttribute('tabindex')) pre.setAttribute('tabindex', '0');
      } else if (pre.getAttribute('tabindex') === '0') {
        pre.removeAttribute('tabindex');
      }
    };

    const syncWrapVisibility = () => {
      wrapBtn.hidden = false;
      syncOverflowState();
    };

    const applyWrapState = (nextWrapped, persist = false) => {
      card.setAttribute('data-sc-code-wrap', String(nextWrapped));
      wrapBtn.setAttribute('aria-pressed', String(nextWrapped));
      if (nextWrapped) {
        splitCodeElementLinesForWrap(codeEl);
      } else {
        restoreCodeElementLines(codeEl);
      }
      if (persist) {
        try {
          window.localStorage.setItem('softcloud-code-wrap', String(nextWrapped));
        } catch {
          // Ignore storage errors
        }
      }
      syncWrapVisibility();
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('sc:code-wrap-change', { detail: { card, wrapped: nextWrapped } }));
      }
    };

    wrapBtn.addEventListener('click', () => {
      const nextWrapped = card.getAttribute('data-sc-code-wrap') !== 'true';
      applyWrapState(nextWrapped, true);
    });
    pre.addEventListener('scroll', syncOverflowState, { passive: true });

    copyBtn.addEventListener('click', async () => {
      const exactText = pre.hasAttribute('data-sc-raw-code')
        ? pre.getAttribute('data-sc-raw-code') || ''
        : extractExactCodeString(pre);
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(exactText);
          ok = true;
        }
      } catch {
        ok = false;
      }
      let msg = ok ? strings.copied || 'Copied' : strings.copyFallback || 'Copy failed';
      if (msg === lastCodeCopyMessage) msg += '\u00A0';
      lastCodeCopyMessage = msg;

      clearTimeout(codeCopyTimers.get(copyBtn));
      copyBtn.toggleAttribute('data-copied', ok);
      copyBtn.toggleAttribute('data-failed', !ok);
      copyIcon.className = ok ? 'icon check' : 'icon copy';
      feedback.textContent = '';
      if (ok) {
        fallbackWrap.hidden = true;
      } else {
        fbArea.value = exactText;
        fallbackWrap.hidden = false;
        fbArea.focus({ preventScroll: true });
        fbArea.select();
      }
      requestAnimationFrame(() => {
        feedback.textContent = msg;
      });
      codeCopyTimers.set(
        copyBtn,
        setTimeout(() => {
          feedback.textContent = '';
          copyBtn.removeAttribute('data-copied');
          if (ok) copyBtn.removeAttribute('data-failed');
          copyIcon.className = 'icon copy';
        }, 2400)
      );
    });

    let anchorChild = scrollWrap;
    while (anchorChild && anchorChild.parentElement && anchorChild.parentElement !== card) {
      anchorChild = anchorChild.parentElement;
    }
    if (anchorChild && anchorChild.parentElement === card) {
      card.insertBefore(toolbar, anchorChild);
      card.insertBefore(fallbackWrap, anchorChild);
    } else {
      card.prepend(toolbar, fallbackWrap);
    }
    card.dataset.scCodeEnhanced = '1';

    let savedWrap = false;
    try {
      savedWrap = window.localStorage.getItem('softcloud-code-wrap') === 'true';
    } catch {
      savedWrap = false;
    }
    if (savedWrap && pre.scrollWidth > pre.clientWidth + 1) {
      applyWrapState(true, false);
    }

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(syncWrapVisibility);
      ro.observe(card);
      ro.observe(pre);
    }
    syncWrapVisibility();
  }
}

function syncResponsiveTables(doc) {
  for (const table of doc.querySelectorAll('main article table')) {
    let headerThs = Array.from(table.querySelectorAll('thead th'));
    if (headerThs.length === 0) {
      const firstBodyRow = table.querySelector('tbody > tr');
      if (firstBodyRow) {
        const rowCells = Array.from(firstBodyRow.children);
        if (rowCells.length > 0 && rowCells.every((c) => c.tagName === 'TH')) {
          headerThs = rowCells;
          firstBodyRow.setAttribute('data-sc-header-row', '1');
        }
      }
    }
    const labels = headerThs.map((th) => {
      if (!th.getAttribute('scope')) th.setAttribute('scope', 'col');
      return (th.textContent || '').replace(/\s+/g, ' ').trim();
    });
    if (table.closest('.sc-registry-comparison') && labels.length > 0) {
      for (const tr of table.querySelectorAll('tbody tr:not([data-sc-header-row="1"])')) {
        const tds = Array.from(tr.children).filter((n) => n.tagName === 'TD');
        tds.forEach((td, idx) => {
          if (labels[idx] && td.getAttribute('data-sc-col-label') !== labels[idx]) {
            td.setAttribute('data-sc-col-label', labels[idx]);
          }
        });
      }
    }
  }

  for (const region of doc.querySelectorAll('.sc-dense-table-region, .sc-comparison-region')) {
    if (!region.hasAttribute('role')) region.setAttribute('role', 'region');
    if (!region.hasAttribute('tabindex')) region.setAttribute('tabindex', '0');
    if (region.dataset.scOverflowBound === '1') continue;
    region.dataset.scOverflowBound = '1';
    const updateCue = () => {
      const maxScroll = Math.max(0, region.scrollWidth - region.clientWidth);
      region.setAttribute('data-sc-overflow-left', String(region.scrollLeft > 1));
      region.setAttribute('data-sc-overflow-right', String(maxScroll > 1 && region.scrollLeft < maxScroll - 1));
    };
    region.addEventListener('scroll', updateCue, { passive: true });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateCue);
      ro.observe(region);
      const tbl = region.querySelector('table');
      if (tbl) ro.observe(tbl);
    }
    updateCue();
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
          opener: searchBtn,
        });
      },
      true
    );
  }

  if (!window.__SC_SPA_NAV_DELEGATE_BOUND__) {
    window.__SC_SPA_NAV_DELEGATE_BOUND__ = true;
    doc.addEventListener('click', (event) => {
      const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
      const link = targetEl?.closest?.('#sc-canonical-sidebar a[href], #softcloud-breadcrumbs-root a[href]');
      if (!link) return;
      const latest = getShellContext(doc);
      const spaTarget = resolveMystSpaNavigationTarget(link, event, {
        document: doc,
        window,
        baseUrl: latest.baseUrl,
        locale: latest.locale,
      });
      if (!spaTarget) return;
      const sidebar = doc.getElementById('sc-canonical-sidebar');
      if (sidebar && sidebar.contains(link)) {
        const scroller = getSidebarScrollContainer(sidebar);
        if (scroller) saveSidebarScrollTop(scroller.scrollTop);
        if (typeof window.__scNavDrawerDismiss === 'function') {
          window.__scNavDrawerDismiss('navigation');
        }
      }
      event.preventDefault();
      performMystSpaNavigate(spaTarget, { document: doc, window });
    });
  }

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

  let isSyncing = false;
  let pendingResync = false;
  let pendingRouteReconcile = false;
  let lastPath = '';
  let scheduled = false;

  const scheduleSync = (fromRouteCommit = false) => {
    if (fromRouteCommit) {
      pendingRouteReconcile = true;
    }
    if (isSyncing) {
      pendingResync = true;
      return;
    }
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

  function syncShell(forceRouteReconcile = false) {
    if (!isHydrationReady(doc)) return;
    if (isSyncing) {
      pendingResync = true;
      if (forceRouteReconcile) pendingRouteReconcile = true;
      return;
    }
    isSyncing = true;
    const reconcile = Boolean(forceRouteReconcile || pendingRouteReconcile);
    pendingRouteReconcile = false;
    try {
      const { shellData, searchData, baseUrl, locale, strings } = getShellContext(doc);
      const curPath = normalizeRoutePath(window.location?.pathname, baseUrl);
      const routeChanged = curPath !== lastPath;
      lastPath = curPath;
      if (routeChanged) {
        getModalCoordinator(doc)?.closeAllOnRouteChange();
      }

      const sidebarNav = doc.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav');
      let sidebar = sidebarNav?.querySelector('#sc-canonical-sidebar') || null;
      if (sidebarNav) {
        if (!sidebar) {
          sidebar = buildCanonicalSidebar(doc, shellData, locale, strings);
          if (sidebar) {
            sidebarNav.appendChild(sidebar);
          }
        } else if (!sidebar.querySelector('nav')) {
          populateCanonicalSidebar(doc, sidebar, shellData, locale, strings);
        }
      }
      if (sidebar) {
        ensureGroupIdsOnAdoptedSidebar(sidebar, shellData, doc);
        bindCanonicalSidebar(doc, sidebar);
      }

      updateSidebarState(doc, shellData, searchData, baseUrl, locale, strings, routeChanged, reconcile);
      if (sidebarNav !== observedNav) {
        railResize?.disconnect();
        observedNav = sidebarNav;
        if (sidebarNav) railResize?.observe(sidebarNav);
      }
      if (routeChanged) {
        window.requestAnimationFrame?.(revealSelection);
      }

      const search = doc.querySelector('.myst-search-bar');
      if (search && strings.searchLabel) {
        search.setAttribute('aria-label', strings.searchLabel);
        const placeholder = search.querySelector('.myst-search-text-placeholder');
        if (placeholder && !placeholder.querySelector('.sc-search-label-full')) {
          const fullSpan = doc.createElement('span');
          fullSpan.className = 'sc-search-label-full';
          fullSpan.textContent = strings.searchLabel;
          const shortSpan = doc.createElement('span');
          shortSpan.className = 'sc-search-label-short';
          shortSpan.setAttribute('aria-hidden', 'true');
          shortSpan.textContent = strings.searchShortLabel || 'Search';
          placeholder.replaceChildren(fullSpan, shortSpan);
        }
        const ctrlKbd = search.querySelector('.myst-search-shortcut kbd.hide-mac');
        const macKbd = search.querySelector('.myst-search-shortcut kbd.show-mac');
        const kKbd = search.querySelector('.myst-search-shortcut kbd:not(.hide-mac):not(.show-mac)');
        if (ctrlKbd && ctrlKbd.textContent !== 'Ctrl') ctrlKbd.textContent = 'Ctrl';
        if (macKbd && macKbd.textContent !== '⌘') macKbd.textContent = '⌘';
        if (kKbd && kKbd.textContent !== 'K') kKbd.textContent = 'K';
      }
      const themeBtn = doc.querySelector('.myst-theme-button');
      if (themeBtn) {
        const isDark =
          doc.documentElement.classList.contains('dark') ||
          doc.documentElement.classList.contains('wa-dark') ||
          doc.documentElement.getAttribute('data-theme') === 'dark';
        const themeLabel = isDark
          ? strings.themeSwitchLight || 'Switch to light mode'
          : strings.themeSwitchDark || 'Switch to dark mode';
        themeBtn.setAttribute('aria-label', themeLabel);
        themeBtn.setAttribute('title', themeLabel);
      }
      // UX-31: localize MyST-generated shell accessibility labels post-hydration
      const skipWrap = doc.querySelector('.myst-skip-to-article');
      if (skipWrap && strings.skipOptionsLabel) {
        skipWrap.setAttribute('aria-label', strings.skipOptionsLabel);
      }
      const skipFm = doc.querySelector('.myst-skip-to-link[href="#skip-to-frontmatter"]');
      if (skipFm && strings.skipToFrontmatter && skipFm.textContent !== strings.skipToFrontmatter) {
        skipFm.textContent = strings.skipToFrontmatter;
      }
      const skipArticle = doc.querySelector('.myst-skip-to-link[href="#skip-to-article"]');
      if (skipArticle && strings.skipToArticle && skipArticle.textContent !== strings.skipToArticle) {
        skipArticle.textContent = strings.skipToArticle;
      }
      const dlBtn = doc.querySelector('.myst-fm-downloads-button');
      if (dlBtn && strings.downloadsLabel) {
        dlBtn.setAttribute('aria-label', strings.downloadsLabel);
        dlBtn.setAttribute('title', strings.downloadsLabel);
        const dlSr = dlBtn.querySelector('.sr-only');
        if (dlSr && dlSr.textContent !== strings.downloadsLabel) {
          dlSr.textContent = strings.downloadsLabel;
        }
      }
      const outlineNav = doc.querySelector('nav.myst-outline');
      if (outlineNav && strings.outlineHeading) {
        outlineNav.setAttribute('aria-label', strings.outlineHeading);
      }
      const outlineToggle = doc.querySelector('.myst-outline-collapsible');
      if (outlineToggle && strings.outlineOpen) {
        outlineToggle.setAttribute('aria-label', strings.outlineOpen);
      }
      syncExperimentControls(doc, shellData, baseUrl, locale, strings);
      syncResponsiveTables(doc);
      syncCodeBlocks(doc, strings);
    } finally {
      isSyncing = false;
      if (pendingResync) {
        pendingResync = false;
        scheduleSync(false);
      }
    }
  }

  syncShell();

  if (!window.__SC_HANDBOOK_SHELL_HOOKED__) {
    window.__SC_HANDBOOK_SHELL_HOOKED__ = true;
    const scheduleRouteSync = () => scheduleSync(true);

    window.addEventListener('popstate', scheduleRouteSync);
    window.addEventListener('hashchange', () => scheduleSync(false));
    window.addEventListener('pageshow', scheduleRouteSync);
    window.addEventListener('sc:myst-route-rendered', scheduleRouteSync);
    doc.addEventListener('sc:myst-route-rendered', scheduleRouteSync);

    if (window.history) {
      for (const method of ['pushState', 'replaceState']) {
        const orig = window.history[method];
        if (typeof orig === 'function') {
          window.history[method] = function (...args) {
            const res = orig.apply(this, args);
            scheduleSync(true);
            return res;
          };
        }
      }
    }

    if (typeof MutationObserver !== 'undefined' && doc.body) {
      const IGNORED_MUTATION_SELECTOR =
        '#sc-canonical-sidebar, .sc-nb-actions, .sc-nb-compare, .sc-code-toolbar, .sc-code-copy-fallback-wrap, .sc-code-feedback, nav.myst-outline, #softcloud-account-menu-root, #softcloud-lang-switcher-root, dialog, [role="dialog"]';
      const observer = new MutationObserver((records) => {
        if (isSyncing || !isHydrationReady(doc)) return;
        const sidebarNav = doc.querySelector('#myst-primary-sidebar .myst-primary-sidebar-nav');
        const existingSidebar = sidebarNav?.querySelector('#sc-canonical-sidebar');
        const needsSidebar = Boolean(
          sidebarNav &&
            (!existingSidebar || !existingSidebar.isConnected || !existingSidebar.querySelector('nav'))
        );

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

        const articleMutated = records.some((record) => {
          if (record.type !== 'childList') return false;
          const targetEl =
            record.target instanceof Element ? record.target : record.target?.parentElement;
          if (!targetEl || targetEl.closest(IGNORED_MUTATION_SELECTOR)) return false;
          if (!targetEl.matches('main, article, h1') && !targetEl.closest('main, article')) {
            return false;
          }
          const touchesRelevantNode = (nodes) => {
            for (const n of nodes) {
              if (n instanceof Element && !n.matches(IGNORED_MUTATION_SELECTOR) && !n.closest(IGNORED_MUTATION_SELECTOR)) {
                return true;
              }
            }
            return false;
          };
          return touchesRelevantNode(record.addedNodes) || touchesRelevantNode(record.removedNodes);
        });

        if (needsSidebar || needsExp || needsCleanup || relPath !== lastPath || articleMutated) {
          scheduleSync(relPath !== lastPath);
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
