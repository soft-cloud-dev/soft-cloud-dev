/**
 * widgets/search-modal.mjs
 * Shared <dialog id="finder"> search controller and #detail/#compare version
 * comparison modal across the Overview homepage and all MyST handbook subpages.
 *
 * Uses pure DOM constructors (createElement / textContent) with zero innerHTML
 * or data: URIs, respecting BASE_URL and 5-locale routing.
 */

const GROUP_ORDER = {
  pages: 0,
  sections: 1,
  notebooks: 2,
  components: 3,
};

const GROUP_LIMITS = {
  pages: 8,
  sections: 8,
  notebooks: 6,
  components: 8,
};

const SEARCH_ALTERNATIVES = ['Python', 'Linux', 'FreeBSD', 'Guides'];

const EXPERIMENT_ALIASES = [
  'python',
  'py',
  'cpython',
  '3.12.14',
  'runtime',
  'verification',
  'verify your python environment',
];

const DEFAULT_STRINGS = {
  en: {
    searchLabel: 'Search the handbook',
    searchInputLabel: 'Search handbook titles and descriptions',
    searchClose: 'Close search',
    searchClear: 'Clear query',
    searchSuggested: 'Suggested pages',
    searchNoMatches: 'No results. Try “Python” or “Linux”.',
    searchMatchOne: '{count} result',
    searchMatchFew: '{count} results',
    searchMatchMany: '{count} results',
    searchGroupPages: 'Pages',
    searchGroupSections: 'Sections',
    searchGroupNotebooks: 'Notebooks',
    searchGroupComponents: 'Components',
    englishOnlyDoc: 'English documentation',
    compareVersion: 'Compare version',
    compareLocalNote: 'Local comparison only',
    compareMatchTitle: 'Python version match',
    compareMatchBody: 'Your version is {actual}. This matches the pinned {required} runtime.',
    compareMismatchTitle: 'Python version mismatch',
    compareMismatchBody: 'Your version is {actual}. This notebook requires {required}.',
    compareEmptyHint: 'Enter your Python version (for example 3.12.14 or 3.12.13).',
    compareInvalidTitle: 'Unrecognized Python version format',
    compareInvalidBody: 'Could not parse “{actual}” as a Python version. Expected a value like {required}.',
    compareIncompleteTitle: 'Incomplete Python version',
    compareIncompleteBody: 'Python {actual} identifies the release series. Enter the complete version, including the patch number, to verify compatibility with Python {required}.',
    compareCopyCommand: 'Copy command',
    compareSetupCta: 'View environment setup →',
    detailClose: 'Close',
  },
  pl: {
    searchLabel: 'Szukaj w podręczniku',
    searchInputLabel: 'Szukaj tytułów i opisów w podręczniku',
    searchClose: 'Zamknij wyszukiwanie',
    searchClear: 'Wyczyść zapytanie',
    searchSuggested: 'Sugerowane strony',
    searchNoMatches: 'Brak wyników. Wypróbuj „Python” lub „Linux”.',
    searchMatchOne: '{count} wynik',
    searchMatchFew: '{count} wyniki',
    searchMatchMany: '{count} wyników',
    searchGroupPages: 'Strony',
    searchGroupSections: 'Sekcje',
    searchGroupNotebooks: 'Notatniki',
    searchGroupComponents: 'Komponenty',
    englishOnlyDoc: 'Dokumentacja w języku angielskim',
    compareVersion: 'Porównaj wersję',
    compareLocalNote: 'Porównanie lokalne bez uruchamiania Pythona',
    compareMatchTitle: 'Zgodna wersja Pythona',
    compareMatchBody: 'Twoja wersja to {actual}. Jest zgodna z wymaganym środowiskiem {required}.',
    compareMismatchTitle: 'Niezgodność wersji Pythona',
    compareMismatchBody: 'Twoja wersja to {actual}. Ten notatnik wymaga wersji {required}.',
    compareEmptyHint: 'Wpisz swoją wersję Pythona (np. 3.12.14 lub 3.12.13).',
    compareInvalidTitle: 'Nierozpoznany format wersji Pythona',
    compareInvalidBody: 'Nie udało się odczytać „{actual}” jako wersji Pythona. Oczekiwany format to np. {required}.',
    compareIncompleteTitle: 'Niepełna wersja Pythona',
    compareIncompleteBody: 'Python {actual} określa tylko serię wydań. Wpisz pełną wersję z numerem poprawki, aby sprawdzić zgodność z Python {required}.',
    compareCopyCommand: 'Kopiuj polecenie',
    compareSetupCta: 'Zobacz konfigurację środowiska →',
    detailClose: 'Zamknij',
  },
  de: {
    searchLabel: 'Handbuch durchsuchen',
    searchInputLabel: 'Handbuchtitel und -beschreibungen durchsuchen',
    searchClose: 'Suche schließen',
    searchClear: 'Suchbegriff löschen',
    searchSuggested: 'Vorgeschlagene Seiten',
    searchNoMatches: 'Keine Ergebnisse. Versuchen Sie „Python“ oder „Linux“.',
    searchMatchOne: '{count} Ergebnis',
    searchMatchFew: '{count} Ergebnisse',
    searchMatchMany: '{count} Ergebnisse',
    searchGroupPages: 'Seiten',
    searchGroupSections: 'Abschnitte',
    searchGroupNotebooks: 'Notebooks',
    searchGroupComponents: 'Komponenten',
    englishOnlyDoc: 'Englischsprachige Dokumentation',
    compareVersion: 'Version vergleichen',
    compareLocalNote: 'Lokaler Vergleich',
    compareMatchTitle: 'Python-Version stimmt überein',
    compareMatchBody: 'Ihre Version ist {actual}. Dies entspricht der fixierten Laufzeit {required}.',
    compareMismatchTitle: 'Python-Versionskonflikt',
    compareMismatchBody: 'Ihre Version ist {actual}. Dieses Notebook benötigt {required}.',
    compareEmptyHint: 'Geben Sie Ihre Python-Version ein (z. B. 3.12.14 oder 3.12.13).',
    compareInvalidTitle: 'Unbekanntes Python-Versionsformat',
    compareInvalidBody: '„{actual}“ konnte nicht als Python-Version erkannt werden. Erwartet wird z. B. {required}.',
    compareIncompleteTitle: 'Unvollständige Python-Version',
    compareIncompleteBody: 'Python {actual} nennt nur die Versionsreihe. Geben Sie die vollständige Version einschließlich Patch-Nummer ein, um die Kompatibilität mit Python {required} zu prüfen.',
    compareCopyCommand: 'Befehl kopieren',
    compareSetupCta: 'Umgebungseinrichtung ansehen →',
    detailClose: 'Schließen',
  },
  es: {
    searchLabel: 'Buscar en el manual',
    searchInputLabel: 'Buscar títulos y descripciones del manual',
    searchClose: 'Cerrar búsqueda',
    searchClear: 'Borrar consulta',
    searchSuggested: 'Páginas sugeridas',
    searchNoMatches: 'Sin resultados. Prueba «Python» o «Linux».',
    searchMatchOne: '{count} resultado',
    searchMatchFew: '{count} resultados',
    searchMatchMany: '{count} resultados',
    searchGroupPages: 'Páginas',
    searchGroupSections: 'Secciones',
    searchGroupNotebooks: 'Cuadernos',
    searchGroupComponents: 'Componentes',
    englishOnlyDoc: 'Documentación en inglés',
    compareVersion: 'Comparar versión',
    compareLocalNote: 'Comparación local',
    compareMatchTitle: 'Versión de Python coincidente',
    compareMatchBody: 'Tu versión es {actual}. Coincide con el entorno fijado {required}.',
    compareMismatchTitle: 'Incompatibilidad de versión de Python',
    compareMismatchBody: 'Tu versión es {actual}. Este cuaderno requiere {required}.',
    compareEmptyHint: 'Introduce tu versión de Python (por ejemplo 3.12.14 o 3.12.13).',
    compareInvalidTitle: 'Formato de versión de Python no reconocido',
    compareInvalidBody: 'No se pudo interpretar «{actual}» como una versión de Python. Se esperaba un formato como {required}.',
    compareIncompleteTitle: 'Versión de Python incompleta',
    compareIncompleteBody: 'Python {actual} solo indica la serie. Introduce la versión completa, incluido el número de parche, para verificar la compatibilidad con Python {required}.',
    compareCopyCommand: 'Copiar comando',
    compareSetupCta: 'Ver configuración del entorno →',
    detailClose: 'Cerrar',
  },
  fr: {
    searchLabel: 'Rechercher dans le manuel',
    searchInputLabel: 'Rechercher des titres et descriptions',
    searchClose: 'Fermer la recherche',
    searchClear: 'Effacer la recherche',
    searchSuggested: 'Pages suggérées',
    searchNoMatches: 'Aucun résultat. Essayez « Python » ou « Linux ».',
    searchMatchOne: '{count} résultat',
    searchMatchFew: '{count} résultats',
    searchMatchMany: '{count} résultats',
    searchGroupPages: 'Pages',
    searchGroupSections: 'Sections',
    searchGroupNotebooks: 'Notebooks',
    searchGroupComponents: 'Composants',
    englishOnlyDoc: 'Documentation en anglais',
    compareVersion: 'Comparer la version',
    compareLocalNote: 'Comparaison locale',
    compareMatchTitle: 'Version Python compatible',
    compareMatchBody: 'Votre version est {actual}. Elle correspond à l’environnement figé {required}.',
    compareMismatchTitle: 'Incompatibilité de version Python',
    compareMismatchBody: 'Votre version est {actual}. Ce notebook requiert {required}.',
    compareEmptyHint: 'Saisissez votre version Python (par exemple 3.12.14 ou 3.12.13).',
    compareInvalidTitle: 'Format de version Python non reconnu',
    compareInvalidBody: 'Impossible d’interpréter « {actual} » comme une version Python. Format attendu : {required}.',
    compareIncompleteTitle: 'Version Python incomplète',
    compareIncompleteBody: 'Python {actual} indique uniquement la série. Saisissez la version complète, avec le numéro de correctif, pour vérifier la compatibilité avec Python {required}.',
    compareCopyCommand: 'Copier la commande',
    compareSetupCta: 'Voir la configuration de l’environnement →',
    detailClose: 'Fermer',
  },
};

export function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordBoundary(haystack, needle) {
  if (!haystack || !needle) return false;
  const pat = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(needle)}(?:$|[^a-z0-9])`);
  return pat.test(haystack);
}

export function sanitizeSafeHref(rawHref, fallback = '/') {
  const s = String(rawHref || '').trim();
  if (!s) return fallback;
  if (/[\x00-\x1f\x7f\\<>"']/.test(s)) return fallback;
  if (s.startsWith('//')) return fallback;
  if (s.startsWith('/') || s.startsWith('#')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return s;
    }
  } catch {
    // Reject relative non-rooted or malformed URLs
  }
  return fallback;
}

const KNOWN_LOCALE_CODES = new Set(['en', 'pl', 'de', 'es', 'fr']);

function isMystSubpageDoc(doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null) {
  if (!doc) return false;
  if (doc.documentElement?.hasAttribute?.('data-sc-overview-shell')) return false;
  return Boolean(
    (win && (win.__remixContext || win.__remixManifest)) ||
      doc.querySelector?.('.myst-top-nav-bar, #myst-primary-sidebar, script[src*="entry.client"]')
  );
}

/**
 * Determine whether an <a> click is eligible for same-locale MyST-to-MyST
 * client-side navigation via `window.__scMystNavigate`.
 * Returns a normalized URL (`url.pathname + url.search + url.hash`, preserving
 * trailing slashes) or `null` when normal full-document navigation must proceed.
 */
export function resolveMystSpaNavigationTarget(linkEl, event = null, options = {}) {
  const doc = options.document || linkEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = options.window || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!linkEl || !doc || !win || typeof win.__scMystNavigate !== 'function') return null;
  if (!isMystSubpageDoc(doc, win)) return null;

  if (event) {
    if (event.defaultPrevented) return null;
    if (typeof event.button === 'number' && event.button !== 0) return null;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  }

  const rawHref = linkEl.getAttribute?.('href');
  if (!rawHref || rawHref.startsWith('#')) return null;
  if (linkEl.hasAttribute?.('download')) return null;

  const targetAttr = String(linkEl.getAttribute?.('target') || '').trim().toLowerCase();
  if (targetAttr && targetAttr !== '_self') return null;

  const relTokens = String(linkEl.getAttribute?.('rel') || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (relTokens.includes('external')) return null;

  const activeLocale = getLocaleCode(doc, options.locale);
  if (activeLocale !== 'en') {
    if (linkEl.getAttribute?.('data-sc-en-only') === '1') return null;
    const hreflang = String(linkEl.getAttribute?.('hreflang') || '')
      .trim()
      .toLowerCase()
      .split(/[-_]/)[0];
    if (hreflang === 'en') return null;
  }

  let parsed;
  try {
    parsed = new URL(rawHref, win.location?.href || 'https://example.invalid');
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (win.location?.origin && parsed.origin !== win.location.origin) return null;

  const cleanBase = getBaseUrl(options.baseUrl);
  let relPath = parsed.pathname || '/';
  if (cleanBase) {
    if (relPath !== cleanBase && !relPath.startsWith(`${cleanBase}/`)) return null;
    relPath = relPath.slice(cleanBase.length) || '/';
  }

  const trimmedRel = relPath.replace(/\/+$/, '') || '/';

  // Overview roots are standalone non-Remix documents.
  if (trimmedRel === '/' || trimmedRel === '/index.html') return null;
  for (const loc of KNOWN_LOCALE_CODES) {
    if (loc === 'en') continue;
    if (trimmedRel === `/${loc}` || trimmedRel === `/${loc}/index.html`) return null;
  }

  // Non-HTML static assets / downloads must use normal browser navigation.
  if (
    trimmedRel.startsWith('/static/') ||
    trimmedRel.startsWith('/audio/') ||
    trimmedRel.startsWith('/build/') ||
    /\.(?:ipynb|pdf|svg|png|jpe?g|webp|css|js|mjs|json|xml|txt|zip)$/i.test(trimmedRel)
  ) {
    return null;
  }

  // Determine target locale and block cross-locale transitions.
  let targetLocale = 'en';
  for (const loc of KNOWN_LOCALE_CODES) {
    if (loc === 'en') continue;
    if (trimmedRel === `/${loc}` || trimmedRel.startsWith(`/${loc}/`)) {
      targetLocale = loc;
      break;
    }
  }
  if (targetLocale !== activeLocale) return null;

  const targetPathname = parsed.pathname || '/';
  return `${targetPathname}${parsed.search || ''}${parsed.hash || ''}`;
}

export function performMystSpaNavigate(normalizedUrl, options = {}) {
  const doc = options.document || (typeof document !== 'undefined' ? document : null);
  const win = options.window || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!win || typeof win.__scMystNavigate !== 'function' || !normalizedUrl) return false;

  win.__scMystNavigate(normalizedUrl);
  return true;
}

export function installLightDismissFallback(dialogEl) {
  if (!dialogEl || dialogEl.__scLightDismissInstalled) return;
  if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
    return;
  }
  dialogEl.__scLightDismissInstalled = true;
  const isOutside = (event) => {
    const r = dialogEl.getBoundingClientRect();
    return (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    );
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialogEl.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutside(event) && dialogEl.open) {
      dialogEl.close();
    }
    pressedOutside = false;
  });
}

function getLocaleCode(doc = typeof document !== 'undefined' ? document : null, explicitLocale = '') {
  const raw =
    explicitLocale ||
    (typeof window !== 'undefined' &&
      (window.__SC_SEARCH_INDEX__?.locale || window.__SC_SHELL_DATA__?.locale)) ||
    doc?.documentElement?.getAttribute?.('lang') ||
    'en';
  const code = String(raw).trim().toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(DEFAULT_STRINGS, code) ? code : 'en';
}

function getStrings(doc = typeof document !== 'undefined' ? document : null, explicitLocale = '', custom = null) {
  const code = getLocaleCode(doc, explicitLocale);
  const base = DEFAULT_STRINGS[code] || DEFAULT_STRINGS.en;
  const ovStrings = typeof window !== 'undefined' ? window.__SC_OVERVIEW_STRINGS__ : null;
  const shellStrings = typeof window !== 'undefined' ? window.__SC_SHELL_DATA__?.strings : null;
  return {
    ...base,
    ...(ovStrings && typeof ovStrings === 'object' ? ovStrings : {}),
    ...(shellStrings && typeof shellStrings === 'object' ? shellStrings : {}),
    ...(custom && typeof custom === 'object' ? custom : {}),
  };
}

function getBaseUrl(explicitBase = '') {
  if (explicitBase) return String(explicitBase).replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const cand =
      window.__SC_SEARCH_INDEX__?.baseUrl ??
      window.__SC_SHELL_DATA__?.baseUrl ??
      window.__SC_ROOT_BASE_URL__ ??
      '';
    return String(cand || '').replace(/\/+$/, '');
  }
  return '';
}

function buildFallbackIndex(fallbackCatalog, baseUrl, localeCode) {
  const rows = Array.isArray(fallbackCatalog) ? fallbackCatalog : [];
  const pages = [];
  const notebooks = [];
  const prefix = localeCode === 'en' ? '' : `/${localeCode}`;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const [slug, title, description, explicitHref] = row;
    const href = explicitHref || `${baseUrl}${prefix}/${slug}/`;
    const enOnly =
      localeCode !== 'en' &&
      !href.startsWith(`${baseUrl}/${localeCode}/`) &&
      href !== `${baseUrl}/${localeCode}`;
    const item = {
      slug: String(slug || ''),
      title: String(title || ''),
      description: String(description || ''),
      href,
      enOnly,
      aliases: slug === 'experiment' ? [...EXPERIMENT_ALIASES] : [],
    };
    if (slug === 'experiment' || slug === 'notebooks' || slug === 'webawesome-docs' || slug === 'identity-geometry') {
      notebooks.push(item);
    } else {
      pages.push(item);
    }
  }
  return { pages, sections: [], notebooks, components: [] };
}

function scoreItem(item, q, terms) {
  const titleN = normalizeSearchText(item.title);
  const slugN = normalizeSearchText(item.slug);
  const tagN = normalizeSearchText(item.tag);
  const aliasesN = Array.isArray(item.aliases) ? item.aliases.map(normalizeSearchText).filter(Boolean) : [];
  const primaryFields = [titleN, slugN, tagN, ...aliasesN].filter(Boolean);

  if (primaryFields.some((f) => f === q)) {
    return 0;
  }
  if (primaryFields.some((f) => f.startsWith(q) || hasWordBoundary(f, q))) {
    return 1;
  }
  const combinedPrimary = primaryFields.join(' ');
  if (terms.every((t) => combinedPrimary.includes(t))) {
    return 2;
  }
  return 3;
}

export function rankSearchResults(rawQuery, indexData, fallbackCatalog = [], options = {}) {
  const baseUrl = getBaseUrl(options.baseUrl);
  const localeCode = String(options.locale || 'en').slice(0, 2).toLowerCase();
  const hasStructuredIndex =
    indexData &&
    typeof indexData === 'object' &&
    (Array.isArray(indexData.pages) ||
      Array.isArray(indexData.notebooks) ||
      Array.isArray(indexData.sections) ||
      Array.isArray(indexData.components));

  const data = hasStructuredIndex ? indexData : buildFallbackIndex(fallbackCatalog, baseUrl, localeCode);

  const q = normalizeSearchText(rawQuery);
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];

  if (!q) {
    const pagesAll = Array.isArray(data.pages) ? data.pages : [];
    const notebooksAll = Array.isArray(data.notebooks) ? data.notebooks : [];
    // Ensure 8 total suggested items while preserving Pages -> Notebooks canonical order
    const expFirst = [
      ...notebooksAll.filter((n) => n.slug === 'experiment'),
      ...notebooksAll.filter((n) => n.slug !== 'experiment'),
    ];
    const notebookCount = Math.min(expFirst.length, Math.max(1, 8 - pagesAll.length));
    const pageCount = Math.min(pagesAll.length, 8 - notebookCount);
    const groups = [];
    if (pageCount > 0) {
      groups.push({ key: 'pages', minScore: 0, items: pagesAll.slice(0, pageCount) });
    }
    if (notebookCount > 0) {
      groups.push({ key: 'notebooks', minScore: 0, items: expFirst.slice(0, notebookCount) });
    }
    return {
      query: q,
      totalCount: pageCount + notebookCount,
      groups,
      isEmptyQuery: true,
    };
  }

  const matchedGroups = [];
  let totalCount = 0;

  for (const key of ['pages', 'sections', 'notebooks', 'components']) {
    const source = Array.isArray(data[key]) ? data[key] : [];
    const scored = [];
    for (let idx = 0; idx < source.length; idx++) {
      const item = source[idx];
      if (!item || typeof item !== 'object') continue;
      const hay = normalizeSearchText(
        [
          item.title,
          item.slug,
          item.tag,
          ...(Array.isArray(item.aliases) ? item.aliases : []),
          item.description,
          item.pageTitle,
        ]
          .filter(Boolean)
          .join(' ')
      );
      if (!terms.every((t) => hay.includes(t))) continue;
      const score = scoreItem(item, q, terms);
      scored.push({ item, score, idx });
    }
    if (scored.length === 0) continue;
    scored.sort((a, b) => a.score - b.score || a.idx - b.idx);
    const limit = GROUP_LIMITS[key] || 8;
    const items = scored.slice(0, limit).map((entry) => entry.item);
    totalCount += scored.length;
    matchedGroups.push({
      key,
      minScore: scored[0].score,
      items,
    });
  }

  matchedGroups.sort(
    (a, b) => a.minScore - b.minScore || (GROUP_ORDER[a.key] ?? 99) - (GROUP_ORDER[b.key] ?? 99)
  );

  return {
    query: q,
    totalCount,
    groups: matchedGroups,
    isEmptyQuery: false,
  };
}

function formatNoMatchesMessage(rawQuery, strings) {
  const baseMsg = strings.searchNoMatches || 'No results. Try “Python” or “Linux”.';
  const picks = SEARCH_ALTERNATIVES.filter((term) => {
    const nt = normalizeSearchText(term);
    return !rawQuery.includes(nt) && !nt.includes(rawQuery);
  });
  const first = picks[0] || 'Linux';
  const second = picks[1] || 'Guides';
  return baseMsg.replace(/Python|Linux/g, (term) => (term === 'Python' ? first : second));
}

function formatResultCountMessage(count, localeCode, strings) {
  let category = 'other';
  try {
    category = new Intl.PluralRules(localeCode || 'en').select(count);
  } catch {
    category = count === 1 ? 'one' : 'other';
  }
  if (category === 'one') {
    return (strings.searchMatchOne || '{count} result').replace('{count}', String(count));
  }
  if (category === 'few') {
    return (strings.searchMatchFew || strings.searchMatchMany || '{count} results').replace(
      '{count}',
      String(count)
    );
  }
  return (strings.searchMatchMany || '{count} results').replace('{count}', String(count));
}

function formatRouteSubtitle(item, groupKey, baseUrl) {
  const href = String(item.href || '');
  let pathPart = href.split('#')[0];
  if (baseUrl && pathPart.startsWith(baseUrl)) {
    pathPart = pathPart.slice(baseUrl.length) || '/';
  }
  const routeText = pathPart === '/' ? '/' : pathPart.replace(/\/$/, '');
  if (groupKey === 'sections') {
    const pageLabel = item.pageTitle ? String(item.pageTitle).trim() : routeText;
    return pageLabel;
  }
  if (groupKey === 'components') {
    return item.tag ? `${routeText} · <${item.tag}>` : routeText;
  }
  const shortDesc = item.description ? String(item.description).split('—')[0].trim() : '';
  return item.slug === 'experiment' && shortDesc ? `${routeText} · ${shortDesc}` : routeText;
}

function isFocusableElement(el) {
  if (!el || !el.isConnected) return false;
  if (el.disabled || el.getAttribute?.('aria-hidden') === 'true') return false;
  const tabIdx = el.getAttribute?.('tabindex');
  if (tabIdx !== null && tabIdx !== undefined && Number(tabIdx) < 0) return false;
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
  return true;
}

function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll(selector)).filter(isFocusableElement);
}

export function getModalCoordinator(doc = typeof document !== 'undefined' ? document : null) {
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!doc || !win) return null;
  if (win.__SC_MODAL_COORDINATOR__) return win.__SC_MODAL_COORDINATOR__;

  const stack = [];

  function findVisibleSearchFallback() {
    for (const sel of ['#openSearch', 'button.myst-search-bar', '#openNav', 'button.myst-top-nav-menu-button']) {
      const el = doc.querySelector(sel);
      if (isFocusableElement(el)) return el;
    }
    return null;
  }

  function isModalActive(id) {
    return stack.some((item) => item.id === id && item.el?.isConnected);
  }

  function topModal() {
    while (stack.length > 0 && !stack[stack.length - 1].el?.isConnected) {
      stack.pop();
    }
    return stack[stack.length - 1] || null;
  }

  function pushModal(id, el, opener = null, closeFn = null) {
    const idx = stack.findIndex((item) => item.id === id);
    if (idx >= 0) stack.splice(idx, 1);
    const resolvedOpener =
      opener && isFocusableElement(opener)
        ? opener
        : doc.activeElement && doc.activeElement !== doc.body
          ? doc.activeElement
          : null;
    stack.push({ id, el, opener: resolvedOpener, closeFn });
  }

  function popModal(id, { restoreFocus = true, fallbackToSearch = false } = {}) {
    const idx = stack.findIndex((item) => item.id === id);
    let entry = null;
    if (idx >= 0) {
      entry = stack.splice(idx, 1)[0];
    }
    if (!restoreFocus) return;
    const target =
      (entry?.opener && isFocusableElement(entry.opener) && entry.opener) ||
      (fallbackToSearch ? findVisibleSearchFallback() : findVisibleSearchFallback());
    if (target && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  function isNonSearchModalOpen() {
    const detail = doc.getElementById('detail');
    if (detail && detail.open) return true;
    const authDialog = doc.querySelector('dialog.sc-auth-dialog[open]');
    if (authDialog) return true;
    return stack.some((item) => item.id !== 'finder' && item.id !== 'drawer' && item.el?.open);
  }

  function closeAllOnRouteChange() {
    while (stack.length > 0) {
      const entry = stack.pop();
      try {
        entry.closeFn?.();
      } catch {
        // Ignore teardown errors on detached nodes
      }
    }
    for (const dlg of doc.querySelectorAll('dialog[open]')) {
      try {
        dlg.close();
      } catch {
        // Ignore
      }
    }
  }

  doc.addEventListener(
    'keydown',
    (event) => {
      const current = topModal();
      const activeDialog =
        current?.el ||
        doc.querySelector('dialog.sc-auth-dialog[open]') ||
        (doc.getElementById('detail')?.open ? doc.getElementById('detail') : null) ||
        (doc.getElementById('finder')?.open ? doc.getElementById('finder') : null);
      if (!activeDialog) return;

      if (event.key === 'Tab') {
        const focusables = getFocusableElements(activeDialog);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = doc.activeElement;
        if (event.shiftKey && (active === first || !activeDialog.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !activeDialog.contains(active))) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (typeof current?.closeFn === 'function') {
          current.closeFn();
        } else if (typeof activeDialog.close === 'function' && activeDialog.open) {
          activeDialog.close();
        }
      }
    },
    true
  );

  const api = {
    pushModal,
    popModal,
    isModalActive,
    isNonSearchModalOpen,
    findVisibleSearchFallback,
    closeAllOnRouteChange,
  };
  win.__SC_MODAL_COORDINATOR__ = api;
  return api;
}

function appendEnBadge(doc, linkEl, strings) {
  linkEl.setAttribute('hreflang', 'en');
  linkEl.setAttribute('data-sc-en-only', '1');
  const badge = doc.createElement('span');
  badge.className = 'lang-tag';
  badge.textContent = 'EN';
  badge.title = strings.englishOnlyDoc || 'English documentation';
  linkEl.append(' ', badge);
}

export function ensureFinderDialog(doc = document, options = {}) {
  let finder = doc.getElementById('finder');
  if (finder) {
    finder.classList.add('sc-modal');
    return finder;
  }

  const strings = getStrings(doc, options.locale, options.strings);

  finder = doc.createElement('dialog');
  finder.id = 'finder';
  finder.className = 'sc-modal';
  finder.setAttribute('closedby', 'any');
  finder.setAttribute('aria-labelledby', 'searchLabel');

  const form = doc.createElement('form');
  form.method = 'dialog';
  form.className = 'searchForm';

  const label = doc.createElement('label');
  label.id = 'searchLabel';
  label.className = 'sr';
  label.setAttribute('for', 'query');
  label.textContent = strings.searchInputLabel;

  const searchIcon = doc.createElement('i');
  searchIcon.className = 'icon search';
  searchIcon.setAttribute('aria-hidden', 'true');

  const input = doc.createElement('input');
  input.id = 'query';
  input.type = 'search';
  input.placeholder = strings.searchLabel;
  input.autocomplete = 'off';
  input.setAttribute('autofocus', '');

  const clearBtn = doc.createElement('button');
  clearBtn.type = 'button';
  clearBtn.id = 'clearSearch';
  clearBtn.className = 'tool search-clear-btn';
  clearBtn.hidden = true;
  clearBtn.setAttribute('aria-label', strings.searchClear || 'Clear query');
  clearBtn.setAttribute('title', strings.searchClear || 'Clear query');
  const clearIcon = doc.createElement('i');
  clearIcon.className = 'icon eraser';
  clearIcon.setAttribute('aria-hidden', 'true');
  const clearLabel = doc.createElement('span');
  clearLabel.className = 'search-clear-label';
  clearLabel.textContent = strings.searchClear || 'Clear query';
  clearBtn.append(clearIcon, clearLabel);

  const divider = doc.createElement('span');
  divider.className = 'search-divider';
  divider.setAttribute('aria-hidden', 'true');

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'closeSearch';
  closeBtn.className = 'tool';
  closeBtn.setAttribute('aria-label', strings.searchClose);
  const closeIcon = doc.createElement('i');
  closeIcon.className = 'icon close';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.appendChild(closeIcon);

  form.append(label, searchIcon, input, clearBtn, divider, closeBtn);

  const matches = doc.createElement('p');
  matches.id = 'matches';
  matches.setAttribute('role', 'status');

  const results = doc.createElement('div');
  results.id = 'results';

  finder.append(form, matches, results);
  doc.body.appendChild(finder);
  return finder;
}

let activeController = null;

export function initSearchModal(options = {}) {
  if (typeof document === 'undefined') return null;
  const doc = options.document || document;

  const finder = ensureFinderDialog(doc, options);
  const query = doc.getElementById('query');
  const results = doc.getElementById('results');
  const matches = doc.getElementById('matches');
  const clearBtn = doc.getElementById('clearSearch');
  const closeBtn = doc.getElementById('closeSearch');
  const searchForm = finder.querySelector('.searchForm');
  const coordinator = getModalCoordinator(doc);

  if (!finder || !query || !results || !matches) return null;

  if (activeController && activeController.finder === finder && activeController.dialog?.isConnected) {
    return activeController;
  }

  installLightDismissFallback(finder);

  function getGroupLabel(key, strings) {
    if (key === 'pages') return strings.searchGroupPages || 'Pages';
    if (key === 'sections') return strings.searchGroupSections || 'Sections';
    if (key === 'notebooks') return strings.searchGroupNotebooks || 'Notebooks';
    if (key === 'components') return strings.searchGroupComponents || 'Components';
    return key;
  }

  function appendItemRow(item, groupKey, strings, baseUrl, docLang) {
    const localePrefix = `${baseUrl}/${docLang}/`;
    const localeHome = `${baseUrl}/${docLang}`;
    const resolvedHref = sanitizeSafeHref(item.href || `${baseUrl}/${item.slug || ''}/`);
    const link = doc.createElement('a');
    link.href = resolvedHref;
    link.textContent = item.title || item.slug || '';

    const isEnOnly =
      docLang !== 'en' &&
      (item.enOnly === true ||
        (!resolvedHref.startsWith(localePrefix) && resolvedHref !== localeHome));
    if (isEnOnly) {
      appendEnBadge(doc, link, strings);
    }

    const small = doc.createElement('small');
    small.textContent = formatRouteSubtitle(item, groupKey, baseUrl);
    link.append(small);
    results.append(link);
  }

  function renderResults() {
    const baseUrl = getBaseUrl(options.baseUrl);
    const docLang = getLocaleCode(doc, options.locale);
    const strings = getStrings(doc, docLang, options.strings);
    const indexData =
      (typeof window !== 'undefined' && window.__SC_SEARCH_INDEX__) || options.searchIndex || null;
    const fallbackCatalog =
      (typeof window !== 'undefined' && window.__SC_OVERVIEW_CATALOG__) ||
      options.fallbackCatalog ||
      [];

    const ranked = rankSearchResults(query.value, indexData, fallbackCatalog, {
      baseUrl,
      locale: docLang,
    });

    if (clearBtn) {
      clearBtn.hidden = query.value.length === 0;
    }

    results.replaceChildren();
    let renderedCount = 0;

    if (!ranked.isEmptyQuery && ranked.totalCount === 0) {
      const notebooksList = Array.isArray(indexData?.notebooks)
        ? indexData.notebooks
        : [];
      let nbAll = notebooksList.find((n) => n.slug === 'notebooks');
      if (!nbAll && Array.isArray(fallbackCatalog)) {
        const row = fallbackCatalog.find((r) => r[0] === 'notebooks');
        if (row) {
          nbAll = { slug: row[0], title: row[1], description: row[2], href: row[3] };
        }
      }
      if (nbAll) {
        const h3 = doc.createElement('h3');
        h3.className = 'finder-group';
        h3.textContent = getGroupLabel('notebooks', strings);
        results.append(h3);
        appendItemRow(nbAll, 'notebooks', strings, baseUrl, docLang);
      }
    } else {
      for (const group of ranked.groups) {
        if (!group.items || group.items.length === 0) continue;
        const h3 = doc.createElement('h3');
        h3.className = 'finder-group';
        h3.textContent = getGroupLabel(group.key, strings);
        results.append(h3);
        for (const item of group.items) {
          appendItemRow(item, group.key, strings, baseUrl, docLang);
          renderedCount += 1;
        }
      }
    }

    const nextStatus = ranked.isEmptyQuery
      ? strings.searchSuggested || 'Suggested pages'
      : renderedCount === 0
        ? formatNoMatchesMessage(ranked.query, strings)
        : formatResultCountMessage(renderedCount, docLang, strings);
    if (matches.textContent !== nextStatus) {
      matches.textContent = nextStatus;
    }

    const firstResult = results.querySelector('a');
    if (firstResult) {
      setSelectedResult(firstResult);
    }

    results.scrollTop = 0;
  }

  function setSelectedResult(targetEl) {
    const items = Array.from(results.querySelectorAll('a'));
    for (const item of items) {
      const isSelected = item === targetEl;
      item.toggleAttribute('data-sc-selected', isSelected);
      item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    }
  }

  function openFinderInstance(triggerEl = null) {
    if (!finder.isConnected) {
      activeController = null;
      const fresh = initSearchModal(options);
      fresh?.openFinder(triggerEl);
      return;
    }
    if (coordinator?.isNonSearchModalOpen()) {
      return;
    }
    if (typeof options.onBeforeOpen === 'function') {
      options.onBeforeOpen();
    }
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!finder.open) {
      win?.dispatchEvent?.(new win.CustomEvent('sc:overlay-open', { detail: { id: 'search-dialog', source: finder } }));
      query.value = '';
      renderResults();
      coordinator?.pushModal('finder', finder, triggerEl, closeFinder);
      finder.showModal();
      win?.__scShellContext?.locks?.acquire?.(finder, {
        allowScrollSelector: '#results',
        triggerEl: triggerEl || doc.activeElement,
      });
      win?.__scShellContext?.attachSearchVisualViewport?.();
    }
    query.focus({ preventScroll: true });
    query.select();
  }

  function closeFinder() {
    if (finder.open) {
      finder.close();
    }
  }

  if (!finder.__scBound) {
    finder.__scBound = true;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    clearBtn?.addEventListener('click', () => {
      query.value = '';
      renderResults();
      query.focus({ preventScroll: true });
    });
    closeBtn?.addEventListener('click', closeFinder);
    finder.addEventListener('close', () => {
      const isNav = finder.dataset.scNavClose === '1';
      const isOverlay = finder.dataset.scOverlayClose === '1';
      delete finder.dataset.scNavClose;
      delete finder.dataset.scOverlayClose;
      const restoreFocus = !isNav && !isOverlay;
      win?.__scShellContext?.locks?.release?.(finder, {
        restoreFocus: false,
        preserveScroll: restoreFocus,
      });
      win?.__scShellContext?.detachSearchVisualViewportIfIdle?.();
      win?.dispatchEvent?.(
        new win.CustomEvent('sc:overlay-close', {
          detail: { id: 'search-dialog', reason: isNav ? 'navigation' : isOverlay ? 'overlay' : 'dismiss' },
        })
      );
      coordinator?.popModal('finder', { restoreFocus, fallbackToSearch: true });
    });
    win?.addEventListener?.('sc:overlay-open', (event) => {
      const id = event?.detail?.id;
      if (id && id !== 'search-dialog' && finder.open) {
        finder.dataset.scOverlayClose = '1';
        finder.close();
      }
    });
    query.addEventListener('input', renderResults);
    searchForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = results.querySelector('a[data-sc-selected]') || results.querySelector('a');
      if (target) {
        finder.dataset.scNavClose = '1';
        target.click();
      }
    });
    results.addEventListener('focusin', (event) => {
      const link = event.target?.closest?.('a[href]');
      if (link && results.contains(link)) {
        setSelectedResult(link);
      }
    });
    const keepSelectedResultVisible = () => {
      if (!finder.open) return;
      const selected = results.querySelector('a[data-sc-selected]');
      if (!selected) return;
      const lr = results.getBoundingClientRect();
      const ir = selected.getBoundingClientRect();
      if (lr.height <= 0 || ir.height <= 0) return;
      if (ir.top < lr.top) {
        results.scrollTop -= lr.top - ir.top;
      } else if (ir.bottom > lr.bottom) {
        results.scrollTop += ir.bottom - lr.bottom;
      }
    };
    win?.addEventListener?.('resize', keepSelectedResultVisible);
    win?.visualViewport?.addEventListener?.('resize', keepSelectedResultVisible);
    results.addEventListener('click', (event) => {
      const link = event.target?.closest?.('a[href]');
      if (!link) return;
      finder.dataset.scNavClose = '1';
      if (finder.open) {
        finder.close();
      }
      const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
      const spaTarget = resolveMystSpaNavigationTarget(link, event, {
        document: doc,
        window: win,
        baseUrl: getBaseUrl(options.baseUrl),
        locale: getLocaleCode(doc, options.locale),
      });
      if (spaTarget) {
        event.preventDefault();
        performMystSpaNavigate(spaTarget, { document: doc, window: win });
      }
    });
  }

  if (typeof window !== 'undefined' && !window.__SC_FINDER_KEYDOWN_BOUND__) {
    window.__SC_FINDER_KEYDOWN_BOUND__ = true;
    const onShortcutKeyDown = (event) => {
      const activeFinder = doc.getElementById('finder');
      const activeQuery = doc.getElementById('query');
      const activeResults = doc.getElementById('results');
      const active = doc.activeElement;
      const inEditable =
        active &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName || '') || active.isContentEditable);
      const activeCoord = getModalCoordinator(doc);

      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' &&
          (!activeFinder || !activeFinder.open) &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey &&
          !inEditable)
      ) {
        if (activeCoord?.isNonSearchModalOpen()) {
          return;
        }
        if (inEditable && (!activeFinder || !activeFinder.contains(active))) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        openFinder(options);
        return;
      }

      if (activeFinder && activeFinder.open) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const links = [activeQuery, ...(activeResults ? activeResults.querySelectorAll('a') : [])].filter(
            Boolean
          );
          if (links.length === 0) return;
          const i = links.indexOf(doc.activeElement);
          const next = links[(i + links.length + (event.key === 'ArrowDown' ? 1 : -1)) % links.length];
          next?.focus();
          return;
        }
      }
    };
    window.addEventListener('keydown', onShortcutKeyDown, true);
  }

  activeController = {
    finder,
    dialog: finder,
    openFinder: openFinderInstance,
    closeFinder,
    renderResults,
  };
  return activeController;
}

export function openFinder(options = {}) {
  const ctrl =
    activeController && activeController.dialog?.isConnected
      ? activeController
      : initSearchModal(options);
  ctrl?.openFinder(options.opener || null);
  return ctrl;
}

export function closeFinder() {
  activeController?.closeFinder();
}

function ensureDetailDialog(doc = document, strings) {
  let dialog = doc.getElementById('detail');
  if (dialog && !dialog.isConnected) {
    dialog = null;
  }
  if (!dialog) {
    dialog = doc.createElement('dialog');
    dialog.id = 'detail';
    dialog.className = 'sc-modal';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'detailTitle');

    const form = doc.createElement('form');
    form.method = 'dialog';

    const h2 = doc.createElement('h2');
    h2.id = 'detailTitle';

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'submit';
    closeBtn.className = 'tool';
    closeBtn.setAttribute('aria-label', strings.detailClose || 'Close');
    const closeIcon = doc.createElement('i');
    closeIcon.className = 'icon close';
    closeIcon.setAttribute('aria-hidden', 'true');
    closeBtn.appendChild(closeIcon);

    form.append(h2, closeBtn);

    const body = doc.createElement('div');
    body.id = 'detailBody';

    dialog.append(form, body);
    doc.body.appendChild(dialog);
  }

  dialog.classList.add('sc-modal');
  if (!dialog.__scDetailBound) {
    dialog.__scDetailBound = true;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    installLightDismissFallback(dialog);
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      win?.__scShellContext?.locks?.release?.(dialog, { restoreFocus: false, preserveScroll: true });
      win?.__scShellContext?.detachSearchVisualViewportIfIdle?.();
      win?.dispatchEvent?.(
        new win.CustomEvent('sc:overlay-close', {
          detail: { id: 'detail-dialog', reason: 'dismiss' },
        })
      );
      getModalCoordinator(doc)?.popModal('detail');
    });
  }

  return {
    detailDialog: dialog,
    detailTitle: doc.getElementById('detailTitle'),
    detailBody: doc.getElementById('detailBody'),
  };
}

function normalizePathNoSlash(pathname) {
  return String(pathname || '/')
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '') || '/';
}

export function openCompareModal(options = {}) {
  if (typeof document === 'undefined') return null;
  const doc = options.document || document;
  const baseUrl = getBaseUrl(options.baseUrl);
  const docLang = getLocaleCode(doc, options.locale);
  const strings = getStrings(doc, docLang, options.strings);

  const { detailDialog, detailTitle, detailBody } = ensureDetailDialog(doc, strings);
  if (!detailDialog || !detailTitle || !detailBody) return null;

  if (typeof options.onBeforeOpen === 'function') {
    options.onBeforeOpen();
  }

  const pinnedVersion =
    String(
      options.pinnedVersion ||
        (typeof window !== 'undefined' && window.__SC_SHELL_DATA__?.pinnedPython) ||
        doc.querySelector('.notebook .result samp')?.textContent ||
        doc.querySelector('[data-name="outputs-container"] .myst-jp-stream-output')?.textContent ||
        '3.12.14'
    ).trim() || '3.12.14';

  const localePrefix = docLang === 'en' ? '' : `/${docLang}`;
  const experimentPath = `${baseUrl}${localePrefix}/experiment/`;
  const setupHref = sanitizeSafeHref(`${experimentPath}#reproduce-locally`);

  detailBody.replaceChildren();
  detailTitle.textContent = strings.compareVersion || 'Compare version';

  const note = doc.createElement('p');
  note.textContent = `${strings.compareLocalNote || 'Local comparison only'} · Python ${pinnedVersion}`;

  const hint = doc.createElement('p');
  hint.id = 'sc-compare-hint';
  hint.className = 'sc-compare-hint';
  hint.textContent =
    strings.compareEmptyHint ||
    'Enter your Python version (for example 3.12.14 or 3.12.13).';

  const input = doc.createElement('input');
  input.type = 'search';
  input.placeholder = `Python ${pinnedVersion}`;
  input.setAttribute('aria-label', `Python ${pinnedVersion}`);
  input.setAttribute('aria-describedby', 'sc-compare-hint');
  input.autocomplete = 'off';
  input.setAttribute('autofocus', '');

  const out = doc.createElement('output');
  out.className = 'sc-compare-output';
  out.setAttribute('aria-live', 'polite');

  function appendSetupLink(container) {
    const setupLink = doc.createElement('a');
    setupLink.className = 'compare-setup-link';
    setupLink.href = setupHref;
    setupLink.textContent = strings.compareSetupCta || 'View environment setup →';
    setupLink.addEventListener('click', (event) => {
      if (detailDialog.open) {
        detailDialog.close();
      }
      const curPath = normalizePathNoSlash(window.location?.pathname);
      const targetPath = normalizePathNoSlash(experimentPath);
      if (curPath === targetPath || curPath === `${baseUrl}${localePrefix}/notebooks/experiment`) {
        const targetEl = doc.getElementById('reproduce-locally');
        if (targetEl) {
          event.preventDefault();
          const reduced =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
          if (window.history?.replaceState) {
            window.history.replaceState(null, '', '#reproduce-locally');
          } else {
            window.location.hash = '#reproduce-locally';
          }
          if (!targetEl.hasAttribute('tabindex')) {
            targetEl.setAttribute('tabindex', '-1');
          }
          targetEl.focus({ preventScroll: true });
        }
      }
    });
    container.appendChild(setupLink);
  }

  const versionPattern = /^\d+\.\d+(?:\.\d+)?(?:(?:a|b|rc)\d+|\.post\d+|\.dev\d+)?$/i;
  const incompletePattern = /^\d+(?:\.\d+)?$/;

  function appendCommandHint(container) {
    const cmdWrap = doc.createElement('div');
    cmdWrap.className = 'sc-compare-cmd-wrap';
    const cmdCode = doc.createElement('code');
    const cmdText = 'python3 --version';
    cmdCode.textContent = cmdText;
    const copyCmdBtn = doc.createElement('button');
    copyCmdBtn.type = 'button';
    copyCmdBtn.className = 'sc-compare-cmd-copy';
    const defaultLabel = strings.compareCopyCommand || 'Copy command';
    copyCmdBtn.textContent = defaultLabel;
    copyCmdBtn.setAttribute('aria-label', `${defaultLabel}: ${cmdText}`);
    copyCmdBtn.addEventListener('click', async () => {
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(cmdText);
          ok = true;
        }
      } catch {
        ok = false;
      }
      copyCmdBtn.textContent = ok ? strings.copied || 'Copied' : strings.copyFallback || 'Copy failed';
      setTimeout(() => {
        copyCmdBtn.textContent = defaultLabel;
      }, 2000);
    });
    cmdWrap.append(cmdCode, copyCmdBtn);
    container.appendChild(cmdWrap);
  }

  function evaluateComparison() {
    const rawOriginal = input.value.trim();
    const raw = rawOriginal.replace(/^(?:cpython|python)\s+/i, '').trim();
    out.replaceChildren();
    if (!raw) {
      return;
    }

    const status = doc.createElement('strong');
    status.className = 'sc-compare-status';
    const detail = doc.createElement('span');
    detail.className = 'sc-compare-detail';

    if (!versionPattern.test(raw) && !/^\d+$/.test(raw)) {
      status.classList.add('is-invalid', 'is-mismatch');
      status.textContent = strings.compareInvalidTitle || 'Unrecognized Python version format';
      detail.textContent = (
        strings.compareInvalidBody ||
        'Could not parse “{actual}” as a Python version. Expected a value like {required}.'
      )
        .replace('{actual}', rawOriginal)
        .replace('{required}', pinnedVersion);
      out.append(status, detail);
      appendSetupLink(out);
      return;
    }

    if (incompletePattern.test(raw)) {
      status.classList.add('is-incomplete');
      status.textContent = strings.compareIncompleteTitle || 'Incomplete Python version';
      detail.textContent = (
        strings.compareIncompleteBody ||
        'Python {actual} identifies the release series. Enter the complete version, including the patch number, to verify compatibility with Python {required}.'
      )
        .replace('{actual}', raw)
        .replace('{required}', pinnedVersion);
      out.append(status, detail);
      appendCommandHint(out);
      appendSetupLink(out);
      return;
    }

    if (raw === pinnedVersion) {
      status.classList.add('is-match');
      status.textContent = `✓ ${strings.compareMatchTitle || 'Python version match'}`;
      detail.textContent = (
        strings.compareMatchBody ||
        'Your version is {actual}. This matches the pinned {required} runtime.'
      )
        .replace('{actual}', raw)
        .replace('{required}', pinnedVersion);
      out.append(status, detail);
    } else {
      status.classList.add('is-mismatch');
      status.textContent = strings.compareMismatchTitle || 'Python version mismatch';
      detail.textContent = (
        strings.compareMismatchBody ||
        'Your version is {actual}. This notebook requires {required}.'
      )
        .replace('{actual}', raw)
        .replace('{required}', pinnedVersion);
      out.append(status, detail);
      appendSetupLink(out);
    }
  }

  input.addEventListener('input', evaluateComparison);
  evaluateComparison();

  detailBody.append(note, hint, input, out);
  if (!detailDialog.open) {
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const opener = options.opener || doc.activeElement;
    win?.dispatchEvent?.(new win.CustomEvent('sc:overlay-open', { detail: { id: 'detail-dialog', source: detailDialog } }));
    getModalCoordinator(doc)?.pushModal('detail', detailDialog, opener, () => {
      if (detailDialog.open) detailDialog.close();
    });
    detailDialog.showModal();
    win?.__scShellContext?.locks?.acquire?.(detailDialog, {
      allowScrollSelector: '#detailBody',
      triggerEl: opener,
    });
    win?.__scShellContext?.attachSearchVisualViewport?.();
  }
  detailBody.scrollTop = 0;
  detailDialog.scrollTop = 0;
  input.focus();
  return detailDialog;
}

export default {
  normalizeSearchText,
  sanitizeSafeHref,
  resolveMystSpaNavigationTarget,
  performMystSpaNavigate,
  installLightDismissFallback,
  getModalCoordinator,
  rankSearchResults,
  ensureFinderDialog,
  initSearchModal,
  openFinder,
  closeFinder,
  openCompareModal,
};
