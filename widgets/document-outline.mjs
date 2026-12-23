function isMystSubpage(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return false;
  if (doc.documentElement?.hasAttribute?.("data-sc-overview-shell")) return false;
  return Boolean(
    (typeof window !== "undefined" && (window.__remixContext || window.__remixManifest)) ||
      doc.querySelector?.('.myst-top-nav-bar, #myst-primary-sidebar, script[src*="entry.client"]')
  );
}

function isMystHydrationReady(doc = typeof document !== "undefined" ? document : null) {
  if (!isMystSubpage(doc)) return true;
  return typeof window !== "undefined" && window.__SC_MYST_HYDRATED__ === true;
}

function waitForMystHydration(
  doc = typeof document !== "undefined" ? document : null,
  timeoutMs = 5000
) {
  if (isMystHydrationReady(doc)) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (typeof window !== "undefined") {
        window.removeEventListener("sc:myst-hydrated", finish);
      }
      resolve();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("sc:myst-hydrated", finish, { once: true });
    }
    timer = setTimeout(finish, timeoutMs);
  });
}

/** Keep MyST's document outline in sync across hydration and article changes. */
export function initDocumentOutline() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  if (!isMystHydrationReady(document)) {
    if (window.__SC_DOC_OUTLINE_PENDING__) return;
    window.__SC_DOC_OUTLINE_PENDING__ = true;
    void waitForMystHydration(document, 5000).then(() => {
      delete window.__SC_DOC_OUTLINE_PENDING__;
      initDocumentOutline();
    });
    return;
  }
  if (window.__SC_DOC_OUTLINE_INITIALIZED__) return;
  window.__SC_DOC_OUTLINE_INITIALIZED__ = true;

  const desktop = matchMedia("(min-width: 1280px)");
  const inline = matchMedia("(min-width: 1024px) and (max-width: 1279px)");
  let initializedToggle;
  let nav, article, current, focused, focusY, frame;
  let entries = [];
  let dirty = true;
  const resize = new ResizeObserver(schedule);

  function collect() {
    dirty = false;
    nav = document.querySelector("article nav.myst-outline");
    article = nav?.closest("article");
    entries = [];
    if (!nav || !article) return;
    // MyST still defaults to a margin outline at 1024px. Synchronize once
    // per layout change, leaving subsequent manual toggles alone.
    const toggle = nav.querySelector(".myst-outline-collapsible");
    if (toggle && toggle !== initializedToggle) {
      initializedToggle = toggle;
      if (inline.matches && toggle.getAttribute("aria-expanded") === "true") toggle.click();
    }
    for (const link of nav.querySelectorAll('li a[href^="#"]')) {
      const id = link.hash.slice(1);
      let heading = document.getElementById(id);
      if (!heading && id.includes("%")) {
        try { heading = document.getElementById(decodeURIComponent(id)); }
        catch { continue; }
      }
      if (heading && article.contains(heading)) entries.push({ heading, link });
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function readingSection() {
    if (!entries.length) return null;
    // Tab can move to a link or a copy button well below the reading line.
    if (focused && article?.contains(focused) && !nav?.contains(focused)) {
      const entry = entries.findLast(({ heading }) =>
        heading === focused || (heading.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (entry) return entry;
    }
    const root = document.documentElement;
    if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 1) return entries.at(-1);
    const line = (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0) + 32;
    return entries.findLast(({ heading }) => heading.getBoundingClientRect().top <= line) || entries[0];
  }

  function update() {
    frame = 0;
    if (dirty) collect();
    if (!entries.length || !nav?.isConnected) return;
    // The browser may scroll a Tab target into view before dispatching scroll.
    // Keep that focus until the reader scrolls away from its landing position.
    if (focused && focusY === null) focusY = scrollY;
    if (focused && Math.abs(scrollY - focusY) > 1) focused = null;
    const section = readingSection();
    if (!section?.link) return;
    const { link } = section;
    if (link !== current) {
      current?.removeAttribute("aria-current");
      current = link;
      current.setAttribute("aria-current", "location");
    }
    if (!desktop.matches || nav.querySelector("li a:focus-visible")) return;
    // Scroll the list only when mounted and expanded. scrollIntoView would also move the article.
    const list = link.closest(".CollapsibleContent");
    if (!list || list.getAttribute("data-state") === "closed" || list.clientHeight <= 0 || list.scrollHeight <= list.clientHeight) {
      return;
    }
    const bounds = list.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    if (bounds.height <= 0 || item.height <= 0) return;
    if (item.top < bounds.top || item.bottom > bounds.bottom + 1) {
      list.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
    }
  }

  document.addEventListener("focusin", event => {
    focused = event.target;
    focusY = null;
    if (!nav?.contains(focused)) schedule();
  });
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  inline.addEventListener?.("change", () => {
    const toggle = nav?.querySelector(".myst-outline-collapsible");
    if (toggle && desktop.matches && toggle.getAttribute("aria-expanded") === "false") toggle.click();
    initializedToggle = undefined;
    dirty = true;
    schedule();
  });
  desktop.addEventListener?.("change", () => {
    dirty = true;
    schedule();
  });
  // MyST replaces/mounts .CollapsibleContent on expand and can reuse the same article on navigation.
  new MutationObserver(records => {
    const relevant = records.some(({ target }) => {
      const el = target instanceof Element ? target : target.parentElement;
      return Boolean(el?.closest?.("article")) || !article?.isConnected;
    });
    if (!relevant) return;
    dirty = true;
    schedule();
  }).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["href", "id", "data-state"],
  });
  resize.observe(document.body);
  schedule();
}
