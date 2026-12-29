/**
 * SoftCloud Documentation Hub — Code Block Wrap & Copy Controls (M4)
 *
 * Enhances MyST `.myst-code` blocks so `Wrap lines` and `Copy` controls live
 * in `.myst-code-toolbar` outside the horizontally scrolling
 * `[data-sc-code-viewport="1"]` element (`.myst-code-body`).
 *
 * Works both pre- and post-React hydration and observes `<main>` / `<article>`
 * mutations so React rehydration never leaves duplicate copy buttons or
 * missing toolbars.
 */

const MOBILE_WRAP_BREAKPOINT = 640;
const COPIED_STATUS_MS = 1800;

const WRAP_LABEL = "Wrap lines";
const COPY_LABEL = "Copy";
const COPY_ARIA_LABEL = "Copy code";
const COPIED_ARIA_LABEL = "Copied";

const controllerStates = new WeakMap();
const boundButtons = new WeakSet();
const copyTimers = new WeakMap();

const IGNORED_COPY_CLASSES = [
  "myst-code-toolbar",
  "myst-code-copy-icon",
  "sc-code-wrap-btn",
  "sc-code-copy-btn",
  "linenumber",
  "react-syntax-highlighter-line-number",
  "hljs-ln-numbers",
  "line-numbers-rows",
];

function getDocumentForRoot(root) {
  if (!root) return typeof document !== "undefined" ? document : null;
  if (root.nodeType === 9 || (typeof root.createElement === "function" && root.documentElement)) {
    return root;
  }
  return root.ownerDocument || (typeof document !== "undefined" ? document : null);
}

function getWindowForDoc(doc) {
  return doc?.defaultView || (typeof window !== "undefined" ? window : null);
}

function hasClass(el, token) {
  if (!el) return false;
  if (el.classList && typeof el.classList.contains === "function") {
    return el.classList.contains(token);
  }
  return String(el.className || "").split(/\s+/).includes(token);
}

function isIgnoredCopyNode(node) {
  if (!node) return false;
  const tag = String(node.tagName || "").toUpperCase();
  if (tag === "BUTTON" || tag === "WBR") return true;
  if (node.getAttribute?.("data-sc-code-toolbar") === "1") return true;
  if (node.getAttribute?.("data-sc-line-number") != null) return true;
  if (node.getAttribute?.("data-sc-wrap-break") != null) return true;
  for (const cls of IGNORED_COPY_CLASSES) {
    if (hasClass(node, cls)) return true;
  }
  return false;
}

export function normalizeLineEndings(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n");
}

function collectRawText(node, chunks) {
  if (!node) return;
  if (node.nodeType === 3) {
    chunks.push(node.nodeValue ?? node.textContent ?? "");
    return;
  }
  if (node.nodeType != null && node.nodeType !== 1 && node.nodeType !== 11) {
    return;
  }
  if (isIgnoredCopyNode(node)) {
    return;
  }
  const childNodes = node.childNodes;
  if (childNodes && typeof childNodes.length === "number" && childNodes.length > 0) {
    for (const child of Array.from(childNodes)) {
      collectRawText(child, chunks);
    }
    return;
  }
  const children = node.children;
  if (children && typeof children.length === "number" && children.length > 0) {
    for (const child of Array.from(children)) {
      collectRawText(child, chunks);
    }
    return;
  }
  if (typeof node.textContent === "string" && node.textContent.length > 0) {
    chunks.push(node.textContent);
  }
}

export function extractRawCodeSource(block, viewport) {
  const scope = viewport || block?.querySelector?.(".myst-code-body") || block;
  if (!scope) return "";

  const codeCandidates = Array.from(scope.querySelectorAll?.("code") || []).filter((el) => {
    if (isIgnoredCopyNode(el)) return false;
    const styleStr = String(el.getAttribute?.("style") || "").toLowerCase();
    if (styleStr.includes("float:left") && el.getAttribute?.("aria-hidden") === "true") return false;
    return true;
  });

  const codeEl = codeCandidates[0] || null;
  if (codeEl) {
    const cached = codeEl.getAttribute?.("data-sc-raw-source");
    if (typeof cached === "string" && codeEl.hasAttribute?.("data-sc-raw-source")) {
      return normalizeLineEndings(cached);
    }
  }

  const target = codeEl || scope.querySelector?.("pre") || scope;
  const chunks = [];
  collectRawText(target, chunks);
  const raw = normalizeLineEndings(chunks.join(""));

  if (codeEl) {
    codeEl.setAttribute?.("data-sc-raw-source", raw);
  }
  return raw;
}

export function getInitialWrapState(win = typeof window !== "undefined" ? window : null) {
  if (!win) return false;
  if (typeof win.innerWidth === "number" && win.innerWidth > 0) {
    return win.innerWidth < MOBILE_WRAP_BREAKPOINT;
  }
  if (typeof win.matchMedia === "function") {
    return Boolean(win.matchMedia(`(max-width: ${MOBILE_WRAP_BREAKPOINT - 0.02}px)`).matches);
  }
  const clientWidth = win.document?.documentElement?.clientWidth;
  if (typeof clientWidth === "number" && clientWidth > 0) {
    return clientWidth < MOBILE_WRAP_BREAKPOINT;
  }
  return false;
}

function findViewport(block) {
  if (!block) return null;
  return (
    block.querySelector?.('[data-sc-code-viewport="1"]') ||
    block.querySelector?.(".myst-code-body") ||
    block.querySelector?.("pre") ||
    null
  );
}

function findDirectToolbar(block, viewport) {
  const candidates = Array.from(block.querySelectorAll?.(".myst-code-toolbar") || []);
  for (const el of candidates) {
    if (!viewport || !viewport.contains?.(el)) return el;
  }
  return candidates[0] || null;
}

function syncCodeWrapStyles(block, viewport, wrapped) {
  const scope = viewport || block;
  if (!scope) return;
  const targets = [
    ...(scope.querySelectorAll?.("pre") || []),
    ...(scope.querySelectorAll?.("code") || []),
  ];
  for (const el of targets) {
    if (isIgnoredCopyNode(el)) continue;
    if (el.style) {
      if (typeof el.style.setProperty === "function") {
        el.style.setProperty("white-space", wrapped ? "pre-wrap" : "pre", "important");
        el.style.setProperty("overflow-wrap", wrapped ? "anywhere" : "normal");
        el.style.setProperty("word-break", "normal");
      } else {
        el.style.whiteSpace = wrapped ? "pre-wrap" : "pre";
        el.style.overflowWrap = wrapped ? "anywhere" : "normal";
        el.style.wordBreak = "normal";
      }
    }
  }
}

function applyWrapState(block, wrapBtn, viewport, wrapped) {
  const val = wrapped ? "1" : "0";
  if (block.getAttribute?.("data-sc-code-wrap") !== val) {
    block.setAttribute?.("data-sc-code-wrap", val);
  }
  if (wrapBtn) {
    const pressed = wrapped ? "true" : "false";
    if (wrapBtn.getAttribute?.("aria-pressed") !== pressed) {
      wrapBtn.setAttribute?.("aria-pressed", pressed);
    }
  }
  syncCodeWrapStyles(block, viewport, wrapped);
}

function dispatchWrapChange(win, block, wrapped) {
  if (!win || typeof win.dispatchEvent !== "function") return;
  const detail = { block, wrapped };
  let event;
  if (typeof win.CustomEvent === "function") {
    event = new win.CustomEvent("sc:code-wrap-change", { detail });
  } else if (typeof CustomEvent === "function") {
    event = new CustomEvent("sc:code-wrap-change", { detail });
  } else {
    event = { type: "sc:code-wrap-change", detail };
  }
  win.dispatchEvent(event);
}

async function writeToClipboard(text, doc, win) {
  const clipboard = win?.navigator?.clipboard || (typeof navigator !== "undefined" ? navigator.clipboard : null);
  if (clipboard && typeof clipboard.writeText === "function") {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }
  if (!doc?.createElement || !doc.body?.appendChild || typeof doc.execCommand !== "function") {
    return false;
  }
  const textarea = doc.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute?.("readonly", "");
  if (textarea.style?.setProperty) {
    textarea.style.setProperty("position", "fixed");
    textarea.style.setProperty("opacity", "0");
    textarea.style.setProperty("pointer-events", "none");
  }
  doc.body.appendChild(textarea);
  try {
    textarea.select?.();
    return Boolean(doc.execCommand("copy"));
  } catch {
    return false;
  } finally {
    textarea.remove?.();
  }
}

function setCopiedStatus(copyBtn, win) {
  const prevTimer = copyTimers.get(copyBtn);
  if (prevTimer) {
    (win?.clearTimeout || clearTimeout)(prevTimer);
  }
  copyBtn.setAttribute?.("data-copied", "1");
  copyBtn.setAttribute?.("aria-label", COPIED_ARIA_LABEL);
  copyBtn.setAttribute?.("title", COPIED_ARIA_LABEL);

  const timer = (win?.setTimeout || setTimeout)(() => {
    copyTimers.delete(copyBtn);
    copyBtn.removeAttribute?.("data-copied");
    copyBtn.setAttribute?.("aria-label", COPY_ARIA_LABEL);
    copyBtn.setAttribute?.("title", COPY_ARIA_LABEL);
  }, COPIED_STATUS_MS);
  copyTimers.set(copyBtn, timer);
}

function removeDuplicateCopyIcons(block, toolbar) {
  const candidates = Array.from(
    block.querySelectorAll?.(
      ".myst-code-copy-icon, button[title*='Copy'], button[aria-label*='Copy']"
    ) || []
  );
  for (const btn of candidates) {
    if (toolbar && toolbar.contains?.(btn)) continue;
    if (hasClass(btn, "sc-code-copy-btn")) continue;
    btn.remove?.();
  }
}

export function enhanceCodeBlock(block, options = {}) {
  if (!block) return null;
  const doc = options.document || getDocumentForRoot(block);
  const win = options.window || getWindowForDoc(doc);
  if (!doc) return null;

  const viewport = findViewport(block);
  if (!viewport) return null;

  if (viewport.getAttribute?.("data-sc-code-viewport") !== "1") {
    viewport.setAttribute?.("data-sc-code-viewport", "1");
  }

  // Extract and cache raw source before adding or modifying controls.
  extractRawCodeSource(block, viewport);

  let toolbar = findDirectToolbar(block, viewport);
  const hadPreRenderedToolbar = Boolean(toolbar);
  if (!toolbar) {
    toolbar = doc.createElement("div");
    toolbar.className = "myst-code-toolbar";
    toolbar.setAttribute?.("data-sc-code-toolbar", "1");
    if (typeof block.insertBefore === "function" && viewport.parentElement === block) {
      block.insertBefore(toolbar, viewport);
    } else if (typeof block.appendChild === "function") {
      block.appendChild(toolbar);
    }
  } else {
    if (toolbar.getAttribute?.("data-sc-code-toolbar") !== "1") {
      toolbar.setAttribute?.("data-sc-code-toolbar", "1");
    }
    if (
      viewport.contains?.(toolbar) &&
      typeof block.insertBefore === "function" &&
      viewport.parentElement === block
    ) {
      block.insertBefore(toolbar, viewport);
    }
  }

  removeDuplicateCopyIcons(block, toolbar);

  let wrapBtn = toolbar.querySelector?.(".sc-code-wrap-btn") || null;
  if (!wrapBtn) {
    wrapBtn = doc.createElement("button");
    wrapBtn.type = "button";
    wrapBtn.setAttribute?.("type", "button");
    wrapBtn.className = "sc-code-wrap-btn";
    wrapBtn.textContent = WRAP_LABEL;
    toolbar.appendChild(wrapBtn);
  } else if (!wrapBtn.textContent?.trim()) {
    wrapBtn.textContent = WRAP_LABEL;
  }

  let copyBtn = toolbar.querySelector?.(".sc-code-copy-btn") || null;
  if (!copyBtn) {
    copyBtn = doc.createElement("button");
    copyBtn.type = "button";
    copyBtn.setAttribute?.("type", "button");
    copyBtn.className = "sc-code-copy-btn";
    copyBtn.setAttribute?.("aria-label", COPY_ARIA_LABEL);
    copyBtn.setAttribute?.("title", COPY_ARIA_LABEL);
    copyBtn.textContent = COPY_LABEL;
    toolbar.appendChild(copyBtn);
  } else {
    if (!copyBtn.getAttribute?.("aria-label")) {
      copyBtn.setAttribute?.("aria-label", COPY_ARIA_LABEL);
    }
    if (!copyBtn.textContent?.trim()) {
      copyBtn.textContent = COPY_LABEL;
    }
  }

  const userOverridden = block.getAttribute?.("data-sc-code-wrap-user") === "1";
  const initialWrap = userOverridden
    ? block.getAttribute?.("data-sc-code-wrap") === "1"
    : getInitialWrapState(win);
  if (hadPreRenderedToolbar && !userOverridden && typeof win?.requestAnimationFrame === "function") {
    win.requestAnimationFrame(() => {
      if (block.getAttribute?.("data-sc-code-wrap-user") === "1") return;
      const nextWrap = getInitialWrapState(win);
      const nextWrapBtn = toolbar?.querySelector?.(".sc-code-wrap-btn") || wrapBtn;
      applyWrapState(block, nextWrapBtn, viewport, nextWrap);
    });
  } else {
    applyWrapState(block, wrapBtn, viewport, initialWrap);
  }

  if (!boundButtons.has(wrapBtn)) {
    boundButtons.add(wrapBtn);
    wrapBtn.addEventListener("click", () => {
      const nextWrapped = block.getAttribute?.("data-sc-code-wrap") !== "1";
      block.setAttribute?.("data-sc-code-wrap-user", "1");
      applyWrapState(block, wrapBtn, viewport, nextWrapped);
      dispatchWrapChange(win, block, nextWrapped);
    });
  }

  if (!boundButtons.has(copyBtn)) {
    boundButtons.add(copyBtn);
    copyBtn.addEventListener("click", async () => {
      const source = extractRawCodeSource(block, viewport);
      await writeToClipboard(source, doc, win);
      setCopiedStatus(copyBtn, win);
    });
  }

  return { block, toolbar, viewport, wrapBtn, copyBtn };
}

function scanCodeBlocks(root, doc, win) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  const blocks = Array.from(root.querySelectorAll(".myst-code"));
  if (root !== doc && hasClass(root, "myst-code")) {
    blocks.unshift(root);
  }
  for (const block of blocks) {
    enhanceCodeBlock(block, { document: doc, window: win });
  }
}

function needsRescan(block) {
  const viewport = findViewport(block);
  if (!viewport) return false;
  if (viewport.getAttribute?.("data-sc-code-viewport") !== "1") return true;
  const toolbar = findDirectToolbar(block, viewport);
  if (!toolbar) return true;
  if (!toolbar.querySelector?.(".sc-code-wrap-btn")) return true;
  if (!toolbar.querySelector?.(".sc-code-copy-btn")) return true;
  if (block.querySelector?.(".myst-code-copy-icon")) return true;
  const codeEl = viewport.querySelector?.("code");
  if (codeEl && !codeEl.hasAttribute?.("data-sc-raw-source")) return true;
  return false;
}

export function initCodeControls(root = typeof document !== "undefined" ? document : null) {
  const doc = getDocumentForRoot(root);
  const win = getWindowForDoc(doc);
  if (!doc || !root) return () => {};

  const existing = win ? controllerStates.get(win) : null;
  if (existing) {
    existing.rescan(root);
    return existing.cleanup;
  }

  let isEnhancing = false;
  let scheduledFrame = 0;

  function runScan(scanRoot = root) {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      scanCodeBlocks(scanRoot, doc, win);
    } finally {
      isEnhancing = false;
    }
  }

  function scheduleRescan() {
    if (isEnhancing || scheduledFrame) return;
    const raf = win?.requestAnimationFrame || ((cb) => (win?.setTimeout || setTimeout)(cb, 0));
    scheduledFrame = raf(() => {
      scheduledFrame = 0;
      const scope = doc.querySelector?.("main") || doc.querySelector?.("article") || doc.body || root;
      const blocks = Array.from(scope?.querySelectorAll?.(".myst-code") || []);
      if (blocks.some(needsRescan)) {
        runScan(scope);
      }
    });
  }

  function handleResize() {
    const wrapped = getInitialWrapState(win);
    const scope = doc.querySelector?.("main") || doc.querySelector?.("article") || doc.body || root;
    const blocks = Array.from(scope?.querySelectorAll?.(".myst-code") || []);
    for (const block of blocks) {
      if (block.getAttribute?.("data-sc-code-wrap-user") === "1") continue;
      const viewport = findViewport(block);
      const wrapBtn = block.querySelector?.(".myst-code-toolbar .sc-code-wrap-btn") || null;
      applyWrapState(block, wrapBtn, viewport, wrapped);
    }
  }

  runScan(root);

  win?.addEventListener?.("resize", handleResize);
  win?.addEventListener?.("orientationchange", handleResize);

  let observer = null;
  const ObserverCtor = win?.MutationObserver || (typeof MutationObserver === "function" ? MutationObserver : null);
  const observeTarget =
    (root !== doc && root.nodeType === 1 ? root : null) ||
    doc.body ||
    doc.querySelector?.("main") ||
    doc.querySelector?.("article") ||
    doc.documentElement;

  if (ObserverCtor && observeTarget) {
    observer = new ObserverCtor((records) => {
      if (isEnhancing) return;
      const relevant = records.some((rec) => {
        if (rec.type !== "childList") return false;
        const target = rec.target;
        if (target?.closest?.(".myst-code") || target?.querySelector?.(".myst-code")) {
          return true;
        }
        for (const node of [...(rec.addedNodes || []), ...(rec.removedNodes || [])]) {
          const tag = String(node?.tagName || "").toUpperCase();
          if (
            tag === "MAIN" ||
            tag === "ARTICLE" ||
            hasClass(node, "myst-code") ||
            hasClass(node, "myst-code-toolbar") ||
            hasClass(node, "myst-code-copy-icon") ||
            node?.querySelector?.(".myst-code, .myst-code-copy-icon")
          ) {
            return true;
          }
        }
        return false;
      });
      if (relevant) {
        scheduleRescan();
      }
    });
    observer.observe(observeTarget, { childList: true, subtree: true });
  }

  function cleanup() {
    if (scheduledFrame) {
      const caf = win?.cancelAnimationFrame || clearTimeout;
      caf(scheduledFrame);
      scheduledFrame = 0;
    }
    observer?.disconnect?.();
    win?.removeEventListener?.("resize", handleResize);
    win?.removeEventListener?.("orientationchange", handleResize);
    if (win) controllerStates.delete(win);
  }

  if (win) {
    controllerStates.set(win, {
      rescan: (nextRoot) => runScan(nextRoot || root),
      cleanup,
    });
  }

  return cleanup;
}
