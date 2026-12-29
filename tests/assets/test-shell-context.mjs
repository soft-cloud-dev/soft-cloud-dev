/**
 * tests/assets/test-shell-context.mjs
 * Unit tests for widgets/shell-context.mjs (anchor preservation, single-overlay
 * coordinator, modal inert/scroll-lock, and ephemeral visualViewport search bounds).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  OVERLAY_OPEN_EVENT,
  dispatchOverlayOpen,
  scrollActiveNavLinkIntoView,
  installShellContext,
} from '../../widgets/shell-context.mjs';

function createNode(tagName, doc) {
  const attrs = new Map();
  const listeners = new Map();
  const styleMap = new Map();
  let rect = { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
  const node = {
    tagName: String(tagName).toUpperCase(),
    ownerDocument: doc,
    parentElement: null,
    children: [],
    isConnected: true,
    inert: false,
    scrollTop: 0,
    scrollHeight: 0,
    clientHeight: 0,
    dataset: {},
    classList: {
      add() {},
      remove() {},
      contains: (c) => String(node.className || '').split(/\s+/).includes(c),
    },
    className: '',
    style: {
      setProperty: (k, v) => styleMap.set(k, String(v)),
      removeProperty: (k) => styleMap.delete(k),
      getPropertyValue: (k) => styleMap.get(k) || '',
    },
    setRect(r) {
      rect = { ...rect, ...r };
    },
    getBoundingClientRect: () => rect,
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') node.id = String(v);
      if (k === 'class') node.className = String(v);
    },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    append(...kids) {
      for (const k of kids) {
        k.parentElement = node;
        node.children.push(k);
      }
    },
    contains(target) {
      if (target === node) return true;
      return node.children.some((c) => c.contains(target));
    },
    closest(sel) {
      const parts = sel.split(',').map((s) => s.trim());
      let cur = node;
      while (cur) {
        if (parts.some((p) => cur.matches(p))) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    matches(sel) {
      if (sel === 'a[href]') return node.tagName === 'A' && node.hasAttribute('href');
      if (sel === 'a[aria-current="page"]') return node.tagName === 'A' && node.getAttribute('aria-current') === 'page';
      if (sel === '[hidden]') return node.hasAttribute('hidden');
      if (sel === '[aria-hidden="true"]') return node.getAttribute('aria-hidden') === 'true';
      if (sel === '[data-sc-shell-header="1"]') return node.getAttribute('data-sc-shell-header') === '1';
      if (sel === '[data-sc-shell-nav-list="1"]') return node.getAttribute('data-sc-shell-nav-list') === '1';
      if (sel === '.myst-search-dialog') return node.classList.contains('myst-search-dialog');
      if (sel === '.myst-search-dialog[data-state="open"]') {
        return node.classList.contains('myst-search-dialog') && node.getAttribute('data-state') === 'open';
      }
      if (sel === '.myst-search-results') return node.classList.contains('myst-search-results');
      if (sel === 'button.myst-search-bar') return node.tagName === 'BUTTON' && node.classList.contains('myst-search-bar');
      if (sel.startsWith('#')) return node.id === sel.slice(1);
      if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
      return node.tagName === sel.toUpperCase();
    },
    querySelectorAll(sel) {
      const out = [];
      const parts = sel.split(',').map((s) => s.trim());
      const walk = (n) => {
        for (const c of n.children) {
          if (parts.some((p) => c.matches(p))) out.push(c);
          walk(c);
        }
      };
      walk(node);
      return out;
    },
    querySelector: (sel) => node.querySelectorAll(sel)[0] || null,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((f) => f !== fn));
    },
    focus() {
      doc.activeElement = node;
    },
  };
  return node;
}

function createShellHarness({ width = 820, height = 1180, scrollY = 0 } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const vvListeners = new Map();
  const rafQueue = [];
  const scrollCalls = [];

  const doc = {
    activeElement: null,
    documentElement: null,
    body: null,
    getElementById: (id) => doc.body.querySelector(`#${id}`),
    querySelector: (sel) => doc.body.querySelector(sel),
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!docListeners.has(type)) return;
      docListeners.set(type, docListeners.get(type).filter((f) => f !== fn));
    },
    dispatch(type, evt = {}) {
      for (const fn of docListeners.get(type) || []) fn(evt);
    },
  };

  doc.documentElement = createNode('html', doc);
  doc.documentElement.scrollHeight = 4000;
  doc.documentElement.clientHeight = height;
  doc.body = createNode('body', doc);

  const header = createNode('div', doc);
  header.setAttribute('data-sc-shell-header', '1');
  header.setRect({ top: 0, bottom: 70, height: 70, width });
  const searchBtn = createNode('button', doc);
  searchBtn.className = 'myst-search-bar';
  header.append(searchBtn);

  const main = createNode('main', doc);
  const h2 = createNode('h2', doc);
  h2.setRect({ top: 190, bottom: 222, width: 600, height: 32 }); // 120px below headerBottom=70
  main.append(h2);

  doc.body.append(header, main);

  const vv = {
    offsetTop: 0,
    height,
    addEventListener(type, fn) {
      if (!vvListeners.has(type)) vvListeners.set(type, []);
      vvListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!vvListeners.has(type)) return;
      vvListeners.set(type, vvListeners.get(type).filter((f) => f !== fn));
    },
    dispatch(type) {
      for (const fn of vvListeners.get(type) || []) fn({ type });
    },
    listenerCount: (type) => (vvListeners.get(type) || []).length,
  };

  const win = {
    innerWidth: width,
    innerHeight: height,
    scrollY,
    visualViewport: vv,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    getComputedStyle: () => ({ lineHeight: '24px', fontSize: '16px' }),
    requestAnimationFrame(cb) {
      const id = rafQueue.length + 1;
      rafQueue.push({ id, cb, cancelled: false });
      return id;
    },
    cancelAnimationFrame(id) {
      const entry = rafQueue.find((r) => r.id === id);
      if (entry) entry.cancelled = true;
    },
    flushRaf() {
      while (rafQueue.length > 0) {
        const entry = rafQueue.shift();
        if (!entry.cancelled) entry.cb();
      }
    },
    scrollTo(arg1, arg2) {
      const top = typeof arg1 === 'object' ? arg1.top : arg2;
      win.scrollY = top;
      scrollCalls.push(top);
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!winListeners.has(type)) return;
      winListeners.set(type, winListeners.get(type).filter((f) => f !== fn));
    },
    dispatchEvent(evt) {
      for (const fn of winListeners.get(evt.type) || []) fn(evt);
    },
  };
  doc.defaultView = win;

  return { doc, win, vv, header, searchBtn, main, h2, scrollCalls };
}

test('anchor preservation restores scroll on width rotation and ignores height-only cycles', () => {
  const { doc, win, h2, scrollCalls } = createShellHarness({ width: 820, height: 1180, scrollY: 1200 });
  const cleanup = installShellContext({ document: doc, window: win });

  // 5x height-only visualViewport / toolbar collapse cycles -> must NOT scroll
  for (let i = 0; i < 5; i += 1) {
    win.innerHeight = 1100;
    win.dispatchEvent({ type: 'resize' });
    win.flushRaf();
    win.innerHeight = 1180;
    win.dispatchEvent({ type: 'resize' });
    win.flushRaf();
  }
  assert.equal(scrollCalls.length, 0);

  // Width rotation (820 -> 1180): simulate heading jumping off-screen above header (top: -396, delta = -516px)
  win.innerWidth = 1180;
  win.innerHeight = 820;
  h2.setRect({ top: -396, bottom: -364 });
  win.dispatchEvent({ type: 'resize' });
  win.flushRaf();

  assert.equal(scrollCalls.length, 1);
  // targetY = 1200 + ((-396 - 70) - 120) = 1200 - 586 = 614
  assert.equal(scrollCalls[0], 614);

  cleanup();
});

test('user scroll and hashchange cancel pending anchor restoration', () => {
  const { doc, win, h2, scrollCalls } = createShellHarness({ width: 820, height: 1180, scrollY: 900 });
  const cleanup = installShellContext({ document: doc, window: win });

  win.innerWidth = 1180;
  h2.setRect({ top: -200, bottom: -168 });
  win.dispatchEvent({ type: 'resize' });
  // Cancel via hashchange before rAF flushes
  win.dispatchEvent({ type: 'hashchange' });
  win.flushRaf();
  assert.equal(scrollCalls.length, 0);

  // Next rotation, cancel via wheel input
  h2.setRect({ top: 190, bottom: 222 });
  win.dispatchEvent({ type: 'scroll' });
  win.innerWidth = 820;
  h2.setRect({ top: -200, bottom: -168 });
  win.dispatchEvent({ type: 'resize' });
  doc.dispatch('wheel', {});
  win.flushRaf();
  assert.equal(scrollCalls.length, 0);

  cleanup();
});

test('search visualViewport listeners attach only while open and inert excludes dialog', () => {
  const { doc, win, vv, header, searchBtn, main } = createShellHarness({ width: 375, height: 812, scrollY: 300 });
  const cleanup = installShellContext({ document: doc, window: win });

  assert.equal(vv.listenerCount('resize'), 0);
  assert.equal(vv.listenerCount('scroll'), 0);

  const portal = createNode('div', doc);
  const dialog = createNode('div', doc);
  dialog.className = 'myst-search-dialog';
  dialog.setAttribute('data-state', 'open');
  const results = createNode('div', doc);
  results.className = 'myst-search-results';
  dialog.append(results);
  portal.append(dialog);
  doc.body.append(portal);

  doc.activeElement = searchBtn;
  vv.height = 430;
  vv.offsetTop = 10;

  let overlayOpened = null;
  win.addEventListener(OVERLAY_OPEN_EVENT, (e) => { overlayOpened = e.detail?.id; });
  win.dispatchEvent({ type: 'sc:myst-search-state', detail: { open: true } });

  assert.equal(overlayOpened, 'search-dialog');
  assert.equal(vv.listenerCount('resize'), 1);
  assert.equal(vv.listenerCount('scroll'), 1);
  assert.equal(doc.documentElement.style.getPropertyValue('--sc-vv-top'), '10px');
  assert.equal(doc.documentElement.style.getPropertyValue('--sc-vv-height'), '430px');
  assert.equal(header.inert, true);
  assert.equal(main.inert, true);
  assert.equal(portal.inert, false);

  // Dismiss search -> clears inert, removes vv listeners, restores focus to trigger
  doc.activeElement = null;
  dialog.setAttribute('data-state', 'closed');
  win.dispatchEvent({ type: 'sc:myst-search-state', detail: { open: false } });
  assert.equal(vv.listenerCount('resize'), 0);
  assert.equal(vv.listenerCount('scroll'), 0);
  assert.equal(doc.documentElement.style.getPropertyValue('--sc-vv-height'), '');
  assert.equal(header.inert, false);
  assert.equal(main.inert, false);
  assert.equal(doc.activeElement, searchBtn);

  cleanup();
});

test('scrollActiveNavLinkIntoView scrolls only the rail list container', () => {
  const { doc, win } = createShellHarness({ width: 1024, height: 768, scrollY: 400 });
  const navList = createNode('div', doc);
  navList.setAttribute('data-sc-shell-nav-list', '1');
  navList.scrollHeight = 1200;
  navList.clientHeight = 500;
  navList.scrollTop = 0;
  navList.setRect({ top: 70, bottom: 570, height: 500, width: 240 });

  const link = createNode('a', doc);
  link.setAttribute('href', '/design-tokens-preview/');
  link.setAttribute('aria-current', 'page');
  link.setRect({ top: 900, bottom: 940, height: 40, width: 200 });
  navList.append(link);
  doc.body.append(navList);

  const scrolled = scrollActiveNavLinkIntoView(doc, win);
  assert.equal(scrolled, true);
  assert.ok(navList.scrollTop > 0);
  assert.equal(win.scrollY, 400);
});

test('dispatchOverlayOpen closes open MyST search cleanly', () => {
  const { doc, win } = createShellHarness();
  let closedCalled = false;
  win.__scSetMystSearchOpen = (v) => { if (!v) closedCalled = true; };
  const cleanup = installShellContext({ document: doc, window: win });

  win.dispatchEvent({ type: 'sc:myst-search-state', detail: { open: true } });
  dispatchOverlayOpen('account-dialog', null, win);
  assert.equal(closedCalled, true);

  cleanup();
});

test('rapid 10x width flips preserve initial reading anchor across mid-flip reflow scroll events', () => {
  const { doc, win, main, h2, scrollCalls } = createShellHarness({ width: 820, height: 1180, scrollY: 2373 });
  // Pre-flip anchor is h2 (top=190, headerBottom=70 -> offsetBelowHeader=120).
  // Put a competing block before h2 in DOM order that starts off-screen above viewport,
  // then slides into view during mid-flip reflow to catch any accidental anchor overwrite.
  const h2Alt = createNode('h2', doc);
  h2Alt.setRect({ top: -400, bottom: -368, width: 600, height: 32 });
  h2Alt.parentElement = main;
  main.children.unshift(h2Alt);

  const timers = [];
  win.setTimeout = (cb, ms) => {
    const id = timers.length + 1;
    timers.push({ id, cb, ms, cleared: false });
    return id;
  };
  win.clearTimeout = (id) => {
    const t = timers.find((x) => x.id === id);
    if (t) t.cleared = true;
  };

  const cleanup = installShellContext({ document: doc, window: win });

  // 10 rapid consecutive width flips with mid-flip browser reflow scroll events
  for (let i = 0; i < 10; i += 1) {
    const wide = i % 2 === 0;
    win.innerWidth = wide ? 1180 : 820;
    win.innerHeight = wide ? 820 : 1180;
    h2Alt.setRect({ top: wide ? 90 : -400, bottom: wide ? 122 : -368 });
    h2.setRect({ top: wide ? -220 : 190, bottom: wide ? -188 : 222 });
    win.dispatchEvent({ type: 'resize' });
    win.dispatchEvent({ type: 'scroll' });
  }

  // Final flip lands at wide 1180 with h2 shifted above header
  win.innerWidth = 1180;
  win.innerHeight = 820;
  h2Alt.setRect({ top: 90, bottom: 122 });
  h2.setRect({ top: -220, bottom: -188 });
  win.dispatchEvent({ type: 'resize' });
  win.dispatchEvent({ type: 'scroll' });
  win.flushRaf();

  // Must restore against original h2 (offsetBelowHeader = 120 -> actualOffset = -290 -> delta = -410)
  assert.ok(scrollCalls.length >= 1);
  assert.equal(scrollCalls[scrollCalls.length - 1], 2373 - 410);

  // Run settle timer -> transition finishes cleanly
  for (const t of timers) {
    if (!t.cleared) t.cb();
  }
  cleanup();
});

test('locks.release guards savedScrollY across post-close rAF frames against async focus scroll jump', () => {
  const { doc, win, searchBtn, scrollCalls } = createShellHarness({ width: 820, height: 1180, scrollY: 450 });
  const cleanup = installShellContext({ document: doc, window: win });

  const portal = createNode('div', doc);
  const dialog = createNode('div', doc);
  dialog.className = 'myst-search-dialog';
  dialog.setAttribute('data-state', 'open');
  portal.append(dialog);
  doc.body.append(portal);

  doc.activeElement = searchBtn;
  win.dispatchEvent({ type: 'sc:myst-search-state', detail: { open: true } });

  dialog.setAttribute('data-state', 'closed');
  win.dispatchEvent({ type: 'sc:myst-search-state', detail: { open: false } });

  // Simulate delayed Radix focus() without preventScroll jumping scrollY from 450 -> 381 before next rAF
  win.scrollY = 381;
  win.flushRaf();

  assert.equal(win.scrollY, 450);
  assert.ok(scrollCalls.includes(450));

  cleanup();
});

test('pre-resize scroll event and 250ms inter-flip gaps keep pre-flip anchor intact under 400ms settle', () => {
  const { doc, win, main, h2, scrollCalls } = createShellHarness({ width: 820, height: 1180, scrollY: 2373 });
  const h2Alt = createNode('h2', doc);
  h2Alt.setRect({ top: -400, bottom: -368, width: 600, height: 32 });
  h2Alt.parentElement = main;
  main.children.unshift(h2Alt);

  let fakeNow = 0;
  let nextTimerId = 1;
  const scheduled = [];
  win.setTimeout = (cb, ms) => {
    const t = { id: nextTimerId++, cb, runAt: fakeNow + ms, ms, cleared: false };
    scheduled.push(t);
    return t.id;
  };
  win.clearTimeout = (id) => {
    const t = scheduled.find((x) => x.id === id);
    if (t) t.cleared = true;
  };
  const advanceTimers = (deltaMs) => {
    fakeNow += deltaMs;
    for (const t of scheduled) {
      if (!t.cleared && t.runAt <= fakeNow) {
        t.cleared = true;
        t.cb();
      }
    }
  };

  const cleanup = installShellContext({ document: doc, window: win });

  // Simulate 5 flips spaced 250ms apart (exceeds old 150ms timer, within new 400ms settle)
  // AND WebKit firing `scroll` 130ms BEFORE `resize` on each flip
  for (let i = 0; i < 5; i += 1) {
    const wide = i % 2 === 0;
    win.innerWidth = wide ? 1180 : 820;
    win.innerHeight = wide ? 820 : 1180;
    h2Alt.setRect({ top: wide ? 90 : -400, bottom: wide ? 122 : -368 });
    h2.setRect({ top: wide ? -220 : 190, bottom: wide ? -188 : 222 });
    win.scrollY = wide ? 2691 : 2373;

    // 1. Pre-resize WebKit reflow scroll fires FIRST before resize!
    win.dispatchEvent({ type: 'scroll' });
    advanceTimers(130);

    // 2. Window resize fires 130ms later
    win.dispatchEvent({ type: 'resize' });
    win.flushRaf();
    advanceTimers(120); // total 250ms gap before next flip
  }

  // After the 5th flip (wide=true, 1180x820), must restore relative to original h2 (offsetBelowHeader=120)
  // Last scrollTo at wide: targetY = 2691 + ((-220 - 70) - 120) = 2691 - 410 = 2281
  assert.ok(scrollCalls.length >= 1);
  assert.equal(win.scrollY, 2281);

  // Settle timer hasn't fired yet at +120ms (< 400ms); advance past 400ms to finalize cleanly
  advanceTimers(450);
  cleanup();
});
