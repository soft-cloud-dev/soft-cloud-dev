/**
 * SoftCloud Documentation Hub — Shared Shell Context, Overlay Coordinator & Search Viewport
 *
 * Provides cross-template (Overview + MyST) runtime guarantees:
 * 1. Reading-context anchor preservation across viewport width / orientation changes,
 *    ignoring height-only toolbar/viewport cycles and cancelling on user scroll or
 *    explicit navigation / fragment jumps.
 * 2. Single-overlay coordination (`sc:overlay-open` / `sc:overlay-close`) across nav drawer,
 *    search dialog, account menu/dialog, and language switcher.
 * 3. Shared background `inert` + non-layout-shifting scroll containment (`overscroll-behavior`
 *    + wheel/touch boundary guard) with cancel focus restoration and `pageshow`/`popstate`
 *    stale-state reconciliation.
 * 4. Ephemeral `window.visualViewport` bounds (`--sc-vv-top`, `--sc-vv-height`, `--sc-vv-max-height`)
 *    attached only while search is open so input, close action, and results remain reachable
 *    above the software keyboard.
 */

export const OVERLAY_OPEN_EVENT = "sc:overlay-open";
export const OVERLAY_CLOSE_EVENT = "sc:overlay-close";

const ANCHOR_SELECTOR = "h1, h2, h3, h4, p, pre, .myst-code, table, figure, .myst-admonition";
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", "Space", " "]);
const SKIP_INERT_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "META", "TEMPLATE", "NOSCRIPT"]);

export function dispatchOverlayOpen(id, source = null, win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.dispatchEvent !== "function" || typeof win.CustomEvent !== "function") return;
  win.dispatchEvent(new win.CustomEvent(OVERLAY_OPEN_EVENT, { detail: { id, source } }));
}

export function dispatchOverlayClose(id, reason = "programmatic", win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.dispatchEvent !== "function" || typeof win.CustomEvent !== "function") return;
  win.dispatchEvent(new win.CustomEvent(OVERLAY_CLOSE_EVENT, { detail: { id, reason } }));
}

export function getHeaderBottom(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return 0;
  const header =
    doc.querySelector?.('[data-sc-shell-header="1"]') ||
    doc.querySelector?.("header.toolbar, .myst-top-nav");
  if (!header || typeof header.getBoundingClientRect !== "function") return 0;
  const rect = header.getBoundingClientRect();
  if (!rect || rect.height <= 0 || rect.bottom <= 0) return 0;
  return rect.bottom;
}

export function scrollActiveNavLinkIntoView(
  doc = typeof document !== "undefined" ? document : null,
  _win = typeof window !== "undefined" ? window : null
) {
  if (!doc) return false;
  const navList = doc.querySelector?.('[data-sc-shell-nav-list="1"]');
  if (!navList) return false;
  const active =
    navList.querySelector?.('a[aria-current="page"]') ||
    navList.querySelector?.(".selected");
  if (!active || typeof navList.getBoundingClientRect !== "function" || typeof active.getBoundingClientRect !== "function") {
    return false;
  }
  const listRect = navList.getBoundingClientRect();
  const itemRect = active.getBoundingClientRect();
  if (!listRect || !itemRect || listRect.height <= 0 || itemRect.height <= 0) return false;
  if (navList.scrollHeight <= navList.clientHeight) return false;
  if (itemRect.top < listRect.top || itemRect.bottom > listRect.bottom) {
    navList.scrollTop += itemRect.top - listRect.top - (listRect.height - itemRect.height) / 2;
    return true;
  }
  return false;
}

function isHiddenOrIgnoredAnchor(el) {
  if (!el || !el.isConnected) return true;
  if (
    el.closest?.(
      'dialog, #myst-primary-sidebar, nav.myst-outline, .myst-top-nav, header.toolbar, .sc-breadcrumbs-host, [hidden], [aria-hidden="true"]'
    )
  ) {
    return true;
  }
  const rect = el.getBoundingClientRect?.();
  return !rect || rect.width <= 0 || rect.height <= 0;
}

export function captureReadingAnchor(doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null) {
  if (!doc || !win) return null;
  const scrollY = win.scrollY ?? win.pageYOffset ?? 0;
  if (scrollY <= 1) {
    return { atTop: true, element: null, offsetBelowHeader: 0, scrollY: 0 };
  }
  const headerBottom = getHeaderBottom(doc);
  const scope = doc.querySelector?.("main") || doc.body;
  if (!scope || typeof scope.querySelectorAll !== "function") return null;

  for (const el of scope.querySelectorAll(ANCHOR_SELECTOR)) {
    if (isHiddenOrIgnoredAnchor(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.bottom > headerBottom + 1) {
      return {
        atTop: false,
        element: el,
        offsetBelowHeader: rect.top - headerBottom,
        scrollY,
      };
    }
  }
  return null;
}

function getBodyLineHeight(doc, win, element) {
  const target = element || doc.querySelector?.("main article p, main p") || doc.body;
  if (!target || typeof win.getComputedStyle !== "function") return 24;
  const cs = win.getComputedStyle(target);
  const lh = parseFloat(cs?.lineHeight);
  if (Number.isFinite(lh) && lh > 0) return lh;
  const fs = parseFloat(cs?.fontSize);
  return Number.isFinite(fs) && fs > 0 ? fs * 1.5 : 24;
}

function isTopLevelExempt(child, overlayEl) {
  if (!child || child === overlayEl) return true;
  if (typeof child.contains === "function" && child.contains(overlayEl)) return true;
  if (SKIP_INERT_TAGS.has(child.tagName)) return true;
  if (child.tagName === "DIALOG" && child.open) return true;
  if (child.hasAttribute?.("data-sc-inert-ignore")) return true;
  return false;
}

function canScrollInDirection(scrollEl, deltaY) {
  if (!scrollEl) return false;
  const maxScroll = (scrollEl.scrollHeight || 0) - (scrollEl.clientHeight || 0);
  if (maxScroll <= 1) return false;
  const top = scrollEl.scrollTop || 0;
  if (deltaY < 0 && top <= 0) return false;
  if (deltaY > 0 && top >= maxScroll - 1) return false;
  return true;
}

/**
 * Manage background inert + wheel/touch scroll containment for a modal overlay without
 * mutating <html>/<body> overflow or losing window.scrollY.
 */
export function createModalLockManager(doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null) {
  const activeLocks = new Map();

  function applyInert(overlayEl) {
    const inerted = new Set();
    const body = doc?.body;
    if (!body || !body.children) return inerted;
    for (const child of Array.from(body.children)) {
      if (isTopLevelExempt(child, overlayEl)) continue;
      if (child.inert) continue;
      child.inert = true;
      inerted.add(child);
    }
    return inerted;
  }

  function clearInert(inerted) {
    if (!inerted) return;
    for (const el of inerted) {
      try {
        el.inert = false;
        el.removeAttribute?.("inert");
      } catch {
        // Ignore disconnected mock elements
      }
    }
    inerted.clear();
  }

  function acquire(overlayEl, { allowScrollSelector = null, triggerEl = null, savedScrollY = null } = {}) {
    if (!doc || !win || !overlayEl) return;
    if (activeLocks.has(overlayEl)) return;

    const trigger = triggerEl || (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null);
    const scrollYAtOpen = Number.isFinite(savedScrollY) ? savedScrollY : (win.scrollY ?? win.pageYOffset ?? 0);
    const widthAtOpen = win.innerWidth ?? doc.documentElement?.clientWidth ?? 0;
    const inerted = applyInert(overlayEl);

    let lastTouchY = null;
    const getScrollContainer = (target) => {
      if (!allowScrollSelector || !target?.closest) return null;
      const scroller = target.closest(allowScrollSelector);
      return scroller && overlayEl.contains?.(scroller) ? scroller : null;
    };

    const onWheel = (event) => {
      if (!overlayEl.isConnected) return;
      const scroller = getScrollContainer(event.target);
      if (scroller && canScrollInDirection(scroller, event.deltaY || 0)) return;
      if (event.cancelable !== false) event.preventDefault();
    };

    const onTouchStart = (event) => {
      lastTouchY = event.touches?.[0]?.clientY ?? null;
    };

    const onTouchMove = (event) => {
      if (!overlayEl.isConnected) return;
      const currentY = event.touches?.[0]?.clientY ?? null;
      const deltaY = lastTouchY !== null && currentY !== null ? lastTouchY - currentY : 0;
      lastTouchY = currentY;
      const scroller = getScrollContainer(event.target);
      if (scroller && canScrollInDirection(scroller, deltaY)) return;
      if (event.cancelable !== false) event.preventDefault();
    };

    doc.addEventListener("wheel", onWheel, { passive: false, capture: true });
    doc.addEventListener("touchstart", onTouchStart, { passive: true, capture: true });
    doc.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });

    activeLocks.set(overlayEl, {
      inerted,
      trigger,
      scrollYAtOpen,
      widthAtOpen,
      cleanupListeners: () => {
        doc.removeEventListener("wheel", onWheel, { capture: true });
        doc.removeEventListener("touchstart", onTouchStart, { capture: true });
        doc.removeEventListener("touchmove", onTouchMove, { capture: true });
      },
    });
  }

  function release(overlayEl, { restoreFocus = true, preserveScroll = true } = {}) {
    const state = activeLocks.get(overlayEl);
    if (!state) return;
    activeLocks.delete(overlayEl);
    state.cleanupListeners();
    clearInert(state.inerted);

    let guardCancelled = false;
    let guardRaf = 0;
    const cancelGuard = () => {
      guardCancelled = true;
      if (guardRaf && win && typeof win.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(guardRaf);
        guardRaf = 0;
      }
      if (doc) {
        doc.removeEventListener("wheel", cancelGuard, { capture: true });
        doc.removeEventListener("touchstart", cancelGuard, { capture: true });
        doc.removeEventListener("keydown", cancelGuard, true);
      }
      if (win) {
        win.removeEventListener("hashchange", cancelGuard);
        win.removeEventListener("popstate", cancelGuard);
      }
    };

    const enforceSavedScroll = () => {
      if (!preserveScroll || !win || guardCancelled) return;
      const currentWidth = win.innerWidth ?? doc?.documentElement?.clientWidth ?? state.widthAtOpen;
      const currentScroll = win.scrollY ?? win.pageYOffset ?? 0;
      if (Math.abs(currentWidth - state.widthAtOpen) < 1 && Math.abs(currentScroll - state.scrollYAtOpen) > 2) {
        try {
          win.scrollTo({ top: state.scrollYAtOpen, left: 0, behavior: "instant" });
        } catch {
          win.scrollTo?.(0, state.scrollYAtOpen);
        }
      }
    };

    enforceSavedScroll();

    if (restoreFocus && state.trigger && state.trigger.isConnected && typeof state.trigger.focus === "function") {
      try {
        state.trigger.focus({ preventScroll: true });
      } catch {
        state.trigger.focus();
      }
    }

    enforceSavedScroll();

    // Guard savedScrollY across 2 rAFs in case third-party dialog portals (e.g. Radix) restore focus async
    if (preserveScroll && win && typeof win.requestAnimationFrame === "function") {
      if (doc) {
        doc.addEventListener("wheel", cancelGuard, { passive: true, capture: true });
        doc.addEventListener("touchstart", cancelGuard, { passive: true, capture: true });
        doc.addEventListener("keydown", cancelGuard, true);
      }
      win.addEventListener("hashchange", cancelGuard);
      win.addEventListener("popstate", cancelGuard);

      let framesLeft = 2;
      const step = () => {
        if (guardCancelled) return;
        enforceSavedScroll();
        framesLeft -= 1;
        if (framesLeft > 0) {
          guardRaf = win.requestAnimationFrame(step);
        } else {
          cancelGuard();
        }
      };
      guardRaf = win.requestAnimationFrame(step);
    }
  }

  function releaseAll(opts = {}) {
    for (const overlayEl of Array.from(activeLocks.keys())) {
      release(overlayEl, opts);
    }
  }

  return { acquire, release, releaseAll, has: (el) => activeLocks.has(el), isLocked: () => activeLocks.size > 0 };
}

export function installShellContext(options = {}) {
  const doc = options.document || (typeof document !== "undefined" ? document : null);
  const win = options.window || doc?.defaultView || (typeof window !== "undefined" ? window : null);
  if (!doc || !win) return () => {};

  if (win.__SC_SHELL_CONTEXT_CLEANUP__) {
    win.__SC_SHELL_CONTEXT_CLEANUP__();
  }

  const locks = createModalLockManager(doc, win);
  const WIDTH_SETTLE_MS = 400;
  let lastLayoutWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? 0;
  let lastResizeEventWidth = lastLayoutWidth;
  let currentAnchor = captureReadingAnchor(doc, win);
  let pendingRestoreFrame = 0;
  let pendingWidthTransition = false;
  let widthSettleTimer = 0;
  let isProgrammaticScroll = false;
  let suppressAnchorCaptureUntil = 0;

  let mystSearchOpen = false;
  let mystSearchNavClose = false;
  let mystSearchDialogEl = null;
  let vvCleanup = null;
  let vvSyncNow = null;

  function clearWidthSettleTimer() {
    if (widthSettleTimer && typeof win.clearTimeout === "function") {
      win.clearTimeout(widthSettleTimer);
    }
    widthSettleTimer = 0;
  }

  function scheduleWidthSettle() {
    clearWidthSettleTimer();
    if (typeof win.setTimeout === "function") {
      widthSettleTimer = win.setTimeout(() => {
        widthSettleTimer = 0;
        pendingWidthTransition = false;
        isProgrammaticScroll = false;
        currentAnchor = captureReadingAnchor(doc, win);
        if (typeof win.CustomEvent === "function") {
          win.dispatchEvent(new win.CustomEvent("sc:width-transition-settled"));
        }
      }, WIDTH_SETTLE_MS);
    }
  }

  function cancelPendingRestore() {
    if (pendingRestoreFrame && typeof win.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(pendingRestoreFrame);
    }
    pendingRestoreFrame = 0;
    clearWidthSettleTimer();
    pendingWidthTransition = false;
  }

  function refreshAnchor() {
    if (isProgrammaticScroll || pendingWidthTransition || Date.now() < suppressAnchorCaptureUntil) return;
    currentAnchor = captureReadingAnchor(doc, win);
  }

  function onScroll() {
    const curWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? lastLayoutWidth;
    if (Math.abs(curWidth - lastLayoutWidth) >= 1) {
      // WebKit fires reflow scroll BEFORE window resize when viewport width changes:
      // preserve the pre-flip anchor immediately and start transition without capturing.
      beginWidthTransition(curWidth);
      return;
    }
    if (isProgrammaticScroll) {
      isProgrammaticScroll = false;
      return;
    }
    if (pendingWidthTransition) {
      // Ignore browser reflow scroll events fired mid-resize before final 400ms settle.
      return;
    }
    refreshAnchor();
  }

  function onUserScrollIntent(event) {
    const rawTarget = event?.target;
    const target =
      rawTarget && typeof rawTarget.closest === "function"
        ? rawTarget
        : rawTarget?.parentElement;
    if (
      locks.isLocked() ||
      target?.closest?.("dialog[open], .myst-search-dialog, #myst-primary-sidebar")
    ) {
      return;
    }
    const curWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? lastLayoutWidth;
    lastLayoutWidth = curWidth;
    lastResizeEventWidth = curWidth;
    cancelPendingRestore();
    suppressAnchorCaptureUntil = 0;
    refreshAnchor();
  }

  function onUserPointerIntent(event) {
    // Only treat root scrollbar interaction as immediate user scroll intent.
    if (event?.target === doc.documentElement) {
      onUserScrollIntent();
    }
  }

  function onUserKeyIntent(event) {
    if (!event) return;
    if (SCROLL_KEYS.has(event.key)) {
      const tag = doc.activeElement?.tagName || "";
      if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        cancelPendingRestore();
        suppressAnchorCaptureUntil = 0;
      }
    }
  }

  function beginWidthTransition(nextWidth) {
    lastLayoutWidth = nextWidth;

    const anchor = currentAnchor;
    if (!anchor) {
      refreshAnchor();
      return;
    }

    // Preserve pre-burst anchor across rapid consecutive width flips until 400ms settle completes.
    if (pendingRestoreFrame && typeof win.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(pendingRestoreFrame);
    }
    pendingRestoreFrame = 0;
    clearWidthSettleTimer();
    pendingWidthTransition = true;

    const raf = typeof win.requestAnimationFrame === "function"
      ? win.requestAnimationFrame.bind(win)
      : (cb) => win.setTimeout(cb, 0);

    pendingRestoreFrame = raf(() => {
      pendingRestoreFrame = 0;
      if (anchor.atTop) {
        const y = win.scrollY ?? win.pageYOffset ?? 0;
        if (y > 2) {
          isProgrammaticScroll = true;
          try {
            win.scrollTo({ top: 0, left: 0, behavior: "instant" });
          } catch {
            win.scrollTo?.(0, 0);
          }
        }
      } else if (anchor.element && anchor.element.isConnected) {
        const headerBottom = getHeaderBottom(doc);
        const rect = anchor.element.getBoundingClientRect();
        const actualOffset = rect.top - headerBottom;
        const delta = actualOffset - anchor.offsetBelowHeader;
        const lineHeight = getBodyLineHeight(doc, win, anchor.element);
        const vpHeight = win.innerHeight ?? doc.documentElement?.clientHeight ?? 0;
        const outOfView = rect.bottom <= headerBottom || rect.top >= vpHeight;

        if (outOfView || Math.abs(delta) > lineHeight) {
          const docEl = doc.documentElement;
          const maxScroll = Math.max(0, (docEl?.scrollHeight || 0) - (docEl?.clientHeight || vpHeight || 0));
          const curY = win.scrollY ?? win.pageYOffset ?? 0;
          const targetY = Math.max(0, Math.min(maxScroll, curY + delta));
          isProgrammaticScroll = true;
          try {
            win.scrollTo({ top: targetY, left: 0, behavior: "instant" });
          } catch {
            win.scrollTo?.(0, targetY);
          }
        }
      }

      if (typeof win.CustomEvent === "function") {
        win.dispatchEvent(new win.CustomEvent("sc:width-transition-settled"));
      }
      if (typeof win.setTimeout === "function") {
        scheduleWidthSettle();
      } else {
        pendingWidthTransition = false;
        isProgrammaticScroll = false;
        currentAnchor = captureReadingAnchor(doc, win);
      }
    });
  }

  function onResize() {
    const nextWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? lastLayoutWidth;
    if (Math.abs(nextWidth - lastResizeEventWidth) < 1 && Math.abs(nextWidth - lastLayoutWidth) < 1) {
      // Height-only change (toolbar / software keyboard / visualViewport cycle): preserve scroll & mode.
      return;
    }
    lastResizeEventWidth = nextWidth;
    beginWidthTransition(nextWidth);
  }

  function onFragmentOrNav() {
    cancelPendingRestore();
    suppressAnchorCaptureUntil = Date.now() + 250;
    mystSearchNavClose = true;
    if (mystSearchOpen && typeof win.__scSetMystSearchOpen === "function") {
      win.__scSetMystSearchOpen(false);
    }
    const finder = doc.getElementById?.("finder");
    if (finder && finder.open && typeof finder.close === "function") {
      finder.dataset.scNavClose = "1";
      finder.close();
    }
    reconcileAllOverlays({ reason: "navigation" });
  }

  function attachVisualViewport() {
    if (vvCleanup) {
      vvSyncNow?.();
      return;
    }
    const rootStyle = doc.documentElement?.style;
    if (!rootStyle) return;

    const syncVv = () => {
      const vv = win.visualViewport;
      const layoutH = Math.max(200, Math.round(win.innerHeight || doc.documentElement?.clientHeight || 600));
      const vvTop = Math.max(0, Math.round(vv?.offsetTop || 0));
      const vvHeight = Math.max(180, Math.round(vv?.height || layoutH));
      const keyboardOpen = vvHeight < layoutH - 80 || vvHeight <= 520;
      const isWide = (win.innerWidth ?? doc.documentElement?.clientWidth ?? 1024) >= 640;
      const padTop = keyboardOpen ? 6 : isWide ? Math.min(40, Math.max(12, Math.round(vvHeight * 0.05))) : 8;
      const padBottom = keyboardOpen ? 6 : isWide ? 16 : 8;
      const vvDialogTop = vvTop + padTop;
      const vvMaxHeight = Math.max(160, vvHeight - padTop - padBottom);

      rootStyle.setProperty("--sc-vv-top", `${vvTop}px`);
      rootStyle.setProperty("--sc-vv-height", `${vvHeight}px`);
      rootStyle.setProperty("--sc-vv-dialog-top", `${vvDialogTop}px`);
      rootStyle.setProperty("--sc-vv-max-height", `${vvMaxHeight}px`);
      const next = Boolean(doc.documentElement.hasAttribute("data-sc-vv-compact"));
      if (keyboardOpen) {
        if (!next) doc.documentElement.setAttribute("data-sc-vv-compact", "1");
      } else if (next) {
        doc.documentElement.removeAttribute("data-sc-vv-compact");
      }
    };

    vvSyncNow = syncVv;
    syncVv();
    const vv = win.visualViewport;
    if (vv && typeof vv.addEventListener === "function") {
      vv.addEventListener("resize", syncVv);
      vv.addEventListener("scroll", syncVv);
    }
    win.addEventListener("resize", syncVv);
    win.addEventListener("orientationchange", syncVv);

    vvCleanup = () => {
      if (vv && typeof vv.removeEventListener === "function") {
        vv.removeEventListener("resize", syncVv);
        vv.removeEventListener("scroll", syncVv);
      }
      win.removeEventListener("resize", syncVv);
      win.removeEventListener("orientationchange", syncVv);
      rootStyle.removeProperty("--sc-vv-top");
      rootStyle.removeProperty("--sc-vv-height");
      rootStyle.removeProperty("--sc-vv-dialog-top");
      rootStyle.removeProperty("--sc-vv-max-height");
      doc.documentElement.removeAttribute("data-sc-vv-compact");
      vvSyncNow = null;
      vvCleanup = null;
    };
  }

  function detachVisualViewportIfIdle() {
    const finder = doc.getElementById?.("finder");
    const detail = doc.getElementById?.("detail");
    const authDialog = doc.querySelector?.("dialog.sc-auth-dialog[open]");
    if (!finder?.open && !detail?.open && !authDialog && !mystSearchOpen) {
      vvCleanup?.();
    }
  }

  const attachSearchVisualViewport = attachVisualViewport;
  const detachSearchVisualViewportIfIdle = detachVisualViewportIfIdle;

  function syncMystSearchState(open) {
    const next = Boolean(open);
    const dialogEl = doc.querySelector?.(".myst-search-dialog");
    if (next) {
      mystSearchOpen = true;
      mystSearchNavClose = false;
      if (dialogEl) {
        mystSearchDialogEl = dialogEl;
        const trigger = win.__scMystSearchTrigger || doc.querySelector?.("button.myst-search-bar");
        locks.acquire(dialogEl, {
          allowScrollSelector: ".myst-search-results",
          triggerEl: trigger,
        });
      }
      dispatchOverlayOpen("search-dialog", dialogEl, win);
      attachSearchVisualViewport();
    } else if (mystSearchOpen) {
      mystSearchOpen = false;
      const navClose = mystSearchNavClose;
      mystSearchNavClose = false;
      if (mystSearchDialogEl) {
        locks.release(mystSearchDialogEl, { restoreFocus: !navClose, preserveScroll: !navClose });
        mystSearchDialogEl = null;
      }
      dispatchOverlayClose("search-dialog", navClose ? "navigation" : "dismiss", win);
      detachSearchVisualViewportIfIdle();
    }
  }

  function onMystSearchStateEvent(event) {
    syncMystSearchState(Boolean(event?.detail?.open));
  }

  function onOverlayOpen(event) {
    const id = event?.detail?.id;
    if (!id) return;
    if (id !== "search-dialog") {
      if (mystSearchOpen && typeof win.__scSetMystSearchOpen === "function") {
        mystSearchNavClose = false;
        win.__scSetMystSearchOpen(false);
      }
      const finder = doc.getElementById?.("finder");
      if (finder && finder.open && typeof finder.close === "function") {
        finder.close();
      }
    } else {
      const detail = doc.getElementById?.("detail");
      if (detail && detail.open && typeof detail.close === "function") {
        detail.close();
      }
    }
    if (id === "search-dialog" || id === "detail-dialog" || id === "auth-dialog") {
      attachVisualViewport();
    }
  }

  function reconcileAllOverlays({ reason = "pageshow" } = {}) {
    if (typeof win.__scNavDrawerDismiss === "function") {
      win.__scNavDrawerDismiss(reason);
    }
    if (mystSearchOpen && typeof win.__scSetMystSearchOpen === "function") {
      mystSearchNavClose = true;
      win.__scSetMystSearchOpen(false);
    }
    const finder = doc.getElementById?.("finder");
    if (finder && finder.open && typeof finder.close === "function") {
      finder.dataset.scNavClose = "1";
      finder.close();
    }
    const detail = doc.getElementById?.("detail");
    if (detail && detail.open && typeof detail.close === "function") {
      detail.close();
    }
    const drawer = doc.getElementById?.("drawer");
    if (drawer && drawer.open && typeof drawer.close === "function") {
      drawer.dataset.scNavClose = "1";
      drawer.close();
    }
    if (win.SoftCloudAccount) {
      win.SoftCloudAccount.collapseMenu?.();
      win.SoftCloudAccount.closeSignIn?.();
    }
    locks.releaseAll({ restoreFocus: false, preserveScroll: false });
    detachSearchVisualViewportIfIdle();
  }

  function onDocumentClick(event) {
    const target = event?.target;
    if (!target) return;

    // Navigation inside MyST search dialog marks navigation-induced close
    const searchDialog = target.closest?.(".myst-search-dialog");
    if (searchDialog && target.closest?.("a[href]")) {
      mystSearchNavClose = true;
      return;
    }

    // Explicit same-page fragment link click cancels pending scroll anchor restoration
    const anchor = target.closest?.("a[href]");
    if (anchor) {
      const href = anchor.getAttribute?.("href") || "";
      if (href.startsWith("#") || href.includes("#")) {
        cancelPendingRestore();
        suppressAnchorCaptureUntil = Date.now() + 250;
      }
    }
  }

  function onDocumentKeyDown(event) {
    if ((event?.metaKey || event?.ctrlKey) && String(event?.key || "").toLowerCase() === "k" && !mystSearchOpen) {
      win.__scMystSearchTrigger = doc.activeElement || doc.querySelector?.("button.myst-search-bar") || null;
    }
    if (event?.key === "Escape" && mystSearchOpen) {
      mystSearchNavClose = false;
      return;
    }
    if (
      event?.key === "Enter" &&
      doc.activeElement?.classList?.contains?.("myst-search-input") &&
      doc.querySelector?.('.myst-search-dialog .myst-search-result-item[aria-selected="true"]')
    ) {
      mystSearchNavClose = true;
    }
  }

  // Observe MyST search dialog appearance/disappearance if React mounts portal dynamically
  let searchObserver = null;
  if (typeof MutationObserver !== "undefined" && doc.body) {
    searchObserver = new MutationObserver(() => {
      const openDialog = doc.querySelector?.('.myst-search-dialog[data-state="open"]');
      if (openDialog && !mystSearchOpen) {
        syncMystSearchState(true);
      } else if (!openDialog && mystSearchOpen) {
        syncMystSearchState(false);
      }
    });
    searchObserver.observe(doc.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state"],
    });
  }

  // Observe documentElement inline size synchronously so width transitions are caught
  // before delayed window resize or WebKit pre-resize reflow scroll events overwrite currentAnchor.
  let rootResizeObserver = null;
  const ResizeObserverCtor =
    win.ResizeObserver || (typeof ResizeObserver === "function" ? ResizeObserver : null);
  if (ResizeObserverCtor && doc.documentElement) {
    rootResizeObserver = new ResizeObserverCtor((entries) => {
      const entry = entries?.[0];
      const boxWidth = entry?.borderBoxSize?.[0]?.inlineSize ?? entry?.contentRect?.width;
      const curWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? boxWidth ?? lastLayoutWidth;
      if (Math.abs(curWidth - lastLayoutWidth) >= 1) {
        beginWidthTransition(curWidth);
      }
    });
    try {
      rootResizeObserver.observe(doc.documentElement, { box: "border-box" });
    } catch {
      rootResizeObserver.observe(doc.documentElement);
    }
  }

  const onPageShow = (event) => {
    if (event?.persisted) {
      reconcileAllOverlays({ reason: "pageshow" });
    }
    const curWidth = win.innerWidth ?? doc.documentElement?.clientWidth ?? lastLayoutWidth;
    lastLayoutWidth = curWidth;
    lastResizeEventWidth = curWidth;
    refreshAnchor();
  };

  win.addEventListener("scroll", onScroll, { passive: true });
  win.addEventListener("resize", onResize);
  win.addEventListener("hashchange", onFragmentOrNav);
  win.addEventListener("popstate", onFragmentOrNav);
  win.addEventListener("pageshow", onPageShow);
  win.addEventListener("sc:myst-search-state", onMystSearchStateEvent);
  win.addEventListener(OVERLAY_OPEN_EVENT, onOverlayOpen);
  doc.addEventListener("wheel", onUserScrollIntent, { passive: true, capture: true });
  doc.addEventListener("touchstart", onUserScrollIntent, { passive: true, capture: true });
  doc.addEventListener("pointerdown", onUserPointerIntent, { passive: true, capture: true });
  doc.addEventListener("keydown", onUserKeyIntent, true);
  doc.addEventListener("keydown", onDocumentKeyDown, true);
  doc.addEventListener("click", onDocumentClick, true);

  win.__scShellContext = {
    attachVisualViewport,
    detachVisualViewportIfIdle,
    attachSearchVisualViewport,
    detachSearchVisualViewportIfIdle,
    reconcileAllOverlays,
    locks,
  };

  const cleanup = () => {
    cancelPendingRestore();
    vvCleanup?.();
    locks.releaseAll({ restoreFocus: false, preserveScroll: false });
    searchObserver?.disconnect?.();
    rootResizeObserver?.disconnect?.();
    win.removeEventListener("scroll", onScroll);
    win.removeEventListener("resize", onResize);
    win.removeEventListener("hashchange", onFragmentOrNav);
    win.removeEventListener("popstate", onFragmentOrNav);
    win.removeEventListener("pageshow", onPageShow);
    win.removeEventListener("sc:myst-search-state", onMystSearchStateEvent);
    win.removeEventListener(OVERLAY_OPEN_EVENT, onOverlayOpen);
    doc.removeEventListener("wheel", onUserScrollIntent, { capture: true });
    doc.removeEventListener("touchstart", onUserScrollIntent, { capture: true });
    doc.removeEventListener("pointerdown", onUserPointerIntent, { capture: true });
    doc.removeEventListener("keydown", onUserKeyIntent, true);
    doc.removeEventListener("keydown", onDocumentKeyDown, true);
    doc.removeEventListener("click", onDocumentClick, true);
    if (win.__SC_SHELL_CONTEXT_CLEANUP__ === cleanup) {
      delete win.__SC_SHELL_CONTEXT_CLEANUP__;
    }
    if (win.__scShellContext) {
      delete win.__scShellContext;
    }
  };

  win.__SC_SHELL_CONTEXT_CLEANUP__ = cleanup;
  return cleanup;
}

export function initShellContext(options = {}) {
  return installShellContext(options);
}

export default {
  OVERLAY_OPEN_EVENT,
  OVERLAY_CLOSE_EVENT,
  dispatchOverlayOpen,
  dispatchOverlayClose,
  getHeaderBottom,
  scrollActiveNavLinkIntoView,
  captureReadingAnchor,
  createModalLockManager,
  installShellContext,
  initShellContext,
};
