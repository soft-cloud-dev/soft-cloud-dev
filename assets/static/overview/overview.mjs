/**
 * assets/static/overview/overview.mjs
 * Interactive runtime for the SoftCloud Executable Handbook Overview homepage shell.
 * Shares theme persistence with book-theme subpages via softcloud-theme / myst:theme
 * and mounts widgets/identity-showcase.mjs below Quick Links and Projects.
 */

import {
  initShellContext,
  OVERLAY_OPEN_EVENT,
  dispatchOverlayOpen,
  dispatchOverlayClose,
  scrollActiveNavLinkIntoView,
} from '../../widgets/shell-context.mjs';
import { getModalCoordinator } from '../../widgets/search-modal.mjs';

const SIDEBAR_EXPANDED_KEY = 'sc-sidebar-expanded-v1';

const byId = (id) => document.getElementById(id);
const safeBind = (id, fn) => {
  const el = byId(id);
  if (el) el.addEventListener('click', fn);
  return el;
};

initShellContext();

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
const mobile = window.matchMedia('(max-width: 1023.98px)');
const logo = document.querySelector('#sidebar .logo');
const mobileLogoSlot = document.querySelector('.mobile-logo');

if (logo && mobileLogoSlot && !mobileLogoSlot.querySelector('.logo')) {
  mobileLogoSlot.append(logo.cloneNode(true));
}

function syncShellMode() {
  document.documentElement.setAttribute('data-sc-shell-mode', mobile.matches ? 'compact' : 'wide');
}

function observeHeaderToken() {
  const header = document.querySelector('[data-sc-shell-header="1"]') || document.querySelector('header.toolbar');
  if (!header) return;
  let prevHeight = null;
  const update = (entry) => {
    let nextHeight = null;
    if (entry && entry.borderBoxSize) {
      const box = Array.isArray(entry.borderBoxSize) ? entry.borderBoxSize[0] : entry.borderBoxSize;
      if (box && Number.isFinite(box.blockSize) && box.blockSize > 0) {
        nextHeight = box.blockSize;
      }
    }
    if (nextHeight === null) {
      const rect = header.getBoundingClientRect();
      if (rect && Number.isFinite(rect.height) && rect.height > 0) {
        nextHeight = rect.height;
      }
    }
    if (nextHeight === null) return;
    const rounded = Math.round(nextHeight * 100) / 100;
    if (prevHeight !== null && Math.abs(rounded - prevHeight) < 0.5) return;
    prevHeight = rounded;
    document.documentElement.style.setProperty('--sc-header-height', `${rounded}px`);
  };
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) update(entry);
    });
    try {
      ro.observe(header, { box: 'border-box' });
    } catch {
      ro.observe(header);
    }
  }
  update(null);
}

function readExpandedSidebarMap() {
  try {
    const raw = window.sessionStorage?.getItem(SIDEBAR_EXPANDED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeExpandedSidebarState(groupId, isOpen) {
  if (!groupId) return;
  try {
    const next = readExpandedSidebarMap();
    next[groupId] = Boolean(isOpen);
    window.sessionStorage?.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(next));
  } catch {
    // Storage is optional.
  }
}

if (sidebar) {
  for (const detailsEl of sidebar.querySelectorAll('details[data-group-id]')) {
    const groupId = detailsEl.getAttribute('data-group-id');
    detailsEl.addEventListener('toggle', () => {
      writeExpandedSidebarState(groupId, detailsEl.open);
    });
  }
}

function mountSidebar() {
  syncShellMode();
  if (!nav || !sidebar) return;
  const focusedInSidebar = sidebar.contains(document.activeElement) ? document.activeElement : null;
  const wasCloseNavFocused = document.activeElement === closeNav;
  const wasMovingToDock = !mobile.matches && sidebar.parentElement !== byId('dock');
  if (nav.open) {
    nav.dataset.scBreakpointClose = '1';
    nav.close();
  }
  const target = mobile.matches ? nav : byId('dock');
  if (target && sidebar.parentElement !== target) {
    target.append(sidebar);
  }
  if (!mobile.matches) {
    if (wasMovingToDock) {
      if (focusedInSidebar && typeof focusedInSidebar.focus === 'function') {
        try {
          focusedInSidebar.focus({ preventScroll: true });
        } catch {
          focusedInSidebar.focus();
        }
      } else if (wasCloseNavFocused) {
        const fallback = sidebar.querySelector('.selected, a.entry');
        if (fallback && typeof fallback.focus === 'function') {
          try {
            fallback.focus({ preventScroll: true });
          } catch {
            fallback.focus();
          }
        }
      }
    }
    scrollActiveNavLinkIntoView(document, window);
  }
}

observeHeaderToken();
mountSidebar();
mobile.addEventListener('change', mountSidebar);

function collapsePopups() {
  const langBtn = byId('langButton');
  const langMenu = byId('languages');
  const wasLangOpen = Boolean(langMenu && !langMenu.hidden);
  if (langBtn) langBtn.setAttribute('aria-expanded', 'false');
  if (langMenu) langMenu.hidden = true;
  if (wasLangOpen) dispatchOverlayClose('language-switcher', 'dismiss');
  if (window.SoftCloudAccount && typeof window.SoftCloudAccount.collapseMenu === 'function') {
    window.SoftCloudAccount.collapseMenu();
  }
}

function mobileNav(show) {
  if (!nav || !toggle) return;
  collapsePopups();
  if (show && mobile.matches) {
    if (!nav.open) {
      dispatchOverlayOpen('nav-drawer', nav);
      nav.showModal();
      window.__scShellContext?.locks?.acquire(nav, {
        allowScrollSelector: '.sc-nav-scroll',
        triggerEl: toggle,
      });
    }
    toggle.setAttribute('aria-expanded', 'true');
    if (closeNav) closeNav.focus({ preventScroll: true });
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
    const isBreakpoint = nav.dataset.scBreakpointClose === '1';
    const isNav = nav.dataset.scNavClose === '1';
    const isOverlay = nav.dataset.scOverlayClose === '1';
    delete nav.dataset.scBreakpointClose;
    delete nav.dataset.scNavClose;
    delete nav.dataset.scOverlayClose;
    const restoreFocus = !isBreakpoint && !isNav && !isOverlay;
    window.__scShellContext?.locks?.release(nav, {
      restoreFocus,
      preserveScroll: restoreFocus,
    });
    dispatchOverlayClose('nav-drawer', isBreakpoint ? 'dock' : isNav ? 'navigation' : isOverlay ? 'overlay' : 'dismiss');
  });
  nav.addEventListener('click', (event) => {
    if (event.target.closest && event.target.closest('a')) {
      nav.dataset.scNavClose = '1';
      mobileNav(false);
    }
  });
  installLightDismissFallback(nav);
}

safeBind('openNav', () => mobileNav(true));
safeBind('closeNav', () => mobileNav(false));
safeBind('drawerSearch', async () => {
  mobileNav(false);
  const mod = await searchModalPromise;
  const fallbackTrigger = byId('openSearch');
  mod?.openFinder({
    baseUrl,
    fallbackCatalog: catalog,
    strings,
    opener: fallbackTrigger,
    onBeforeOpen: () => {
      mobileNav(false);
      collapsePopups();
    },
  });
});

if (sidebar) {
  sidebar.addEventListener('click', (event) => {
    const toggleBtn = event.target instanceof Element ? event.target.closest('button.sc-nav-sub-toggle') : null;
    if (!toggleBtn || !sidebar.contains(toggleBtn)) return;
    const subgroup = toggleBtn.closest('.sc-nav-sub');
    const children = subgroup?.querySelector(':scope > .sc-nav-sub-children');
    const nextExpanded = toggleBtn.getAttribute('aria-expanded') !== 'true';
    toggleBtn.setAttribute('aria-expanded', String(nextExpanded));
    if (children) children.hidden = !nextExpanded;
  });
}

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
    if (nextOpen) {
      dispatchOverlayOpen('language-switcher', langButton);
    } else {
      dispatchOverlayClose('language-switcher', 'dismiss');
    }
  });
}

window.addEventListener(OVERLAY_OPEN_EVENT, (event) => {
  const id = event?.detail?.id;
  if (!id) return;
  if (id !== 'nav-drawer' && nav?.open) {
    nav.dataset.scOverlayClose = '1';
    nav.close();
  }
  if (id !== 'search-dialog' && finder?.open) {
    finder.dataset.scOverlayClose = '1';
    finder.close();
  }
  if (id !== 'language-switcher' && langMenu && !langMenu.hidden) {
    collapsePopups();
  }
});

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
// 4. Shared Search Dialog (<dialog id="finder" closedby="any">)
// ---------------------------------------------------------------------------
const finder = byId('finder');
const normalized = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const kbdEls = document.querySelectorAll('#openSearch kbd');
const isApplePlatform = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
if (kbdEls[0]) kbdEls[0].textContent = isApplePlatform ? '⌘' : 'Ctrl';
if (kbdEls[1]) kbdEls[1].textContent = 'K';

const searchModalPromise = import(`${baseUrl}/widgets/search-modal.mjs`)
  .then((mod) => {
    mod.initSearchModal({
      baseUrl,
      fallbackCatalog: catalog,
      strings,
      onBeforeOpen: () => {
        mobileNav(false);
        collapsePopups();
      },
    });
    return mod;
  })
  .catch((err) => {
    console.warn('Failed to load search-modal widget:', err);
    return null;
  });

safeBind('openSearch', async () => {
  const mod = await searchModalPromise;
  mod?.openFinder({
    baseUrl,
    fallbackCatalog: catalog,
    strings,
    opener: byId('openSearch'),
    onBeforeOpen: () => {
      mobileNav(false);
      collapsePopups();
    },
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !(finder && finder.open)) {
    const opener = popups.find((x) => x.getAttribute('aria-expanded') === 'true');
    if (opener) {
      collapsePopups();
      opener.focus({ preventScroll: true });
    }
  }
});

// ---------------------------------------------------------------------------
// 5. Accessible Copy Python Code Button, Wrap Lines Toggle & Denial Fallback
// ---------------------------------------------------------------------------
const copyButton = byId('copy');
const wrapButton = byId('wrapCode');
const feedbackEl = byId('feedback');
const snippetEl = byId('snippet');
const copyFallbackWrap = byId('copyFallbackWrap');
const copyFallbackText = byId('copyFallbackText');
const copyFallbackClose = byId('copyFallbackClose');
const notebookCard = document.querySelector('article.notebook');
const notebookPre = notebookCard ? notebookCard.querySelector('pre') : null;
let clearFeedbackTimer;
let lastCopyMessage = '';

function getExactSnippetText(target) {
  if (!target) return '';
  if (target.hasAttribute && target.hasAttribute('data-sc-raw-code')) {
    return target.getAttribute('data-sc-raw-code') || '';
  }
  return target.textContent || '';
}

function showCopyFallback(text) {
  if (!copyFallbackWrap || !copyFallbackText) return;
  copyFallbackText.value = text;
  copyFallbackWrap.hidden = false;
  copyFallbackText.focus({ preventScroll: true });
  copyFallbackText.select();
}

function hideCopyFallback() {
  if (!copyFallbackWrap) return;
  copyFallbackWrap.hidden = true;
  if (copyButton && typeof copyButton.focus === 'function') {
    copyButton.focus({ preventScroll: true });
  }
}

if (copyFallbackClose) {
  copyFallbackClose.addEventListener('click', hideCopyFallback);
}
if (copyFallbackText) {
  copyFallbackText.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      hideCopyFallback();
    }
  });
}

async function writeClipboardText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function reportCopy(ok, rawText = '') {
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
  if (ok && copyFallbackWrap) {
    copyFallbackWrap.hidden = true;
  }
  requestAnimationFrame(() => {
    feedbackEl.textContent = msg;
  });
  if (!ok && rawText) {
    showCopyFallback(rawText);
  }
  clearFeedbackTimer = setTimeout(() => {
    feedbackEl.textContent = '';
    copyButton.removeAttribute('data-copied');
    if (ok) {
      copyButton.removeAttribute('data-failed');
    }
    if (glyph) glyph.className = 'icon copy';
  }, 2400);
}

async function performCopy(button, target) {
  if (!button || !target) return;
  const text = getExactSnippetText(target);
  if (!text) return;
  const copied = await writeClipboardText(text);
  reportCopy(copied, text);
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

if (wrapButton && notebookCard && notebookPre) {
  const scrollWrap = document.createElement('div');
  scrollWrap.className = 'code-scroll-wrap';
  notebookPre.replaceWith(scrollWrap);
  scrollWrap.appendChild(notebookPre);

  const syncOverflowState = () => {
    const isWrapped = notebookCard.getAttribute('data-sc-code-wrap') === 'true';
    const overflows = !isWrapped && notebookPre.scrollWidth > notebookPre.clientWidth + 1;
    scrollWrap.setAttribute('data-sc-overflow', overflows ? '1' : '0');
    const atEnd = !overflows || notebookPre.scrollLeft + notebookPre.clientWidth >= notebookPre.scrollWidth - 2;
    scrollWrap.setAttribute('data-sc-scrolled-end', atEnd ? '1' : '0');
    if (overflows) {
      if (!notebookPre.hasAttribute('tabindex')) notebookPre.setAttribute('tabindex', '0');
    } else if (notebookPre.getAttribute('tabindex') === '0') {
      notebookPre.removeAttribute('tabindex');
    }
  };

  const syncWrapVisibility = () => {
    const isWrapped = notebookCard.getAttribute('data-sc-code-wrap') === 'true';
    if (isWrapped) {
      wrapButton.hidden = false;
      syncOverflowState();
      return;
    }
    wrapButton.hidden = notebookPre.scrollWidth <= notebookPre.clientWidth + 1;
    syncOverflowState();
  };

  const applyWrapState = (nextWrapped, persist = false) => {
    notebookCard.setAttribute('data-sc-code-wrap', String(nextWrapped));
    wrapButton.setAttribute('aria-pressed', String(nextWrapped));
    if (persist) {
      try {
        window.localStorage.setItem('softcloud-code-wrap', String(nextWrapped));
      } catch {
        // Ignore storage errors
      }
    }
    syncWrapVisibility();
  };

  wrapButton.addEventListener('click', () => {
    const nextWrapped = notebookCard.getAttribute('data-sc-code-wrap') !== 'true';
    applyWrapState(nextWrapped, true);
  });
  notebookPre.addEventListener('scroll', syncOverflowState, { passive: true });
  let savedWrap = false;
  try {
    savedWrap = window.localStorage.getItem('softcloud-code-wrap') === 'true';
  } catch {
    savedWrap = false;
  }
  if (savedWrap && notebookPre.scrollWidth > notebookPre.clientWidth + 1) {
    applyWrapState(true, false);
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(syncWrapVisibility);
    ro.observe(notebookCard);
    ro.observe(notebookPre);
  }
  window.addEventListener('resize', syncWrapVisibility);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncWrapVisibility).catch(() => undefined);
  }
  syncWrapVisibility();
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
          const foundationsHost = byId('design-foundations-host');
          const rewrite = () => {
            for (const container of [showcaseHost, foundationsHost]) {
              if (!container) continue;
              for (const a of container.querySelectorAll('a[href^="/"]')) {
                const href = a.getAttribute('href') || '';
                if (!href.startsWith('//') && !href.startsWith(`${baseUrl}/`) && href !== baseUrl) {
                  a.setAttribute('href', `${baseUrl}${href}`);
                }
              }
            }
          };
          rewrite();
          const obs = new MutationObserver(rewrite);
          obs.observe(showcaseHost, { childList: true, subtree: true });
          if (foundationsHost) {
            obs.observe(foundationsHost, { childList: true, subtree: true });
          }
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
  detailDialog.classList.add('sc-modal');
  if (!detailDialog.__scDetailBound) {
    detailDialog.__scDetailBound = true;
    installLightDismissFallback(detailDialog);
    detailDialog.addEventListener('close', () => {
      detailDialog.returnValue = '';
      window.__scShellContext?.locks?.release?.(detailDialog, { restoreFocus: false, preserveScroll: true });
      window.__scShellContext?.detachSearchVisualViewportIfIdle?.();
      dispatchOverlayClose('detail-dialog', 'dismiss');
      getModalCoordinator(document)?.popModal('detail');
    });
  }

  function openDetail(title, openerEl = null) {
    const opener = openerEl || document.activeElement;
    mobileNav(false);
    collapsePopups();
    detailBody.replaceChildren();
    detailTitle.textContent = title;
    if (!detailDialog.open) {
      dispatchOverlayOpen('detail-dialog', detailDialog);
      getModalCoordinator(document)?.pushModal('detail', detailDialog, opener, () => {
        if (detailDialog.open) detailDialog.close();
      });
      detailDialog.showModal();
      window.__scShellContext?.locks?.acquire?.(detailDialog, {
        allowScrollSelector: '#detailBody',
        triggerEl: opener,
      });
      window.__scShellContext?.attachSearchVisualViewport?.();
    }
    detailBody.scrollTop = 0;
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

  safeBind('compare', async () => {
    const mod = await searchModalPromise;
    const pinnedVersion =
      (document.querySelector('.notebook .result samp')?.textContent || '').trim() || '3.12.14';
    mod?.openCompareModal({
      pinnedVersion,
      baseUrl,
      strings,
      opener: byId('compare'),
      onBeforeOpen: () => {
        mobileNav(false);
        collapsePopups();
      },
    });
  });

  function openGroupModal(groupKey, title, viewAllHref, viewAllEnOnly, openerEl = null) {
    openDetail(title, openerEl);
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

  function openLibraryModal(category, title, openerEl = null) {
    openDetail(title, openerEl);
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

  // UX-09: Summary tiles (nav.stats a[data-group]) navigate directly in 1 activation
  // to /guides/, /notebooks/, /projects/, and /components/. Keep #detail for gallery & compare.
  void openGroupModal;

  for (const catBtn of document.querySelectorAll('.gallery button[data-cat]')) {
    catBtn.addEventListener('click', () => {
      const catId = catBtn.dataset.cat || '';
      const label =
        catBtn.dataset.catLabel ||
        catBtn.querySelector(':scope > span')?.textContent?.trim() ||
        catBtn.textContent?.trim() ||
        catId;
      openLibraryModal(catId, label, catBtn);
    });
  }

  for (const allBtn of document.querySelectorAll('.catalog-all')) {
    allBtn.addEventListener('click', () => {
      openLibraryModal('', strings.galleryHeading || 'Web Awesome', allBtn);
    });
  }
}
