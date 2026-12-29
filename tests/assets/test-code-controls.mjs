/**
 * tests/assets/test-code-controls.mjs
 * Unit tests for widgets/code-controls.mjs Wrap lines & Copy controls.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  initCodeControls,
  enhanceCodeBlock,
  extractRawCodeSource,
  getInitialWrapState,
  normalizeLineEndings,
} from '../../widgets/code-controls.mjs';

function matchesSingleSelector(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  const trimmed = sel.trim();
  if (!trimmed) return false;

  if (trimmed === 'button[title*=\'Copy\']' || trimmed === 'button[title*="Copy"]') {
    return el.tagName === 'BUTTON' && (el.getAttribute('title') || '').includes('Copy');
  }
  if (trimmed === 'button[aria-label*=\'Copy\']' || trimmed === 'button[aria-label*="Copy"]') {
    return el.tagName === 'BUTTON' && (el.getAttribute('aria-label') || '').includes('Copy');
  }
  if (trimmed === '[data-sc-code-viewport="1"]') {
    return el.getAttribute('data-sc-code-viewport') === '1';
  }
  if (trimmed === '.myst-code-toolbar .sc-code-wrap-btn') {
    return el.classList.contains('sc-code-wrap-btn') && Boolean(el.parentElement?.closest?.('.myst-code-toolbar'));
  }
  const tagClassMatch = /^([a-zA-Z0-9_-]+)\.([a-zA-Z0-9_-]+)$/.exec(trimmed);
  if (tagClassMatch) {
    return el.tagName === tagClassMatch[1].toUpperCase() && el.classList.contains(tagClassMatch[2]);
  }
  if (trimmed.startsWith('.')) {
    return el.classList.contains(trimmed.slice(1));
  }
  return el.tagName === trimmed.toUpperCase();
}

function createMockTextNode(text, doc) {
  return {
    nodeType: 3,
    ownerDocument: doc,
    parentElement: null,
    nodeValue: String(text),
    textContent: String(text),
  };
}

function createMockElement(tagName, doc) {
  const listeners = new Map();
  const attrs = new Map();
  const classSet = new Set();
  const styleProps = new Map();

  const el = {
    nodeType: 1,
    tagName: String(tagName).toUpperCase(),
    ownerDocument: doc,
    parentElement: null,
    childNodes: [],
    isConnected: true,
    style: {
      setProperty: (k, v) => styleProps.set(k, String(v)),
      getPropertyValue: (k) => styleProps.get(k) || '',
      set whiteSpace(v) { styleProps.set('white-space', String(v)); },
      get whiteSpace() { return styleProps.get('white-space') || ''; },
      set overflowWrap(v) { styleProps.set('overflow-wrap', String(v)); },
      get overflowWrap() { return styleProps.get('overflow-wrap') || ''; },
      set wordBreak(v) { styleProps.set('word-break', String(v)); },
      get wordBreak() { return styleProps.get('word-break') || ''; },
    },
    get children() {
      return el.childNodes.filter((n) => n.nodeType === 1);
    },
    get className() {
      return Array.from(classSet).join(' ');
    },
    set className(val) {
      classSet.clear();
      for (const tok of String(val || '').split(/\s+/).filter(Boolean)) {
        classSet.add(tok);
      }
      attrs.set('class', el.className);
    },
    classList: {
      add: (...tokens) => {
        tokens.forEach((t) => classSet.add(t));
        attrs.set('class', el.className);
      },
      remove: (...tokens) => {
        tokens.forEach((t) => classSet.delete(t));
        attrs.set('class', el.className);
      },
      contains: (t) => classSet.has(t),
    },
    get textContent() {
      return el.childNodes.map((n) => n.textContent).join('');
    },
    set textContent(val) {
      el.childNodes = val === '' ? [] : [createMockTextNode(val, doc)];
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'class') el.className = String(v);
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    hasAttribute(k) {
      return attrs.has(k);
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    appendChild(child) {
      if (child.parentElement) {
        const idx = child.parentElement.childNodes.indexOf(child);
        if (idx >= 0) child.parentElement.childNodes.splice(idx, 1);
      }
      child.parentElement = el;
      el.childNodes.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) {
        el.appendChild(typeof n === 'string' ? createMockTextNode(n, doc) : n);
      }
    },
    insertBefore(newChild, refChild) {
      if (!refChild) return el.appendChild(newChild);
      if (newChild.parentElement) {
        const oldIdx = newChild.parentElement.childNodes.indexOf(newChild);
        if (oldIdx >= 0) newChild.parentElement.childNodes.splice(oldIdx, 1);
      }
      const idx = el.childNodes.indexOf(refChild);
      if (idx === -1) return el.appendChild(newChild);
      newChild.parentElement = el;
      el.childNodes.splice(idx, 0, newChild);
      return newChild;
    },
    remove() {
      if (el.parentElement) {
        const idx = el.parentElement.childNodes.indexOf(el);
        if (idx >= 0) el.parentElement.childNodes.splice(idx, 1);
        el.parentElement = null;
      }
    },
    contains(target) {
      if (target === el) return true;
      return el.children.some((c) => c.contains(target));
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((f) => f !== fn));
    },
    async click() {
      for (const fn of listeners.get('click') || []) {
        await fn({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      }
    },
    closest(sel) {
      if (el.matches(sel)) return el;
      return el.parentElement ? el.parentElement.closest(sel) : null;
    },
    matches(sel) {
      return sel.split(',').some((part) => matchesSingleSelector(el, part));
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] || null;
    },
  };
  return el;
}

function createCodeHarness({ width = 1024, filename = '', codeBuilder = null } = {}) {
  const winListeners = new Map();
  const clipboardWrites = [];
  const observerInstances = [];

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.target = null;
      this.disconnected = false;
      observerInstances.push(this);
    }
    observe(target) {
      this.target = target;
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger(records) {
      if (!this.disconnected) this.cb(records);
    }
  }

  const doc = {
    nodeType: 9,
    documentElement: null,
    body: null,
    createElement(tag) {
      return createMockElement(tag, doc);
    },
    createTextNode(text) {
      return createMockTextNode(text, doc);
    },
    querySelector(sel) {
      return doc.body.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.body.querySelectorAll(sel);
    },
  };

  doc.documentElement = createMockElement('html', doc);
  doc.body = createMockElement('body', doc);

  const main = createMockElement('main', doc);
  const article = createMockElement('article', doc);
  const block = createMockElement('div', doc);
  block.className = 'relative myst-code group not-prose';

  if (filename) {
    const fnBar = createMockElement('div', doc);
    fnBar.className = 'flex flex-row pl-2 bg-myst-bg-secondary border-b border-myst-border';
    const fnTitle = createMockElement('div', doc);
    fnTitle.className = 'self-center p-2 text-sm leading-3 myst-code-filename-title';
    fnTitle.textContent = filename;
    fnBar.appendChild(fnTitle);
    block.appendChild(fnBar);
  }

  const body = createMockElement('div', doc);
  body.className = 'block overflow-auto p-3 myst-code-body hljs';
  const pre = createMockElement('pre', doc);
  const code = createMockElement('code', doc);
  code.className = 'language-xml';
  code.style.whiteSpace = 'pre';

  if (codeBuilder) {
    codeBuilder({ doc, pre, code, createEl: (t) => createMockElement(t, doc), createText: (s) => createMockTextNode(s, doc) });
  } else {
    code.textContent = '<video controls>\r\n  <source src="https://example.com/very-long-url-path/flower.mp4">\r\n</video>';
  }

  pre.appendChild(code);
  body.appendChild(pre);

  const legacyCopy = createMockElement('button', doc);
  legacyCopy.className = 'absolute right-1 myst-code-copy-icon top-1';
  legacyCopy.setAttribute('title', 'Copy to Clipboard');
  legacyCopy.setAttribute('aria-label', 'Copy code to clipboard');

  block.append(body, legacyCopy);
  article.appendChild(block);
  main.appendChild(article);
  doc.body.appendChild(main);

  const win = {
    innerWidth: width,
    document: doc,
    CustomEvent: MockCustomEvent,
    MutationObserver: MockMutationObserver,
    navigator: {
      clipboard: {
        async writeText(text) {
          clipboardWrites.push(text);
        },
      },
    },
    requestAnimationFrame(cb) {
      cb();
      return 1;
    },
    cancelAnimationFrame() {},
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

  return { doc, win, main, article, block, body, pre, code, clipboardWrites, observerInstances };
}

test('initial wrap state honors <640px vs >=640px breakpoint and preserves filename', () => {
  const mobile = createCodeHarness({ width: 375, filename: 'video.html' });
  assert.equal(getInitialWrapState(mobile.win), true);
  const cleanupMobile = initCodeControls(mobile.doc);

  assert.equal(mobile.block.getAttribute('data-sc-code-wrap'), '1');
  assert.equal(mobile.body.getAttribute('data-sc-code-viewport'), '1');
  const wrapBtnM = mobile.block.querySelector('.sc-code-wrap-btn');
  assert.equal(wrapBtnM.getAttribute('aria-pressed'), 'true');
  assert.equal(wrapBtnM.textContent, 'Wrap lines');
  assert.equal(mobile.block.querySelector('.myst-code-filename-title')?.textContent, 'video.html');
  cleanupMobile();

  const desktop = createCodeHarness({ width: 1024, filename: 'video.html' });
  assert.equal(getInitialWrapState(desktop.win), false);
  const cleanupDesktop = initCodeControls(desktop.doc);

  assert.equal(desktop.block.getAttribute('data-sc-code-wrap'), '0');
  const wrapBtnD = desktop.block.querySelector('.sc-code-wrap-btn');
  assert.equal(wrapBtnD.getAttribute('aria-pressed'), 'false');
  cleanupDesktop();
});

test('toolbar sits outside scrolling viewport and removes duplicate MyST copy button', () => {
  const { doc, block, body } = createCodeHarness({ width: 1024 });
  const cleanup = initCodeControls(doc);

  const toolbar = block.querySelector('.myst-code-toolbar');
  assert.ok(toolbar, 'toolbar must exist');
  assert.equal(body.contains(toolbar), false, 'toolbar must sit outside [data-sc-code-viewport="1"]');
  assert.equal(block.querySelector('.myst-code-copy-icon'), null, 'legacy MyST copy icon must be removed');

  const copyBtns = block.querySelectorAll('button.sc-code-copy-btn');
  assert.equal(copyBtns.length, 1);
  assert.equal(toolbar.contains(copyBtns[0]), true);
  assert.equal(block.querySelectorAll('button').length, 2, 'only Wrap lines and Copy buttons should exist');

  cleanup();
});

test('Wrap lines toggle updates attributes, dispatches sc:code-wrap-change, and resists resize overwrite', async () => {
  const { doc, win, block } = createCodeHarness({ width: 1024 });
  const events = [];
  win.addEventListener('sc:code-wrap-change', (e) => events.push(e.detail));

  const cleanup = initCodeControls(doc);
  const wrapBtn = block.querySelector('.sc-code-wrap-btn');

  // Resize before user toggle updates wrap automatically
  win.innerWidth = 500;
  win.dispatchEvent({ type: 'resize' });
  assert.equal(block.getAttribute('data-sc-code-wrap'), '1');
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'true');

  // User clicks Wrap lines -> turns OFF and locks user preference
  await wrapBtn.click();
  assert.equal(block.getAttribute('data-sc-code-wrap'), '0');
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(block.getAttribute('data-sc-code-wrap-user'), '1');
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], { block, wrapped: false });

  // Resize back across 640px must NOT overwrite explicit user toggle
  win.innerWidth = 375;
  win.dispatchEvent({ type: 'resize' });
  assert.equal(block.getAttribute('data-sc-code-wrap'), '0');
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'false');

  // Second click turns wrap ON again
  await wrapBtn.click();
  assert.equal(block.getAttribute('data-sc-code-wrap'), '1');
  assert.equal(wrapBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(events.length, 2);
  assert.deepEqual(events[1], { block, wrapped: true });

  cleanup();
});

test('Copy excludes line numbers, wrap breaks, and toolbar text while normalizing line endings', async () => {
  const { doc, block, code, clipboardWrites } = createCodeHarness({
    width: 375,
    codeBuilder: ({ code: codeEl, createEl, createText }) => {
      const line1 = createEl('span');
      line1.setAttribute('data-line-number', '1');
      const ln1 = createEl('span');
      ln1.className = 'comment linenumber react-syntax-highlighter-line-number';
      ln1.textContent = '1';
      line1.append(ln1, createText('const a = 1;\r\n'));

      const line2 = createEl('span');
      line2.setAttribute('data-line-number', '2');
      const ln2 = createEl('span');
      ln2.setAttribute('data-sc-line-number', '2');
      ln2.textContent = '2';
      const wbr = createEl('wbr');
      const wrapBreak = createEl('span');
      wrapBreak.setAttribute('data-sc-wrap-break', '1');
      wrapBreak.textContent = '\n';
      line2.append(ln2, createText('const b = '), wbr, wrapBreak, createText('"ok";\r'));

      codeEl.append(line1, line2);
    },
  });

  const cleanup = initCodeControls(doc);
  const copyBtn = block.querySelector('.sc-code-copy-btn');
  const wrapBtn = block.querySelector('.sc-code-wrap-btn');

  // Wrap is initially ON at 375px
  assert.equal(block.getAttribute('data-sc-code-wrap'), '1');
  await copyBtn.click();
  assert.equal(clipboardWrites.length, 1);
  assert.equal(clipboardWrites[0], 'const a = 1;\nconst b = "ok";\n');
  assert.equal(copyBtn.getAttribute('data-copied'), '1');
  assert.equal(copyBtn.getAttribute('aria-label'), 'Copied');
  assert.equal(copyBtn.textContent, 'Copy', 'visible button text stays fixed-width');

  // Toggle Wrap OFF and verify Copy still matches exact source
  await wrapBtn.click();
  assert.equal(block.getAttribute('data-sc-code-wrap'), '0');
  await copyBtn.click();
  assert.equal(clipboardWrites.length, 2);
  assert.equal(clipboardWrites[1], 'const a = 1;\nconst b = "ok";\n');
  assert.equal(extractRawCodeSource(block), 'const a = 1;\nconst b = "ok";\n');
  assert.equal(normalizeLineEndings('a\r\nb\rc\n'), 'a\nb\nc\n');
  assert.equal(code.getAttribute('data-sc-raw-source'), 'const a = 1;\nconst b = "ok";\n');

  cleanup();
});

test('initCodeControls is idempotent and recovers controls after React rehydration mutations', async () => {
  const { doc, win, block, body, observerInstances } = createCodeHarness({ width: 1024 });
  const events = [];
  win.addEventListener('sc:code-wrap-change', (e) => events.push(e.detail));

  const cleanup1 = initCodeControls(doc);
  const cleanup2 = initCodeControls(doc);
  assert.equal(cleanup1, cleanup2);
  assert.equal(block.querySelectorAll('.myst-code-toolbar').length, 1);

  const wrapBtn = block.querySelector('.sc-code-wrap-btn');
  await wrapBtn.click();
  assert.equal(events.length, 1, 'duplicate init must not attach duplicate click listeners');

  // Simulate React rehydration wiping toolbar & re-inserting .myst-code-copy-icon
  block.querySelector('.myst-code-toolbar').remove();
  const rehydratedCopy = doc.createElement('button');
  rehydratedCopy.className = 'myst-code-copy-icon';
  block.appendChild(rehydratedCopy);
  assert.equal(observerInstances.length, 1);

  observerInstances[0].trigger([
    { type: 'childList', target: block, addedNodes: [rehydratedCopy], removedNodes: [] },
  ]);

  assert.equal(block.querySelectorAll('.myst-code-toolbar').length, 1, 'toolbar recovered after rehydration');
  assert.equal(block.querySelector('.myst-code-copy-icon'), null, 'rehydrated copy icon cleaned up');
  assert.equal(body.getAttribute('data-sc-code-viewport'), '1');

  cleanup1();
  assert.equal(observerInstances[0].disconnected, true);
});

test('adopts pre-rendered M4 .myst-code-toolbar without duplicating buttons or toolbars', async () => {
  const { doc, win, block, body, clipboardWrites } = createCodeHarness({ width: 1024 });
  // Replace legacy copy button with a pre-rendered toolbar (matching M4 CodeBlock os JSX)
  block.querySelector('.myst-code-copy-icon')?.remove();
  const existingToolbar = doc.createElement('div');
  existingToolbar.className = 'myst-code-toolbar';
  const existingWrap = doc.createElement('button');
  existingWrap.type = 'button';
  existingWrap.className = 'sc-code-wrap-btn';
  existingWrap.textContent = 'Wrap lines';
  const existingCopy = doc.createElement('button');
  existingCopy.type = 'button';
  existingCopy.className = 'sc-code-copy-btn';
  existingCopy.textContent = 'Copy';
  existingToolbar.append(existingWrap, existingCopy);
  block.insertBefore(existingToolbar, body);

  const cleanup = initCodeControls(doc);
  assert.equal(block.querySelectorAll('.myst-code-toolbar').length, 1);
  assert.equal(block.querySelectorAll('button').length, 2);
  assert.equal(existingToolbar.getAttribute('data-sc-code-toolbar'), '1');
  assert.equal(existingWrap.getAttribute('aria-pressed'), 'false');

  await existingWrap.click();
  assert.equal(block.getAttribute('data-sc-code-wrap'), '1');
  assert.equal(existingWrap.getAttribute('aria-pressed'), 'true');

  await existingCopy.click();
  assert.equal(clipboardWrites.length, 1);
  assert.equal(clipboardWrites[0], '<video controls>\n  <source src="https://example.com/very-long-url-path/flower.mp4">\n</video>');

  cleanup();
});
