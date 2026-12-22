/** Keep MyST's document outline in sync across hydration and article changes. */
export function initDocumentOutline() {
  const desktop = matchMedia("(min-width: 1024px)");
  let nav, article, current, focused, focusY, frame;
  let entries = [];
  let dirty = true;
  const resize = new ResizeObserver(schedule);

  function collect() {
    dirty = false;
    nav = document.querySelector("article nav.myst-outline");
    article = nav?.closest("article");
    entries = [];
    if (!nav) return;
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
    // Tab can move to a link or a copy button well below the reading line.
    if (focused && article.contains(focused) && !nav.contains(focused)) {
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
    if (!entries.length) return;
    // The browser may scroll a Tab target into view before dispatching scroll.
    // Keep that focus until the reader scrolls away from its landing position.
    if (focused && focusY === null) focusY = scrollY;
    if (focused && Math.abs(scrollY - focusY) > 1) focused = null;
    const { link } = readingSection();
    if (link !== current) {
      current?.removeAttribute("aria-current");
      current = link;
      current.setAttribute("aria-current", "location");
    }
    if (!desktop.matches || nav.querySelector("li a:focus-visible")) return;
    // Scroll the list only. scrollIntoView would also move the article.
    const list = link.closest(".CollapsibleContent");
    if (!list || list.scrollHeight <= list.clientHeight) return;
    const bounds = list.getBoundingClientRect();
    const item = link.getBoundingClientRect();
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
  // MyST replaces the list on expand and can reuse the same article on navigation.
  new MutationObserver(records => {
    if (!records.some(({ target }) => target.closest?.("article") || !article?.isConnected)) return;
    dirty = true;
    schedule();
  }).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["href", "id"],
  });
  resize.observe(document.body);
  schedule();
}
