/**
 * assets/static/overview/overview.mjs
 * Interactive runtime for the SoftCloud Executable Handbook Overview homepage shell.
 * Shares theme persistence with book-theme subpages via softcloud-theme / myst:theme
 * and mounts widgets/identity-showcase.mjs below Quick Links and Projects.
 */

const byId = (id) => document.getElementById(id);
const safeBind = (id, fn) => {
  const el = byId(id);
  if (el) el.addEventListener('click', fn);
  return el;
};

const strings = window.__SC_OVERVIEW_STRINGS__ || {};
const catalog = Array.isArray(window.__SC_OVERVIEW_CATALOG__) ? window.__SC_OVERVIEW_CATALOG__ : [];
const audioMeta = window.__SC_OVERVIEW_AUDIO__ || {};
const baseUrl = (typeof window.__SC_ROOT_BASE_URL__ === 'string' ? window.__SC_ROOT_BASE_URL__ : '').replace(/\/+$/, '');

// ---------------------------------------------------------------------------
// 1. Mobile / Tablet Navigation Drawer (<dialog closedby="any"> + fallback)
// ---------------------------------------------------------------------------
const nav = byId('drawer');
const sidebar = byId('sidebar');
const toggle = byId('openNav');
const closeNav = byId('closeNav');
const mobile = window.matchMedia('(max-width:1010px)');
const logo = document.querySelector('#sidebar .logo');
const mobileLogoSlot = document.querySelector('.mobile-logo');

if (logo && mobileLogoSlot && !mobileLogoSlot.querySelector('.logo')) {
  mobileLogoSlot.append(logo.cloneNode(true));
}

function mountSidebar() {
  if (!nav || !sidebar) return;
  if (nav.open) nav.close();
  const target = mobile.matches ? nav : byId('dock');
  if (target && sidebar.parentElement !== target) {
    target.append(sidebar);
  }
}

mountSidebar();
mobile.addEventListener('change', mountSidebar);

function collapsePopups() {
  const langBtn = byId('langButton');
  const langMenu = byId('languages');
  if (langBtn) langBtn.setAttribute('aria-expanded', 'false');
  if (langMenu) langMenu.hidden = true;
  if (window.SoftCloudAccount && typeof window.SoftCloudAccount.collapseMenu === 'function') {
    window.SoftCloudAccount.collapseMenu();
  }
}

function mobileNav(show) {
  if (!nav || !toggle) return;
  collapsePopups();
  if (show && mobile.matches) {
    if (!nav.open) nav.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    if (closeNav) closeNav.focus();
  } else if (nav.open) {
    nav.close();
  }
}

function installLightDismissFallback(dialogEl) {
  if (!dialogEl || 'closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (event) => {
    const r = dialogEl.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialogEl.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutside(event)) {
      dialogEl.close();
    }
    pressedOutside = false;
  });
}

if (nav) {
  nav.addEventListener('close', () => {
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  });
  nav.addEventListener('click', (event) => {
    if (event.target.closest && event.target.closest('a')) {
      mobileNav(false);
    }
  });
  installLightDismissFallback(nav);
}

safeBind('openNav', () => mobileNav(true));
safeBind('closeNav', () => mobileNav(false));

// ---------------------------------------------------------------------------
// 2. Language Switcher Popup
// ---------------------------------------------------------------------------
const langButton = byId('langButton');
const langMenu = byId('languages');
const popups = langButton ? [langButton] : [];

if (langButton && langMenu) {
  langButton.addEventListener('click', () => {
    const nextOpen = langMenu.hidden;
    langMenu.hidden = !nextOpen;
    langButton.setAttribute('aria-expanded', String(nextOpen));
  });
}

for (const eventName of ['click', 'focusin']) {
  document.addEventListener(eventName, (event) => {
    if (!event.target.closest || !event.target.closest('.popup')) {
      collapsePopups();
    }
  });
}

// ---------------------------------------------------------------------------
// 3. Theme Toggle (synced with book-theme subpages via SoftCloudTheme)
// ---------------------------------------------------------------------------
const themeButton = byId('theme');

function applyThemeLocally(targetTheme) {
  const root = document.documentElement;
  const isDark = targetTheme === 'dark';
  root.dataset.theme = targetTheme;
  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);
  root.classList.toggle('wa-dark', isDark);
  root.classList.toggle('wa-light', !isDark);
  root.style.colorScheme = targetTheme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', targetTheme);
  try {
    window.localStorage.setItem('softcloud-theme', targetTheme);
    window.localStorage.setItem('myst:theme', targetTheme);
  } catch {
    // Non-fatal when browser storage throws SecurityError.
  }
}

function currentIsDark() {
  const root = document.documentElement;
  return root.dataset.theme === 'dark' || root.classList.contains('dark');
}

function syncThemeButtonLabel() {
  if (!themeButton) return;
  const dark = currentIsDark();
  const label = dark
    ? (strings.themeSwitchLight || 'Switch to light mode')
    : (strings.themeSwitchDark || 'Switch to dark mode');
  themeButton.setAttribute('aria-label', label);
}

syncThemeButtonLabel();

if (themeButton) {
  themeButton.addEventListener('click', () => {
    const nextTheme = currentIsDark() ? 'light' : 'dark';
    if (window.SoftCloudTheme && typeof window.SoftCloudTheme.setTheme === 'function') {
      window.SoftCloudTheme.setTheme(nextTheme);
    } else {
      applyThemeLocally(nextTheme);
    }
    // Ensure dataset.theme and classes stay aligned even if SoftCloudTheme uses older logic.
    if (document.documentElement.dataset.theme !== nextTheme) {
      applyThemeLocally(nextTheme);
    }
    syncThemeButtonLabel();
  });
}

function syncThemeFromStorage() {
  try {
    const stored = window.localStorage.getItem('myst:theme') || window.localStorage.getItem('softcloud-theme');
    if (stored === 'dark' || stored === 'light') {
      applyThemeLocally(stored);
    }
  } catch {
    // Non-fatal when browser storage throws SecurityError.
  }
  syncThemeButtonLabel();
}

window.addEventListener('storage', (event) => {
  if (!event.key || event.key === 'softcloud-theme' || event.key === 'myst:theme') {
    if (event.newValue === 'dark' || event.newValue === 'light') {
      applyThemeLocally(event.newValue);
    } else {
      syncThemeFromStorage();
    }
    syncThemeButtonLabel();
  }
});

window.addEventListener('pageshow', () => {
  syncThemeFromStorage();
});

// ---------------------------------------------------------------------------
// 4. Search Dialog (<dialog id="finder" closedby="any">)
// ---------------------------------------------------------------------------
const finder = byId('finder');
const query = byId('query');
const results = byId('results');
const matches = byId('matches');

const normalized = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const SEARCH_ALTERNATIVES = ['Python', 'Linux', 'FreeBSD', 'Guides'];

function formatNoMatchesMessage(rawQuery) {
  const baseMsg = strings.searchNoMatches || 'No matches. Try “Python” or “Linux”.';
  const picks = SEARCH_ALTERNATIVES.filter((term) => {
    const nt = normalized(term);
    return !rawQuery.includes(nt) && !nt.includes(rawQuery);
  });
  const first = picks[0] || 'Linux';
  const second = picks[1] || 'Guides';
  return baseMsg.replace(/Python|Linux/g, term => term === 'Python' ? first : second);
}

function appendResultRow(row) {
  const [pathSlug, name, desc, explicitHref] = row;
  const docLang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  const localePrefix = `${baseUrl}/${docLang}/`;
  const resolvedHref = explicitHref || `${baseUrl}/${pathSlug}/`;
  const link = document.createElement('a');
  const slugEl = document.createElement('small');
  link.href = resolvedHref;
  link.textContent = name;
  if (docLang !== 'en' && !resolvedHref.startsWith(localePrefix) && resolvedHref !== `${baseUrl}/${docLang}`) {
    link.setAttribute('hreflang', 'en');
    link.setAttribute('data-sc-en-only', '1');
    const badge = document.createElement('span');
    badge.className = 'lang-tag';
    badge.textContent = 'EN';
    badge.title = strings.englishOnlyDoc || 'English documentation';
    link.append(' ', badge);
  }
  const routeText = explicitHref ? explicitHref.replace(/\/$/, '') : `/${pathSlug}`;
  const shortDesc = desc ? String(desc).split('—')[0].trim() : '';
  slugEl.textContent = pathSlug === 'experiment' && shortDesc ? `${routeText} · ${shortDesc}` : routeText;
  link.append(slugEl);
  results.append(link);
}

function findPages() {
  if (!query || !results || !matches) return;
  const q0 = normalized(query.value);
  const q = q0 === 'python' || q0 === 'py' ? 'experiment' : q0;
  const terms = q ? q.split(/\s+/) : [];
  const items = q
    ? catalog
        .filter((row) => terms.every((t) => normalized(row.join(' ')).includes(t)))
        .sort((a, b) => {
          const score = (row) =>
            normalized(row[1]).startsWith(q) ? 0 : normalized(`${row[0]} ${row[1]}`).includes(q) ? 1 : 2;
          return score(a) - score(b);
        })
    : catalog.slice(0, 8);

  if (!q) {
    matches.textContent = strings.searchSuggested || 'Suggested pages';
  } else if (items.length === 0) {
    matches.textContent = formatNoMatchesMessage(q0);
  } else if (items.length === 1) {
    matches.textContent = (strings.searchMatchOne || '{count} matching page').replace('{count}', '1');
  } else {
    matches.textContent = (strings.searchMatchMany || '{count} matching pages').replace('{count}', String(items.length));
  }

  results.replaceChildren();
  if (q && items.length === 0) {
    const notebooksRow = catalog.find((r) => r[0] === 'notebooks');
    if (notebooksRow) appendResultRow(notebooksRow);
  } else {
    for (const row of items) {
      appendResultRow(row);
    }
  }
  results.scrollTop = 0;
}

function openFinder() {
  if (!finder || !query) return;
  mobileNav(false);
  if (!finder.open) {
    query.value = '';
    findPages();
    finder.showModal();
  }
  query.focus();
  query.select();
}

const kbdEl = document.querySelector('#openSearch kbd');
if (kbdEl && /Mac|iPhone|iPad/.test(navigator.platform || '')) {
  kbdEl.textContent = '⌘';
}

safeBind('openSearch', openFinder);
safeBind('closeSearch', () => finder && finder.close());
if (finder) {
  installLightDismissFallback(finder);
}
if (query) {
  query.addEventListener('input', findPages);
}
const searchForm = document.querySelector('.searchForm');
if (searchForm && results) {
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    results.firstElementChild?.click();
  });
}

document.addEventListener('keydown', (event) => {
  if (
    ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
    (event.key === '/' &&
      finder &&
      !finder.open &&
      !event.metaKey &&
      !event.ctrlKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || ''))
  ) {
    event.preventDefault();
    openFinder();
    return;
  }
  if (finder && finder.open) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const links = [query, ...results.children].filter(Boolean);
      const i = links.indexOf(document.activeElement);
      const next = links[(i + links.length + (event.key === 'ArrowDown' ? 1 : -1)) % links.length];
      if (next) next.focus();
    }
    return;
  }
  if (event.key === 'Escape') {
    const opener = popups.find((x) => x.getAttribute('aria-expanded') === 'true');
    if (opener) {
      collapsePopups();
      opener.focus();
    }
  }
});

// ---------------------------------------------------------------------------
// 5. Accessible Copy Python Code Button (with VoiceOver repeat dedup)
// ---------------------------------------------------------------------------
const copyButton = byId('copy');
const feedbackEl = byId('feedback');
const snippetEl = byId('snippet');
let clearFeedbackTimer;
let lastCopyMessage = '';

function legacyCopyText(text) {
  const previousFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  const mountTarget = previousFocus?.closest?.('dialog[open]') || document.body;
  mountTarget.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

async function writeClipboardText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return legacyCopyText(text);
  } catch {
    return legacyCopyText(text);
  }
}

function reportCopy(ok) {
  if (!copyButton || !feedbackEl) return;
  const glyph = copyButton.querySelector('i');
  let msg = ok
    ? (strings.copied || 'Copied')
    : (strings.copyFallback || 'Copy failed');
  if (msg === lastCopyMessage) {
    msg += '\u00A0';
  }
  lastCopyMessage = msg;

  feedbackEl.textContent = '';
  clearTimeout(clearFeedbackTimer);
  copyButton.toggleAttribute('data-copied', ok);
  copyButton.toggleAttribute('data-failed', !ok);
  if (glyph) glyph.className = ok ? 'icon check' : 'icon copy';
  requestAnimationFrame(() => {
    feedbackEl.textContent = msg;
  });
  clearFeedbackTimer = setTimeout(() => {
    feedbackEl.textContent = '';
    copyButton.removeAttribute('data-copied');
    copyButton.removeAttribute('data-failed');
    if (glyph) glyph.className = 'icon copy';
  }, 1800);
}

async function performCopy(button, target) {
  if (!button || !target) return;
  const text = (target.innerText || target.textContent || '').replace(/\n{2,}/g, '\n').trim();
  if (!text) return;
  const copied = await writeClipboardText(text);
  reportCopy(copied);
}

if (copyButton && snippetEl) {
  if ('CommandEvent' in window) {
    document.addEventListener(
      'command',
      (event) => {
        if (event.command === '--copy' && event.source === copyButton && event.target) {
          performCopy(event.source, event.target);
        }
      },
      true
    );
  } else {
    copyButton.addEventListener('click', () => {
      performCopy(copyButton, snippetEl);
    });
  }
}

// ---------------------------------------------------------------------------
// 6. Overview Audio Player (single- or multi-chunk manifest playback)
// ---------------------------------------------------------------------------
const audio = byId('audio');
const seek = byId('seek');
const listen = byId('listen');
const audioText = byId('audioText');
const timeEl = byId('time');
const noticeEl = byId('notice');

const formatClock = (value) => {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
};

const totalDuration = Number(audioMeta.durationSeconds || (seek ? seek.max : 0)) || 0;
const formattedTotal = audioMeta.durationLabel || formatClock(totalDuration);

function syncAudio() {
  if (!audio || !listen || !audioText || !timeEl || !seek) return;
  const label = audio.ended
    ? (strings.audioReplay || 'Replay')
    : audio.paused
      ? (audio.currentTime > 0 ? (strings.audioResume || 'Resume') : (strings.audioListen || 'Listen'))
      : (strings.audioPause || 'Pause');
  audioText.textContent = label;
  const ariaLabel = label === (strings.audioListen || 'Listen')
    ? (strings.audioListenAria || 'Listen to overview')
    : (strings.audioStateAria || '{state} overview').replace('{state}', label);
  listen.setAttribute('aria-label', ariaLabel);
  const glyph = listen.querySelector('i');
  if (glyph) glyph.className = audio.paused ? 'icon audio' : 'icon pause';
  seek.hidden = audio.ended || (audio.paused && !audio.currentTime);
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    seek.max = String(audio.duration);
  }
  seek.value = String(audio.currentTime || 0);
  seek.setAttribute('aria-valuetext', formatClock(audio.currentTime));
  timeEl.textContent = seek.hidden ? formattedTotal : formatClock(audio.currentTime);
}

if (audio && listen && seek) {
  listen.addEventListener('click', async () => {
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      if (audioText) audioText.textContent = strings.audioRetry || 'Retry';
      if (noticeEl) noticeEl.textContent = strings.audioError || 'The overview could not play. Try again.';
    }
  });
  seek.addEventListener('input', () => {
    audio.currentTime = Number(seek.value) || 0;
  });
  for (const name of ['playing', 'pause', 'timeupdate', 'ended', 'seeked', 'loadedmetadata']) {
    audio.addEventListener(name, syncAudio);
  }
}

// ---------------------------------------------------------------------------
// 7. Mount Visual Identity rc.4 Platform Showcase below Quick Links & Projects
// ---------------------------------------------------------------------------
const showcaseHost = byId('identity-showcase-host');
if (showcaseHost) {
  const widgetUrl = `${baseUrl}/widgets/identity-showcase.mjs`;
  import(widgetUrl)
    .then((mod) => {
      const widget = mod.default || mod;
      if (widget && typeof widget.render === 'function') {
        widget.render({
          model: { get: (k) => (k === 'mode' ? 'homepage' : undefined) },
          el: showcaseHost,
        });
        // Rewrite root-relative links when hosted under a non-empty BASE_URL.
        if (baseUrl) {
          const rewrite = () => {
            for (const a of showcaseHost.querySelectorAll('a[href^="/"]')) {
              const href = a.getAttribute('href') || '';
              if (!href.startsWith('//') && !href.startsWith(`${baseUrl}/`) && href !== baseUrl) {
                a.setAttribute('href', `${baseUrl}${href}`);
              }
            }
          };
          rewrite();
          const obs = new MutationObserver(rewrite);
          obs.observe(showcaseHost, { childList: true, subtree: true });
        }
      }
    })
    .catch((err) => {
      console.warn('Failed to mount identity-showcase widget:', err);
    });
}

// ---------------------------------------------------------------------------
// 8. Mount FreeIPA Account Menu in Overview Toolbar
// ---------------------------------------------------------------------------
const accountHost = byId('softcloud-account-menu-root');
if (accountHost) {
  const accountWidgetUrl = `${baseUrl}/widgets/account-menu.mjs`;
  import(accountWidgetUrl)
    .then((mod) => {
      if (mod && typeof mod.mountAccountMenu === 'function') {
        mod.mountAccountMenu(accountHost, { baseUrl });
      }
    })
    .catch((err) => {
      console.warn('Failed to mount account-menu widget:', err);
    });
}

// ---------------------------------------------------------------------------
// 9. Detail Modal (<dialog id="detail">): Compare, Group Inspector & Library
// ---------------------------------------------------------------------------
const detailDialog = byId('detail');
const detailTitle = byId('detailTitle');
const detailBody = byId('detailBody');
const libraryData = (window.__SC_OVERVIEW_LIBRARY__ && typeof window.__SC_OVERVIEW_LIBRARY__ === 'object')
  ? window.__SC_OVERVIEW_LIBRARY__
  : {};
const libraryComponents = Array.isArray(libraryData.components) ? libraryData.components : [];
const libraryExamples = (libraryData.examples && typeof libraryData.examples === 'object')
  ? libraryData.examples
  : {};
const libraryGroups = (libraryData.groups && typeof libraryData.groups === 'object')
  ? libraryData.groups
  : {};
const copyHtmlTimers = new WeakMap();

if (detailDialog && detailTitle && detailBody) {
  installLightDismissFallback(detailDialog);
  detailDialog.addEventListener('close', () => {
    detailDialog.returnValue = '';
  });

  function openDetail(title) {
    mobileNav(false);
    collapsePopups();
    detailBody.replaceChildren();
    detailTitle.textContent = title;
    if (!detailDialog.open) {
      detailDialog.showModal();
    }
    detailDialog.scrollTop = 0;
  }

  function appendEnBadge(linkEl) {
    linkEl.setAttribute('hreflang', 'en');
    linkEl.setAttribute('data-sc-en-only', '1');
    const badge = document.createElement('span');
    badge.className = 'lang-tag';
    badge.textContent = 'EN';
    badge.title = strings.englishOnlyDoc || 'English documentation';
    linkEl.append(' ', badge);
  }

  function createSearchInput(label) {
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    input.autocomplete = 'off';
    input.setAttribute('autofocus', '');
    return input;
  }

  function openCompareModal() {
    const pinnedVersion = (document.querySelector('.notebook .result samp')?.textContent || '').trim() || '3.12.14';
    openDetail(strings.compareVersion || 'Compare version');

    const note = document.createElement('p');
    note.textContent = `${strings.compareLocalNote || 'Local comparison only'} \u00b7 Python ${pinnedVersion}`;

    const input = createSearchInput(`Python ${pinnedVersion}`);
    const out = document.createElement('output');

    input.addEventListener('input', () => {
      const value = input.value.trim().replace(/^python\s+/i, '');
      if (!value) {
        out.textContent = '';
      } else if (value === pinnedVersion) {
        out.textContent = `\u2713 ${strings.compareMatch || 'Match'}`;
      } else {
        out.textContent = `${strings.compareMismatch || 'Mismatch'} \u00b7 ${pinnedVersion}`;
      }
    });

    detailBody.append(note, input, out);
    input.focus();
  }

  function openGroupModal(groupKey, title, viewAllHref, viewAllEnOnly) {
    openDetail(title);
    const items = Array.isArray(libraryGroups[groupKey]) ? libraryGroups[groupKey] : [];
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'component';
      const link = document.createElement('a');
      link.href = item.href || '#';
      link.textContent = item.title || '';
      if (item.enOnly) {
        appendEnBadge(link);
      }
      row.append(link);
      detailBody.append(row);
    }
    if (viewAllHref) {
      const visit = document.createElement('a');
      visit.className = 'visit';
      visit.href = viewAllHref;
      visit.textContent = strings.detailViewAll || 'View all';
      if (viewAllEnOnly) {
        appendEnBadge(visit);
      }
      detailBody.append(visit);
    }
  }

  function openLibraryModal(category, title) {
    openDetail(title);
    const filterInput = createSearchInput(strings.detailFilter || 'Filter');
    const list = document.createElement('div');
    detailBody.append(filterInput, list);

    function renderComponents() {
      const q = normalized(filterInput.value);
      const filtered = libraryComponents.filter((comp) => {
        if (category && comp.category !== category) return false;
        if (!q) return true;
        return normalized(comp.tag).includes(q) || normalized(comp.slug).includes(q);
      });

      list.replaceChildren();
      if (filtered.length === 0) {
        const empty = document.createElement('p');
        empty.textContent = `${strings.detailNoMatches || 'No matching components'} `;
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'copy-html';
        resetBtn.textContent = strings.detailReset || 'Reset';
        resetBtn.addEventListener('click', () => {
          filterInput.value = '';
          renderComponents();
          filterInput.focus();
        });
        empty.append(resetBtn);
        list.append(empty);
        return;
      }

      for (const comp of filtered) {
        const row = document.createElement('div');
        row.className = 'component';

        const link = document.createElement('a');
        link.href = comp.href || `${baseUrl}/components/${comp.category}/${comp.slug}/`;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = comp.tag || comp.slug || '';
        if (comp.enOnly) {
          appendEnBadge(link);
        }
        const extIcon = document.createElement('i');
        extIcon.className = 'icon external';
        extIcon.setAttribute('aria-hidden', 'true');
        link.append(extIcon);
        row.append(link);

        const snippet = comp.slug ? libraryExamples[comp.slug] : '';
        if (snippet) {
          const details = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = 'HTML';
          const pre = document.createElement('pre');
          const code = document.createElement('code');
          code.textContent = snippet;
          pre.append(code);

          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'copy-html';
          const defaultCopyLabel = strings.copyHtml || 'Copy HTML';
          copyBtn.textContent = defaultCopyLabel;
          copyBtn.addEventListener('click', async () => {
            const ok = await writeClipboardText(snippet);
            clearTimeout(copyHtmlTimers.get(copyBtn));
            copyBtn.textContent = ok
              ? (strings.copied || 'Copied')
              : (strings.copyFallback || 'Copy failed');
            copyHtmlTimers.set(
              copyBtn,
              setTimeout(() => {
                copyBtn.textContent = defaultCopyLabel;
              }, 1600)
            );
          });

          details.append(summary, pre, copyBtn);
          row.append(details);
        }

        list.append(row);
      }
    }

    filterInput.addEventListener('input', renderComponents);
    renderComponents();
    filterInput.focus();
  }

  safeBind('compare', openCompareModal);

  const GROUP_KEYS = ['guides', 'notebooks', 'projects'];
  const GROUP_FALLBACK_TITLES = [
    strings.statsGuides || 'Guides',
    strings.statsNotebooks || 'Notebooks',
    strings.statsProjects || 'Projects',
  ];

  for (const tile of document.querySelectorAll('.stats a[data-group]')) {
    tile.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      const idx = Number(tile.dataset.group);
      if (idx === 3) {
        openLibraryModal('', strings.galleryHeading || 'Web Awesome');
      } else if (idx >= 0 && idx <= 2) {
        openGroupModal(
          GROUP_KEYS[idx],
          GROUP_FALLBACK_TITLES[idx],
          tile.getAttribute('href'),
          tile.hasAttribute('data-sc-en-only')
        );
      }
    });
  }

  for (const catBtn of document.querySelectorAll('.categories button[data-cat]')) {
    catBtn.addEventListener('click', () => {
      const catId = catBtn.dataset.cat || '';
      const label = catBtn.querySelector(':scope > span')?.textContent?.trim() || catId;
      openLibraryModal(catId, label);
    });
  }

  for (const allBtn of document.querySelectorAll('.catalog-all')) {
    allBtn.addEventListener('click', () => {
      openLibraryModal('', strings.galleryHeading || 'Web Awesome');
    });
  }
}
