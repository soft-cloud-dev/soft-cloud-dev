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

const IGNORED_REGION_SELECTOR =
  "#myst-primary-sidebar, #sc-canonical-sidebar, header, .myst-top-nav, .myst-top-nav-bar, #softcloud-account-menu-root, #softcloud-lang-switcher-root, dialog, [role=\"dialog\"], [popover]";

const INTERACTIVE_ARTICLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable=""], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

function isIgnoredRegionElement(el) {
  return Boolean(el && typeof el.closest === "function" && el.closest(IGNORED_REGION_SELECTOR));
}

function findInteractiveArticleTarget(target, article, nav) {
  const el = target instanceof Element ? target : target?.parentElement;
  if (!el || !article || !article.contains(el)) return null;
  if (nav && nav.contains(el)) return null;
  if (isIgnoredRegionElement(el)) return null;
  const interactive = el.closest(INTERACTIVE_ARTICLE_SELECTOR);
  if (!interactive || !article.contains(interactive) || (nav && nav.contains(interactive))) {
    return null;
  }
  return interactive;
}

function findHeadingById(rawId, article) {
  if (!rawId || !article) return null;
  let heading = document.getElementById(rawId);
  if (!heading && rawId.includes("%")) {
    try {
      heading = document.getElementById(decodeURIComponent(rawId));
    } catch {
      return null;
    }
  }
  return heading && article.contains(heading) ? heading : null;
}

function nodeTouchesArticle(node) {
  if (!(node instanceof Element)) return false;
  if (isIgnoredRegionElement(node)) return false;
  return Boolean(
    node.matches("article, main, nav.myst-outline") ||
      node.closest("article") ||
      node.querySelector("article, nav.myst-outline")
  );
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

  const desktop = matchMedia("(min-width: 1360px)");
  const inline = matchMedia("(min-width: 1024px) and (max-width: 1359.98px)");
  const mobile = matchMedia("(max-width: 1023px)");
  const userExpandedByArticle = new WeakMap();
  let boundToggle = null;
  let programmaticToggle = false;
  let nav, article, observedArticle, current, focused, focusY, anchorTarget, anchorY, frame;
  let entries = [];
  let dirty = true;
  let initialHashChecked = false;
  const resize = new ResizeObserver((observerEntries) => {
    if (!observedArticle || !observerEntries.some((entry) => entry.target === observedArticle)) return;
    schedule();
  });

  function setToggleExpanded(toggle, shouldExpand) {
    if (!toggle) return;
    const isExpanded = toggle.getAttribute("aria-expanded") === "true";
    if (isExpanded === shouldExpand) return;
    programmaticToggle = true;
    try {
      toggle.click();
    } finally {
      programmaticToggle = false;
    }
  }

  function syncOutlineExpandedState(toggle) {
    if (!toggle || !article) return;
    if (boundToggle !== toggle) {
      boundToggle = toggle;
      if (!toggle.dataset.scOutlineUserBound) {
        toggle.dataset.scOutlineUserBound = "1";
        toggle.addEventListener("click", () => {
          if (programmaticToggle) return;
          // Record explicit user intent synchronously from pre-click state (Radix updates aria-expanded asynchronously).
          const currentArticle = toggle.closest("article");
          if (!currentArticle) return;
          const wasExpanded = toggle.getAttribute("aria-expanded") === "true";
          userExpandedByArticle.set(currentArticle, !wasExpanded);
        }, true);
      }
    }
    const userPref = userExpandedByArticle.get(article);
    if (typeof userPref === "boolean") {
      setToggleExpanded(toggle, userPref);
      return;
    }
    // UX-22: deterministic defaults regardless of viewport transition history.
    // Desktop (>= 1360px) defaults expanded; tablet/mobile (< 1360px) defaults collapsed.
    setToggleExpanded(toggle, desktop.matches);
  }

  function collect() {
    dirty = false;
    const nextNav = document.querySelector("article nav.myst-outline");
    const nextArticle = nextNav?.closest("article") || document.querySelector("main article") || null;

    if (observedArticle !== nextArticle) {
      if (observedArticle) {
        resize.unobserve(observedArticle);
      }
      observedArticle = nextArticle;
      if (observedArticle) {
        resize.observe(observedArticle);
      }
    }

    nav = nextNav;
    article = nextNav?.closest("article") || null;
    if (nav && nav.getAttribute("data-sc-shell-outline") !== "1") {
      nav.setAttribute("data-sc-shell-outline", "1");
    }
    entries = [];
    if (!nav || !article) {
      current = null;
      focused = null;
      focusY = null;
      anchorTarget = null;
      anchorY = null;
      return;
    }

    if (current && !nav.contains(current)) current = null;
    if (focused && !article.contains(focused)) {
      focused = null;
      focusY = null;
    }
    if (anchorTarget && !article.contains(anchorTarget)) {
      anchorTarget = null;
      anchorY = null;
    }

    // UX-22: apply deterministic expanded/collapsed default per breakpoint,
    // preserving explicit user toggles within the current article.
    const toggle = nav.querySelector(".myst-outline-collapsible");
    syncOutlineExpandedState(toggle);
    for (const link of nav.querySelectorAll('li a[href^="#"]')) {
      const id = link.hash.slice(1);
      const heading = findHeadingById(id, article);
      if (heading) entries.push({ heading, link });
    }

    if (!initialHashChecked) {
      initialHashChecked = true;
      const rawId = (window.location.hash || "").replace(/^#/, "");
      if (rawId) {
        const heading = findHeadingById(rawId, article);
        if (heading) {
          anchorTarget = heading;
          anchorY = window.scrollY;
        }
      }
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function readingSection() {
    if (!entries.length) return null;
    if (anchorTarget && article?.contains(anchorTarget)) {
      const anchorEntry = entries.find(({ heading }) => heading === anchorTarget);
      if (anchorEntry) return anchorEntry;
    }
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
    if (anchorTarget && anchorY === null) anchorY = scrollY;
    if (anchorTarget && Math.abs(scrollY - anchorY) > 1) anchorTarget = null;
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
    if (item.top < bounds.top) {
      list.scrollTop -= bounds.top - item.top;
    } else if (item.bottom > bounds.bottom) {
      if (link === entries.at(-1)?.link) {
        list.scrollTop = list.scrollHeight - list.clientHeight;
      } else {
        list.scrollTop += item.bottom - bounds.bottom;
      }
    }
  }

  function syncFromLocationHash(scrollToTarget = false) {
    if (dirty) collect();
    if (!article || !entries.length) {
      schedule();
      return;
    }
    const rawId = (window.location.hash || "").replace(/^#/, "");
    if (!rawId) {
      anchorTarget = null;
      anchorY = null;
      dirty = true;
      schedule();
      return;
    }
    const heading = findHeadingById(rawId, article);
    if (heading) {
      if (scrollToTarget) {
        heading.scrollIntoView({ behavior: "auto", block: "start" });
      }
      focused = null;
      focusY = null;
      anchorTarget = heading;
      anchorY = window.scrollY;
    }
    schedule();
  }

  document.addEventListener("focusin", (event) => {
    if (dirty) collect();
    const interactive = findInteractiveArticleTarget(event.target, article, nav);
    if (!interactive) return;
    anchorTarget = null;
    anchorY = null;
    focused = interactive;
    focusY = null;
    schedule();
  });

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
    const link = targetEl?.closest?.('article nav.myst-outline li a[href^="#"]');
    if (!link) return;
    if (dirty) collect();
    if (!nav || !article || !nav.contains(link)) return;
    const rawHash = link.getAttribute("href") || "";
    const rawId = link.hash ? link.hash.slice(1) : rawHash.replace(/^#/, "");
    const heading = findHeadingById(rawId, article);
    if (!heading) return;

    event.preventDefault();
    const targetHash = `#${rawId}`;
    if (window.location.hash !== targetHash && window.history?.pushState) {
      window.history.pushState(
        null,
        "",
        `${window.location.pathname || "/"}${window.location.search || ""}${targetHash}`
      );
    }
    heading.scrollIntoView({ behavior: "auto", block: "start" });
    focused = null;
    focusY = null;
    anchorTarget = heading;
    anchorY = window.scrollY;
    schedule();
  });

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  window.addEventListener("sc:code-wrap-change", schedule);
  window.addEventListener("sc:width-transition-settled", schedule);
  const handleViewportChange = () => {
    const toggle = nav?.querySelector(".myst-outline-collapsible");
    if (toggle) {
      syncOutlineExpandedState(toggle);
    }
    dirty = true;
    schedule();
  };
  inline.addEventListener?.("change", handleViewportChange);
  mobile.addEventListener?.("change", handleViewportChange);
  window.addEventListener("hashchange", () => syncFromLocationHash(true));
  window.addEventListener("popstate", () => syncFromLocationHash(true));
  const handleRouteRendered = () => {
    boundToggle = null;
    dirty = true;
    initialHashChecked = false;
    anchorTarget = null;
    anchorY = null;
    focused = null;
    focusY = null;
    schedule();
  };
  window.addEventListener("sc:myst-route-rendered", handleRouteRendered);
  document.addEventListener("sc:myst-route-rendered", handleRouteRendered);
  desktop.addEventListener?.("change", handleViewportChange);
  // MyST replaces/mounts .CollapsibleContent on expand and can reuse the same article on navigation.
  new MutationObserver((records) => {
    const relevant = records.some((record) => {
      const el = record.target instanceof Element ? record.target : record.target.parentElement;
      if (isIgnoredRegionElement(el)) return false;
      if (el && (article ? article.contains(el) : Boolean(el.closest?.("article")))) return true;
      if (article && !article.isConnected) return true;
      if (record.type === "childList") {
        for (const n of record.addedNodes) {
          if (nodeTouchesArticle(n)) return true;
        }
        for (const n of record.removedNodes) {
          if (nodeTouchesArticle(n)) return true;
        }
      }
      return false;
    });
    if (!relevant) return;
    dirty = true;
    schedule();
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "id", "data-state"],
  });
  schedule();
}
