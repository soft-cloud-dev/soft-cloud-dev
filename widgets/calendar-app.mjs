/**
 * SoftCloud Synced Personal Calendar AnyWidget (`/calendar/`)
 *
 * Provides Month / Week / Day views, timezone-safe event CRUD (with DST gap/overlap
 * advisories), offline IndexedDB caching + delta sync, conflict resolution, and
 * RFC 5545 .ics import/export. All user/synced strings are rendered via textContent.
 * Note: Sibling modules are dynamically imported from `${baseUrl}/widgets/*.mjs`
 * inside `render()` because MyST copies `{anywidget}` entry modules into `/build/`.
 */

const CAL_COPY = {
  en: {
    gateEyebrow: "FreeIPA Account Required",
    gateTitle: "Your personal calendar, synced with softcloud.dev",
    gateDesc: "Sign in with your {realm} FreeIPA account to create, edit, and synchronize events across your devices with offline support.",
    signInBtn: "Sign in with FreeIPA",
    prev: "Previous",
    next: "Next",
    today: "Today",
    viewMonth: "Month",
    viewWeek: "Week",
    viewDay: "Day",
    syncNow: "Sync now",
    importIcs: "Import .ics",
    exportIcs: "Export .ics",
    newEvent: "New event",
    syncSynced: "Synced",
    syncSyncing: "Syncing…",
    syncVerifying: "Verifying…",
    syncIdle: "Ready",
    syncOffline: "Offline ({count} pending)",
    syncOfflineNone: "Offline",
    syncError: "Sync error",
    lastSynced: "Last synced {time}",
    lastSyncedNone: "—",
    verifyingSession: "Checking your FreeIPA session…",
    conflictTitle: "Sync conflict for “{title}”",
    keepLocal: "Keep my version",
    useServer: "Use server version",
    moreCount: "+{count} more",
    allDay: "All day",
    noEvents: "No events scheduled for this day.",
    edit: "Edit",
    delete: "Delete",
    confirmDelete: "Confirm delete",
    cancel: "Cancel",
    save: "Save event",
    createTitle: "New event",
    editTitle: "Edit event",
    titleLabel: "Title",
    locationLabel: "Location",
    categoryLabel: "Category",
    startDateLabel: "Start date",
    startTimeLabel: "Start time",
    endDateLabel: "End date",
    endTimeLabel: "End time",
    timeZoneLabel: "Time zone",
    descLabel: "Description",
    dstGapWarn: "Warning: this local time falls in a Daylight Saving Time gap and will be adjusted.",
    dstOverlapWarn: "Note: this local time occurs twice during a Daylight Saving Time fallback.",
    invalidEnd: "End date/time must be after start date/time.",
    requiredTitle: "Please enter an event title.",
    importedToast: "Imported {count} event(s) from .ics.",
    importErrorToast: "Could not import .ics file: {msg}",
    exportedToast: "Exported {count} event(s) to .ics.",
    categories: { work: "Work", ops: "Ops", meeting: "Meeting", personal: "Personal" },
    timezoneAria: "Display time zone",
    detailsTitle: "Event details",
    closeDetails: "Close event details",
    whenLabel: "When",
    exportEvent: "Export .ics",
    versionLabel: "Sync version",
    updatedLabel: "Updated",
    uidLabel: "UID",
    diagnosticsLabel: "Sync details",
    moreActions: "More actions",
    syncDetailsAria: "Synchronization details",
    timeFormatAria: "Time format",
    format24h: "24h",
    format12h: "12h",
    deviceTzNote: "Device: {tz}",
    useDeviceTz: "Use device zone",
    pendingLabel: "Pending changes",
    accountLabel: "Account",
  },
  pl: {
    gateEyebrow: "Wymagane konto FreeIPA",
    gateTitle: "Twój kalendarz zsynchronizowany z softcloud.dev",
    gateDesc: "Zaloguj się kontem FreeIPA ({realm}), aby tworzyć, edytować i synchronizować wydarzenia między urządzeniami.",
    signInBtn: "Zaloguj się przez FreeIPA",
    prev: "Poprzedni",
    next: "Następny",
    today: "Dziś",
    viewMonth: "Miesiąc",
    viewWeek: "Tydzień",
    viewDay: "Dzień",
    syncNow: "Synchronizuj",
    importIcs: "Import .ics",
    exportIcs: "Eksport .ics",
    newEvent: "Nowe wydarzenie",
    syncSynced: "Zsynchronizowano",
    syncSyncing: "Synchronizacja…",
    syncVerifying: "Weryfikacja…",
    syncIdle: "Gotowy",
    syncOffline: "Offline ({count} oczekuje)",
    syncOfflineNone: "Offline",
    syncError: "Błąd synchronizacji",
    lastSynced: "Ostatnia synchr.: {time}",
    lastSyncedNone: "—",
    verifyingSession: "Sprawdzanie sesji FreeIPA…",
    conflictTitle: "Konflikt synchronizacji: „{title}”",
    keepLocal: "Zachowaj moją wersję",
    useServer: "Użyj wersji z serwera",
    moreCount: "+{count} więcej",
    allDay: "Cały dzień",
    noEvents: "Brak wydarzeń w tym dniu.",
    edit: "Edytuj",
    delete: "Usuń",
    confirmDelete: "Potwierdź usunięcie",
    cancel: "Anuluj",
    save: "Zapisz",
    createTitle: "Nowe wydarzenie",
    editTitle: "Edytuj wydarzenie",
    titleLabel: "Tytuł",
    locationLabel: "Lokalizacja",
    categoryLabel: "Kategoria",
    startDateLabel: "Data początkowa",
    startTimeLabel: "Godzina początkowa",
    endDateLabel: "Data końcowa",
    endTimeLabel: "Godzina końcowa",
    timeZoneLabel: "Strefa czasowa",
    descLabel: "Opis",
    dstGapWarn: "Uwaga: ten czas przypada na przerwę zmiany czasu (DST) i zostanie dostosowany.",
    dstOverlapWarn: "Uwaga: ten czas występuje dwukrotnie podczas cofnięcia zegara (DST).",
    invalidEnd: "Koniec wydarzenia musi następować po jego początku.",
    requiredTitle: "Wpisz tytuł wydarzenia.",
    importedToast: "Zaimportowano wydarzeń: {count}.",
    importErrorToast: "Błąd importu .ics: {msg}",
    exportedToast: "Wyeksportowano wydarzeń: {count}.",
    categories: { work: "Praca", ops: "Operacje", meeting: "Spotkanie", personal: "Prywatne" },
    timezoneAria: "Strefa czasowa",
    detailsTitle: "Szczegóły wydarzenia",
    closeDetails: "Zamknij szczegóły wydarzenia",
    whenLabel: "Kiedy",
    exportEvent: "Eksportuj .ics",
    versionLabel: "Wersja synchr.",
    updatedLabel: "Zaktualizowano",
    uidLabel: "UID",
    diagnosticsLabel: "Szczegóły synchronizacji",
    moreActions: "Więcej akcji",
    syncDetailsAria: "Szczegóły synchronizacji",
    timeFormatAria: "Format godziny",
    format24h: "24h",
    format12h: "12h",
    deviceTzNote: "Urządzenie: {tz}",
    useDeviceTz: "Użyj strefy urządzenia",
    pendingLabel: "Oczekujące zmiany",
    accountLabel: "Konto",
  },
  de: {
    gateEyebrow: "FreeIPA-Konto erforderlich",
    gateTitle: "Ihr persönlicher Kalender, synchronisiert mit softcloud.dev",
    gateDesc: "Melden Sie sich mit Ihrem {realm}-FreeIPA-Konto an, um Termine geräteübergreifend zu synchronisieren.",
    signInBtn: "Mit FreeIPA anmelden",
    prev: "Zurück",
    next: "Weiter",
    today: "Heute",
    viewMonth: "Monat",
    viewWeek: "Woche",
    viewDay: "Tag",
    syncNow: "Synchronisieren",
    importIcs: ".ics importieren",
    exportIcs: ".ics exportieren",
    newEvent: "Neuer Termin",
    syncSynced: "Synchronisiert",
    syncSyncing: "Synchronisiere…",
    syncVerifying: "Prüfe…",
    syncIdle: "Bereit",
    syncOffline: "Offline ({count} ausstehend)",
    syncOfflineNone: "Offline",
    syncError: "Sync-Fehler",
    lastSynced: "Zuletzt synchronisiert: {time}",
    lastSyncedNone: "—",
    verifyingSession: "FreeIPA-Sitzung wird geprüft…",
    conflictTitle: "Konflikt für „{title}“",
    keepLocal: "Meine Version behalten",
    useServer: "Serverversion nutzen",
    moreCount: "+{count} weitere",
    allDay: "Ganztägig",
    noEvents: "Keine Termine an diesem Tag.",
    edit: "Bearbeiten",
    delete: "Löschen",
    confirmDelete: "Löschen bestätigen",
    cancel: "Abbrechen",
    save: "Speichern",
    createTitle: "Neuer Termin",
    editTitle: "Termin bearbeiten",
    titleLabel: "Titel",
    locationLabel: "Ort",
    categoryLabel: "Kategorie",
    startDateLabel: "Startdatum",
    startTimeLabel: "Startzeit",
    endDateLabel: "Enddatum",
    endTimeLabel: "Endzeit",
    timeZoneLabel: "Zeitzone",
    descLabel: "Beschreibung",
    dstGapWarn: "Warnung: Diese Uhrzeit liegt in einer Sommerzeit-Lücke und wird angepasst.",
    dstOverlapWarn: "Hinweis: Diese Uhrzeit kommt bei der Zeitumstellung zweimal vor.",
    invalidEnd: "Das Ende muss nach dem Start liegen.",
    requiredTitle: "Bitte geben Sie einen Titel ein.",
    importedToast: "{count} Termin(e) importiert.",
    importErrorToast: "Import fehlgeschlagen: {msg}",
    exportedToast: "{count} Termin(e) exportiert.",
    categories: { work: "Arbeit", ops: "Ops", meeting: "Meeting", personal: "Privat" },
    timezoneAria: "Zeitzone",
    detailsTitle: "Termindetails",
    closeDetails: "Termindetails schließen",
    whenLabel: "Wann",
    exportEvent: ".ics exportieren",
    versionLabel: "Sync-Version",
    updatedLabel: "Aktualisiert",
    uidLabel: "UID",
    diagnosticsLabel: "Sync-Details",
    moreActions: "Weitere Aktionen",
    syncDetailsAria: "Synchronisierungsdetails",
    timeFormatAria: "Zeitformat",
    format24h: "24h",
    format12h: "12h",
    deviceTzNote: "Gerät: {tz}",
    useDeviceTz: "Gerätezeitzone nutzen",
    pendingLabel: "Ausstehende Änderungen",
    accountLabel: "Konto",
  },
  es: {
    gateEyebrow: "Cuenta FreeIPA requerida",
    gateTitle: "Tu calendario personal sincronizado con softcloud.dev",
    gateDesc: "Inicia sesión con tu cuenta FreeIPA de {realm} para sincronizar tus eventos entre dispositivos.",
    signInBtn: "Iniciar sesión con FreeIPA",
    prev: "Anterior",
    next: "Siguiente",
    today: "Hoy",
    viewMonth: "Mes",
    viewWeek: "Semana",
    viewDay: "Día",
    syncNow: "Sincronizar",
    importIcs: "Importar .ics",
    exportIcs: "Exportar .ics",
    newEvent: "Nuevo evento",
    syncSynced: "Sincronizado",
    syncSyncing: "Sincronizando…",
    syncVerifying: "Verificando…",
    syncIdle: "Listo",
    syncOffline: "Sin conexión ({count} pendiente)",
    syncOfflineNone: "Sin conexión",
    syncError: "Error de sincronización",
    lastSynced: "Última sincr.: {time}",
    lastSyncedNone: "—",
    verifyingSession: "Comprobando tu sesión de FreeIPA…",
    conflictTitle: "Conflicto en «{title}»",
    keepLocal: "Conservar mi versión",
    useServer: "Usar versión del servidor",
    moreCount: "+{count} más",
    allDay: "Todo el día",
    noEvents: "No hay eventos programados.",
    edit: "Editar",
    delete: "Eliminar",
    confirmDelete: "Confirmar eliminación",
    cancel: "Cancelar",
    save: "Guardar",
    createTitle: "Nuevo evento",
    editTitle: "Editar evento",
    titleLabel: "Título",
    locationLabel: "Ubicación",
    categoryLabel: "Categoría",
    startDateLabel: "Fecha inicio",
    startTimeLabel: "Hora inicio",
    endDateLabel: "Fecha fin",
    endTimeLabel: "Hora fin",
    timeZoneLabel: "Zona horaria",
    descLabel: "Descripción",
    dstGapWarn: "Aviso: esta hora cae en un salto de horario de verano y se ajustará.",
    dstOverlapWarn: "Nota: esta hora se repite durante el cambio de horario.",
    invalidEnd: "La fecha/hora de fin debe ser posterior al inicio.",
    requiredTitle: "Introduce un título.",
    importedToast: "Importados {count} evento(s).",
    importErrorToast: "Error al importar .ics: {msg}",
    exportedToast: "Exportados {count} evento(s).",
    categories: { work: "Trabajo", ops: "Ops", meeting: "Reunión", personal: "Personal" },
    timezoneAria: "Zona horaria",
    detailsTitle: "Detalles del evento",
    closeDetails: "Cerrar detalles del evento",
    whenLabel: "Cuándo",
    exportEvent: "Exportar .ics",
    versionLabel: "Versión sincr.",
    updatedLabel: "Actualizado",
    uidLabel: "UID",
    diagnosticsLabel: "Detalles de sincronización",
    moreActions: "Más acciones",
    syncDetailsAria: "Detalles de sincronización",
    timeFormatAria: "Formato de hora",
    format24h: "24h",
    format12h: "12h",
    deviceTzNote: "Dispositivo: {tz}",
    useDeviceTz: "Usar zona del dispositivo",
    pendingLabel: "Cambios pendientes",
    accountLabel: "Cuenta",
  },
  fr: {
    gateEyebrow: "Compte FreeIPA requis",
    gateTitle: "Votre calendrier personnel synchronisé avec softcloud.dev",
    gateDesc: "Connectez-vous avec votre compte FreeIPA {realm} pour synchroniser vos événements.",
    signInBtn: "Se connecter avec FreeIPA",
    prev: "Précédent",
    next: "Suivant",
    today: "Aujourd’hui",
    viewMonth: "Mois",
    viewWeek: "Semaine",
    viewDay: "Jour",
    syncNow: "Synchroniser",
    importIcs: "Importer .ics",
    exportIcs: "Exporter .ics",
    newEvent: "Nouvel événement",
    syncSynced: "Synchronisé",
    syncSyncing: "Synchronisation…",
    syncVerifying: "Vérification…",
    syncIdle: "Prêt",
    syncOffline: "Hors ligne ({count} en attente)",
    syncOfflineNone: "Hors ligne",
    syncError: "Erreur de sync",
    lastSynced: "Dernière sync : {time}",
    lastSyncedNone: "—",
    verifyingSession: "Vérification de votre session FreeIPA…",
    conflictTitle: "Conflit pour « {title} »",
    keepLocal: "Garder ma version",
    useServer: "Utiliser la version serveur",
    moreCount: "+{count} autres",
    allDay: "Journée",
    noEvents: "Aucun événement prévu.",
    edit: "Modifier",
    delete: "Supprimer",
    confirmDelete: "Confirmer",
    cancel: "Annuler",
    save: "Enregistrer",
    createTitle: "Nouvel événement",
    editTitle: "Modifier l’événement",
    titleLabel: "Titre",
    locationLabel: "Lieu",
    categoryLabel: "Catégorie",
    startDateLabel: "Date de début",
    startTimeLabel: "Heure de début",
    endDateLabel: "Date de fin",
    endTimeLabel: "Heure de fin",
    timeZoneLabel: "Fuseau horaire",
    descLabel: "Description",
    dstGapWarn: "Attention : cette heure tombe dans un saut d’heure d’été et sera ajustée.",
    dstOverlapWarn: "Note : cette heure se produit deux fois lors du changement d’heure.",
    invalidEnd: "La fin doit être postérieure au début.",
    requiredTitle: "Saisissez un titre.",
    importedToast: "{count} événement(s) importé(s).",
    importErrorToast: "Échec de l’import .ics : {msg}",
    exportedToast: "{count} événement(s) exporté(s).",
    categories: { work: "Travail", ops: "Ops", meeting: "Réunion", personal: "Personnel" },
    timezoneAria: "Fuseau horaire",
    detailsTitle: "Détails de l’événement",
    closeDetails: "Fermer les détails de l’événement",
    whenLabel: "Quand",
    exportEvent: "Exporter .ics",
    versionLabel: "Version sync",
    updatedLabel: "Mis à jour",
    uidLabel: "UID",
    diagnosticsLabel: "Détails de sync",
    moreActions: "Plus d’actions",
    syncDetailsAria: "Détails de synchronisation",
    timeFormatAria: "Format d’heure",
    format24h: "24h",
    format12h: "12h",
    deviceTzNote: "Appareil : {tz}",
    useDeviceTz: "Utiliser le fuseau local",
    pendingLabel: "Modifications en attente",
    accountLabel: "Compte",
  },
};

function getLocale() {
  const raw = document.documentElement?.getAttribute("lang") || "en";
  const code = String(raw).trim().toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(CAL_COPY, code) ? code : "en";
}

function getCopy() {
  return CAL_COPY[getLocale()] || CAL_COPY.en;
}

function fmt(tpl, vars = {}) {
  return String(tpl || "").replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ""));
}

function isCalendarDarkMode(doc, targetEl) {
  if (!doc) return false;
  const docEl = doc.documentElement;
  const body = doc.body;

  if (
    docEl?.classList?.contains("dark") ||
    body?.classList?.contains("dark") ||
    docEl?.getAttribute?.("data-theme") === "dark" ||
    docEl?.getAttribute?.("data-mode") === "dark" ||
    body?.getAttribute?.("data-theme") === "dark" ||
    body?.getAttribute?.("data-mode") === "dark"
  ) {
    return true;
  }
  if (
    docEl?.classList?.contains("light") ||
    body?.classList?.contains("light") ||
    docEl?.getAttribute?.("data-theme") === "light" ||
    docEl?.getAttribute?.("data-mode") === "light" ||
    body?.getAttribute?.("data-theme") === "light" ||
    body?.getAttribute?.("data-mode") === "light"
  ) {
    return false;
  }

  const host = targetEl?.host || targetEl?.getRootNode?.()?.host;
  const ancestor = (host || targetEl)?.parentElement?.closest?.(
    ".dark, .light, [data-theme], [data-mode], [data-theme-mode]"
  );
  if (ancestor) {
    if (
      ancestor.classList.contains("dark") ||
      ancestor.getAttribute("data-theme") === "dark" ||
      ancestor.getAttribute("data-mode") === "dark" ||
      ancestor.getAttribute("data-theme-mode") === "dark"
    ) {
      return true;
    }
    if (
      ancestor.classList.contains("light") ||
      ancestor.getAttribute("data-theme") === "light" ||
      ancestor.getAttribute("data-mode") === "light" ||
      ancestor.getAttribute("data-theme-mode") === "light"
    ) {
      return false;
    }
  }

  try {
    return Boolean(window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
  } catch {
    return false;
  }
}

function ensureCalendarStylesheet(baseUrl, targetEl) {
  const href = `${baseUrl}/static/calendar.css`;
  const rootNode = targetEl?.getRootNode?.();
  if (rootNode && rootNode !== document && typeof rootNode.querySelectorAll === "function") {
    const existingInShadow = Array.from(rootNode.querySelectorAll('link[rel="stylesheet"]')).some(
      (l) => (l.getAttribute("href") || "").endsWith("/static/calendar.css")
    );
    if (!existingInShadow) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      rootNode.prepend(link);
    }
    return;
  }
  const existing = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some((l) =>
    (l.getAttribute("href") || "").endsWith("/static/calendar.css")
  );
  if (!existing) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }
}

const AUTH_UI_HINT_KEY = "sc-auth-ui-hint-v1";
const AUTH_UI_HINT_MAX_AGE_MS = 15 * 60 * 1000;

function readValidAuthHint(authState, authClientObj) {
  const parseHint = (raw) => {
    if (!raw || typeof raw !== "object") return null;
    if (raw.status !== "authenticated") return null;
    const uid = typeof raw.uid === "string" ? raw.uid.trim() : "";
    const principal = typeof raw.principal === "string" ? raw.principal.trim() : "";
    const displayName = typeof raw.displayName === "string" ? raw.displayName.trim() : uid;
    if (!uid || !principal) return null;
    if (typeof raw.cachedAt !== "number" || !Number.isFinite(raw.cachedAt) || raw.cachedAt <= 0) {
      return null;
    }
    const now = Date.now();
    if (raw.cachedAt > now + 60_000 || now - raw.cachedAt >= AUTH_UI_HINT_MAX_AGE_MS) {
      return null;
    }
    let expiresAt = null;
    if (raw.expiresAt != null && raw.expiresAt !== "") {
      const expStr = String(raw.expiresAt).trim();
      const expMs = Date.parse(expStr);
      if (!Number.isFinite(expMs) || expMs <= now) return null;
      expiresAt = expStr;
    }
    return {
      status: "authenticated",
      uid,
      displayName: displayName || uid,
      principal,
      expiresAt,
      cachedAt: raw.cachedAt,
    };
  };

  const fromClient = parseHint(authState?.uiHint || authClientObj?.getUiHint?.() || null);
  if (fromClient) return fromClient;
  try {
    const rawStr = window.sessionStorage?.getItem?.(AUTH_UI_HINT_KEY);
    if (!rawStr) return null;
    return parseHint(JSON.parse(rawStr));
  } catch {
    return null;
  }
}

function getEffectiveAuthStatus(authState) {
  if (
    authState?.status === "unresolved" ||
    authState?.status === "authenticated" ||
    authState?.status === "unauthenticated" ||
    authState?.status === "error"
  ) {
    return authState.status;
  }
  if (!authState?.checked) return "unresolved";
  if (authState.authenticated && authState.user) return "authenticated";
  if (authState.error) return "error";
  return "unauthenticated";
}

function installLightDismissFallback(dialogEl) {
  if (!dialogEl || "closedBy" in HTMLDialogElement.prototype) return;
  const isOutside = (event) => {
    const rect = dialogEl.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };
  let pressedOutside = false;
  dialogEl.addEventListener("pointerdown", (event) => {
    pressedOutside = event.target === dialogEl && isOutside(event);
  });
  dialogEl.addEventListener("pointerup", (event) => {
    if (pressedOutside && event.target === dialogEl && isOutside(event)) {
      dialogEl.close();
    }
    pressedOutside = false;
  });
}

const VIEWS = ["month", "week", "day"];
let nextViewId = 0;

function render({ model, el, signal }) {
  if (signal?.aborted) return;
  const baseUrl = String(window.__SC_ROOT_BASE_URL__ || "").replace(/\/+$/, "");
  ensureCalendarStylesheet(baseUrl, el);

  const RESERVED_MIN_HEIGHT = "clamp(620px, 76dvh, 760px)";
  el.style.minHeight = RESERVED_MIN_HEIGHT;

  const root = document.createElement("div");
  root.className = "sc-cal";
  root.style.minHeight = RESERVED_MIN_HEIGHT;
  el.replaceChildren(root);

  function syncTheme() {
    const targetDoc = root.ownerDocument || document;
    const isDark = isCalendarDarkMode(targetDoc, el);
    root.setAttribute("data-theme", isDark ? "dark" : "light");
    root.style.colorScheme = isDark ? "dark" : "light";
  }
  syncTheme();

  let themeObserver = null;
  if (typeof MutationObserver !== "undefined") {
    const targetDoc = root.ownerDocument || document;
    themeObserver = new MutationObserver(() => syncTheme());
    if (targetDoc.documentElement) {
      themeObserver.observe(targetDoc.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-mode", "style"],
      });
    }
    if (targetDoc.body && targetDoc.body !== targetDoc.documentElement) {
      themeObserver.observe(targetDoc.body, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-mode", "style"],
      });
    }
  }
  let colorSchemeMql = null;
  const onColorSchemeChange = () => syncTheme();
  try {
    colorSchemeMql = window.matchMedia?.("(prefers-color-scheme: dark)") || null;
    colorSchemeMql?.addEventListener?.("change", onColorSchemeChange);
  } catch {
    colorSchemeMql = null;
  }

  // Embedded outputs must not read or overwrite the handbook's session preference.
  const siteRoute = /\/calendar(?:\/index\.html|\/|\.html)?$/.test(location.pathname);
  const initial = model?.get?.("view");
  let view = { current: VIEWS.includes(initial) ? initial : "month" };
  const mode = model?.get?.("viewSwitcher") ?? window.__SC_CALENDAR_VIEW_SWITCHER__ ??
    (siteRoute ? "alpine" : "legacy");
  if (siteRoute) {
    try {
      const saved = window.sessionStorage.getItem("sc-cal-view");
      if (VIEWS.includes(saved)) view.current = saved;
    } catch { /* Storage is optional. */ }
  }
  let releaseView;
  const listeners = new AbortController();

  let getSharedAuthClient;
  let createCalendarStore;
  let addDaysToKey;
  let addMonthsToKey;
  let buildMonthGrid;
  let buildWeekDays;
  let detectDstTransition;
  let eventBoundaryToZonedInput;
  let eventOccursOnDay;
  let formatFullDateHeading;
  let formatMonthHeading;
  let formatTimeLabel;
  let formatTimeZoneOffsetLabel;
  let getLocalTimeZone;
  let getTodayKey;
  let getWeekdayLabels;
  let listTimeZones;
  let parseDateParts;
  let zonedDateTimeToIso;
  let downloadIcsFile;
  let parseIcsToEvents;
  let serializeEventsToIcs;
  let initSiteAccountMenu;

  let displayTimeZone = "UTC";
  let userSelectedTimeZone = false;
  let timeFormat = "24h";
  if (siteRoute) {
    try {
      const savedFmt = window.localStorage.getItem("sc-cal-time-format");
      if (savedFmt === "12h" || savedFmt === "24h") timeFormat = savedFmt;
      const savedTz = window.sessionStorage.getItem("sc-cal-tz");
      if (savedTz) {
        displayTimeZone = savedTz;
        userSelectedTimeZone = true;
      }
    } catch { /* Storage is optional. */ }
  }
  let anchorDateKey = new Date().toISOString().slice(0, 10);
  let selectedDateKey = anchorDateKey;
  let disposed = false;
  let authClient = null;
  let store = null;
  let syncTimer = null;
  let toastMessage = "";
  let toastTimer = null;
  let editorDialog = null;
  let cleanupEditorViewport = null;
  let selectedEventId = null;
  let deleteArmedEventId = null;
  let canMutate = false;

  function selectEvent(evt) {
    selectedEventId = evt ? evt.id : null;
    deleteArmedEventId = null;
    paint();
  }

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".ics,text/calendar";
  fileInput.hidden = true;
  root.appendChild(fileInput);

  function setToast(msg) {
    toastMessage = msg;
    clearTimeout(toastTimer);
    const toastEl = root.querySelector(".sc-cal-toast");
    if (toastEl) toastEl.textContent = msg;
    toastTimer = setTimeout(() => {
      toastMessage = "";
      const cur = root.querySelector(".sc-cal-toast");
      if (cur) cur.textContent = "";
    }, 5_000);
  }

  function stepAnchor(delta) {
    if (view.current === "month") {
      anchorDateKey = addMonthsToKey(anchorDateKey, delta);
    } else if (view.current === "week") {
      anchorDateKey = addDaysToKey(anchorDateKey, delta * 7);
    } else {
      anchorDateKey = addDaysToKey(anchorDateKey, delta);
    }
    paint();
  }

  function setView(nextView) {
    if (disposed || !VIEWS.includes(nextView) || nextView === view.current) return;
    view.current = nextView;
    if (!releaseView) reflectView(nextView);
    if (siteRoute) {
      try {
        window.sessionStorage.setItem("sc-cal-view", nextView);
      } catch { /* Storage is optional. */ }
    }
    paint();
  }

  function openEditor({ event = null, defaultDate = anchorDateKey } = {}) {
    if (!canMutate) return;
    if (cleanupEditorViewport) {
      cleanupEditorViewport();
      cleanupEditorViewport = null;
    }
    if (editorDialog) editorDialog.remove();
    const copy = getCopy();
    const isEdit = Boolean(event);

    const dialog = document.createElement("dialog");
    dialog.className = "sc-cal-dialog";
    dialog.setAttribute("closedby", "any");
    dialog.setAttribute("aria-labelledby", "sc-cal-editor-title");
    editorDialog = dialog;

    const inner = document.createElement("div");
    inner.className = "sc-cal-dialog__inner";

    const head = document.createElement("div");
    head.className = "sc-cal-dialog__head";
    const h2 = document.createElement("h2");
    h2.id = "sc-cal-editor-title";
    h2.textContent = isEdit ? copy.editTitle : copy.createTitle;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sc-cal-btn sc-cal-dialog__close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", copy.cancel);
    closeBtn.addEventListener("click", () => dialog.close());
    head.append(h2, closeBtn);

    const form = document.createElement("form");
    form.className = "sc-cal-form";

    const body = document.createElement("div");
    body.className = "sc-cal-dialog__body";

    const errorBanner = document.createElement("div");
    errorBanner.className = "sc-cal-form-error";
    errorBanner.setAttribute("role", "alert");
    errorBanner.hidden = true;

    const dstWarn = document.createElement("div");
    dstWarn.className = "sc-cal-form-note";
    dstWarn.hidden = true;

    // Title
    const titleField = document.createElement("div");
    titleField.className = "sc-cal-field";
    const titleLabel = document.createElement("label");
    titleLabel.htmlFor = "sc-cal-f-title";
    titleLabel.textContent = copy.titleLabel;
    const titleInput = document.createElement("input");
    titleInput.id = "sc-cal-f-title";
    titleInput.type = "text";
    titleInput.required = true;
    titleInput.maxLength = 200;
    titleInput.value = event?.title || "";
    titleField.append(titleLabel, titleInput);

    // All-day toggle
    const allDayWrap = document.createElement("label");
    allDayWrap.className = "sc-cal-check";
    const allDayInput = document.createElement("input");
    allDayInput.type = "checkbox";
    allDayInput.checked = Boolean(event?.allDay);
    allDayWrap.append(allDayInput, document.createTextNode(copy.allDay));

    // Boundaries
    const startInit = event
      ? eventBoundaryToZonedInput(event.start, event.allDay, event.timeZone || displayTimeZone)
      : { date: defaultDate, time: "09:00" };
    const endInit = event
      ? eventBoundaryToZonedInput(event.end, event.allDay, event.timeZone || displayTimeZone)
      : { date: defaultDate, time: "10:00" };
    if (isEdit && event.allDay && endInit.date > startInit.date) {
      endInit.date = addDaysToKey(endInit.date, -1);
    }

    const startRow = document.createElement("div");
    startRow.className = "sc-cal-row";
    const sDateField = document.createElement("div");
    sDateField.className = "sc-cal-field";
    const sDateLabel = document.createElement("label");
    sDateLabel.htmlFor = "sc-cal-f-sdate";
    sDateLabel.textContent = copy.startDateLabel;
    const sDateInput = document.createElement("input");
    sDateInput.id = "sc-cal-f-sdate";
    sDateInput.type = "date";
    sDateInput.required = true;
    sDateInput.value = startInit.date;
    sDateField.append(sDateLabel, sDateInput);

    const sTimeField = document.createElement("div");
    sTimeField.className = "sc-cal-field";
    const sTimeLabel = document.createElement("label");
    sTimeLabel.htmlFor = "sc-cal-f-stime";
    sTimeLabel.textContent = copy.startTimeLabel;
    const sTimeInput = document.createElement("input");
    sTimeInput.id = "sc-cal-f-stime";
    sTimeInput.type = "time";
    sTimeInput.value = startInit.time;
    sTimeField.append(sTimeLabel, sTimeInput);
    startRow.append(sDateField, sTimeField);

    const endRow = document.createElement("div");
    endRow.className = "sc-cal-row";
    const eDateField = document.createElement("div");
    eDateField.className = "sc-cal-field";
    const eDateLabel = document.createElement("label");
    eDateLabel.htmlFor = "sc-cal-f-edate";
    eDateLabel.textContent = copy.endDateLabel;
    const eDateInput = document.createElement("input");
    eDateInput.id = "sc-cal-f-edate";
    eDateInput.type = "date";
    eDateInput.required = true;
    eDateInput.value = endInit.date;
    eDateField.append(eDateLabel, eDateInput);

    const eTimeField = document.createElement("div");
    eTimeField.className = "sc-cal-field";
    const eTimeLabel = document.createElement("label");
    eTimeLabel.htmlFor = "sc-cal-f-etime";
    eTimeLabel.textContent = copy.endTimeLabel;
    const eTimeInput = document.createElement("input");
    eTimeInput.id = "sc-cal-f-etime";
    eTimeInput.type = "time";
    eTimeInput.value = endInit.time;
    eTimeField.append(eTimeLabel, eTimeInput);
    endRow.append(eDateField, eTimeField);

    // Time zone & Category
    const metaRow = document.createElement("div");
    metaRow.className = "sc-cal-row";
    const tzField = document.createElement("div");
    tzField.className = "sc-cal-field";
    const tzLabel = document.createElement("label");
    tzLabel.htmlFor = "sc-cal-f-tz";
    tzLabel.textContent = copy.timeZoneLabel;
    const tzSelect = document.createElement("select");
    tzSelect.id = "sc-cal-f-tz";
    const selectedTz = event?.timeZone || displayTimeZone;
    for (const tz of listTimeZones(selectedTz)) {
      const opt = document.createElement("option");
      opt.value = tz;
      opt.textContent = tz;
      if (tz === selectedTz) opt.selected = true;
      tzSelect.appendChild(opt);
    }
    tzField.append(tzLabel, tzSelect);

    const catField = document.createElement("div");
    catField.className = "sc-cal-field";
    const catLabel = document.createElement("label");
    catLabel.htmlFor = "sc-cal-f-cat";
    catLabel.textContent = copy.categoryLabel;
    const catSelect = document.createElement("select");
    catSelect.id = "sc-cal-f-cat";
    for (const [k, label] of Object.entries(copy.categories)) {
      const opt = document.createElement("option");
      opt.value = k;
      opt.textContent = label;
      if ((event?.category || "work") === k) opt.selected = true;
      catSelect.appendChild(opt);
    }
    catField.append(catLabel, catSelect);
    metaRow.append(tzField, catField);

    // Location & Description
    const locField = document.createElement("div");
    locField.className = "sc-cal-field";
    const locLabel = document.createElement("label");
    locLabel.htmlFor = "sc-cal-f-loc";
    locLabel.textContent = copy.locationLabel;
    const locInput = document.createElement("input");
    locInput.id = "sc-cal-f-loc";
    locInput.type = "text";
    locInput.maxLength = 400;
    locInput.value = event?.location || "";
    locField.append(locLabel, locInput);

    const descField = document.createElement("div");
    descField.className = "sc-cal-field";
    const descLabel = document.createElement("label");
    descLabel.htmlFor = "sc-cal-f-desc";
    descLabel.textContent = copy.descLabel;
    const descInput = document.createElement("textarea");
    descInput.id = "sc-cal-f-desc";
    descInput.maxLength = 4000;
    descInput.value = event?.description || "";
    descField.append(descLabel, descInput);

    function syncAllDayVisibility() {
      const hideTime = allDayInput.checked;
      sTimeField.hidden = hideTime;
      eTimeField.hidden = hideTime;
      updateDstAdvisory();
    }

    function updateDstAdvisory() {
      if (allDayInput.checked) {
        dstWarn.hidden = true;
        return;
      }
      const res = detectDstTransition(sDateInput.value, sTimeInput.value, tzSelect.value);
      if (res.hasConflict) {
        dstWarn.textContent = res.kind === "gap" ? copy.dstGapWarn : copy.dstOverlapWarn;
        dstWarn.hidden = false;
      } else {
        dstWarn.hidden = true;
      }
    }

    allDayInput.addEventListener("change", syncAllDayVisibility);
    sDateInput.addEventListener("change", updateDstAdvisory);
    sTimeInput.addEventListener("change", updateDstAdvisory);
    tzSelect.addEventListener("change", updateDstAdvisory);
    syncAllDayVisibility();

    // Footer buttons
    const foot = document.createElement("div");
    foot.className = "sc-cal-dialog__foot";
    if (isEdit) {
      let armedDelete = false;
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "sc-cal-btn sc-cal-btn--danger";
      delBtn.textContent = copy.delete;
      delBtn.addEventListener("click", async () => {
        if (!armedDelete) {
          armedDelete = true;
          delBtn.textContent = copy.confirmDelete;
          return;
        }
        await store.deleteEvent(event.id);
        if (selectedEventId === event.id) {
          selectedEventId = null;
          deleteArmedEventId = null;
        }
        dialog.close();
      });
      foot.appendChild(delBtn);
    }

    const footRight = document.createElement("div");
    footRight.className = "sc-cal-dialog__foot-right";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "sc-cal-btn";
    cancelBtn.textContent = copy.cancel;
    cancelBtn.addEventListener("click", () => dialog.close());
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "sc-cal-btn sc-cal-btn--primary";
    saveBtn.textContent = copy.save;
    footRight.append(cancelBtn, saveBtn);
    foot.appendChild(footRight);

    body.append(
      errorBanner,
      titleField,
      allDayWrap,
      startRow,
      endRow,
      dstWarn,
      metaRow,
      locField,
      descField
    );
    form.append(body, foot);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBanner.hidden = true;
      const title = titleInput.value.trim();
      if (!title) {
        errorBanner.textContent = copy.requiredTitle;
        errorBanner.hidden = false;
        titleInput.focus();
        return;
      }
      const isAllDay = allDayInput.checked;
      let startIso;
      let endIso;
      if (isAllDay) {
        if (eDateInput.value < sDateInput.value) {
          errorBanner.textContent = copy.invalidEnd;
          errorBanner.hidden = false;
          return;
        }
        startIso = sDateInput.value;
        // RFC 5545 exclusive end date for all-day events
        endIso = addDaysToKey(eDateInput.value, 1);
      } else {
        startIso = zonedDateTimeToIso(sDateInput.value, sTimeInput.value || "09:00", tzSelect.value);
        endIso = zonedDateTimeToIso(eDateInput.value, eTimeInput.value || "10:00", tzSelect.value);
        if (Date.parse(endIso) <= Date.parse(startIso)) {
          errorBanner.textContent = copy.invalidEnd;
          errorBanner.hidden = false;
          return;
        }
      }

      try {
        await store.upsertEvent({
          id: event?.id,
          uid: event?.uid,
          title,
          allDay: isAllDay,
          start: startIso,
          end: endIso,
          timeZone: tzSelect.value,
          category: catSelect.value,
          location: locInput.value.trim(),
          description: descInput.value,
        });
        dialog.close();
      } catch (err) {
        errorBanner.textContent = err?.message || copy.syncError;
        errorBanner.hidden = false;
      }
    });

    inner.append(head, form);
    dialog.appendChild(inner);
    root.appendChild(dialog);
    installLightDismissFallback(dialog);

    const scrollActiveIntoView = () => {
      if (!dialog.open) return;
      const rootNode = root.getRootNode?.();
      const active =
        (rootNode && rootNode !== document ? rootNode.activeElement : null) ||
        document.activeElement;
      if (active && body.contains(active) && typeof active.scrollIntoView === "function") {
        requestAnimationFrame(() => {
          if (dialog.open) {
            active.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        });
      }
    };

    const updateVisualViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const avail = Math.max(240, Math.floor(vv.height - 20));
      dialog.style.setProperty("--sc-cal-vvh", `${avail}px`);
      if (vv.height < window.innerHeight - 60) {
        dialog.style.marginTop = `${Math.max(10, Math.round((vv.offsetTop || 0) + 10))}px`;
        dialog.style.marginBottom = "auto";
      } else {
        dialog.style.marginTop = "";
        dialog.style.marginBottom = "";
      }
      scrollActiveIntoView();
    };

    const onFocusIn = () => scrollActiveIntoView();
    const vv = window.visualViewport;
    vv?.addEventListener?.("resize", updateVisualViewport);
    vv?.addEventListener?.("scroll", updateVisualViewport);
    body.addEventListener("focusin", onFocusIn);

    cleanupEditorViewport = () => {
      vv?.removeEventListener?.("resize", updateVisualViewport);
      vv?.removeEventListener?.("scroll", updateVisualViewport);
      body.removeEventListener("focusin", onFocusIn);
      dialog.style.marginTop = "";
      dialog.style.marginBottom = "";
      dialog.style.maxHeight = "";
      dialog.style.removeProperty("--sc-cal-vvh");
    };

    dialog.addEventListener("close", () => {
      if (cleanupEditorViewport) {
        cleanupEditorViewport();
        cleanupEditorViewport = null;
      }
      dialog.remove();
      if (editorDialog === dialog) editorDialog = null;
    });
    dialog.showModal();
    updateVisualViewport();
    titleInput.focus();
  }

  fileInput.addEventListener("change", async () => {
    const copy = getCopy();
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file || !store || !canMutate) return;
    try {
      const text = await file.text();
      const drafts = parseIcsToEvents(text, displayTimeZone);
      const imported = await store.importEvents(drafts);
      setToast(fmt(copy.importedToast, { count: imported.length }));
    } catch (err) {
      setToast(fmt(copy.importErrorToast, { msg: err?.message || "Invalid file" }));
    }
  });

  function renderHeadingLabel(key) {
    const locale = getLocale();
    if (key === "month") return formatMonthHeading(anchorDateKey, locale);
    if (key === "day") return formatFullDateHeading(anchorDateKey, locale);
    const days = buildWeekDays(anchorDateKey, 1);
    const first = parseDateParts(days[0]);
    const last = parseDateParts(days[6]);
    const fShort = new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short", day: "numeric" });
    const fEnd = new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
    return `${fShort.format(new Date(Date.UTC(first.year, first.month - 1, first.day, 12)))} – ${fEnd.format(new Date(Date.UTC(last.year, last.month - 1, last.day, 12)))}`;
  }

  function formatEventWhenSummary(evt, locale, copy) {
    if (evt.allDay) {
      const s = String(evt.start || "").slice(0, 10);
      const rawEnd = String(evt.end || s).slice(0, 10);
      const endIncl = rawEnd > s ? addDaysToKey(rawEnd, -1) : s;
      const startLabel = formatFullDateHeading(s, locale);
      if (endIncl === s) return `${startLabel} · ${copy.allDay}`;
      return `${startLabel} – ${formatFullDateHeading(endIncl, locale)} · ${copy.allDay}`;
    }
    const startDate = eventBoundaryToZonedInput(evt.start, false, displayTimeZone).date;
    const endDate = eventBoundaryToZonedInput(evt.end, false, displayTimeZone).date;
    const startTime = formatTimeLabel(evt.start, displayTimeZone, locale, timeFormat);
    const endTime = formatTimeLabel(evt.end, displayTimeZone, locale, timeFormat);
    const tzTag = formatTimeZoneOffsetLabel ? ` (${formatTimeZoneOffsetLabel(displayTimeZone, evt.start)})` : "";
    if (startDate === endDate) {
      return `${formatFullDateHeading(startDate, locale)} · ${startTime} – ${endTime}${tzTag}`;
    }
    return `${formatFullDateHeading(startDate, locale)} ${startTime} – ${formatFullDateHeading(endDate, locale)} ${endTime}${tzTag}`;
  }

  function patchDetailsPanel(panel, evt, copy, locale) {
    panel.setAttribute("aria-label", copy.detailsTitle);

    const head = document.createElement("div");
    head.className = "sc-cal-details__head";
    const badge = document.createElement("span");
    badge.className = `sc-cal-badge sc-cal-pill--${evt.category || "work"}`;
    badge.textContent = copy.categories[evt.category] || evt.category || "Work";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sc-cal-btn sc-cal-details__close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", copy.closeDetails);
    closeBtn.addEventListener("click", () => selectEvent(null));
    head.append(badge, closeBtn);

    const title = document.createElement("h3");
    title.className = "sc-cal-details__title";
    title.textContent = evt.title;

    const dl = document.createElement("dl");
    dl.className = "sc-cal-details__meta";

    const addRow = (label, value, extraClass = "") => {
      const wrap = document.createElement("div");
      wrap.className = "sc-cal-details__row";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      if (extraClass) dd.className = extraClass;
      dd.textContent = value;
      wrap.append(dt, dd);
      dl.appendChild(wrap);
    };

    addRow(copy.whenLabel, formatEventWhenSummary(evt, locale, copy));
    const tzValue =
      evt.timeZone && evt.timeZone !== displayTimeZone
        ? `${displayTimeZone} (event: ${evt.timeZone})`
        : evt.timeZone || displayTimeZone;
    addRow(copy.timeZoneLabel, tzValue);

    if (evt.location) {
      addRow(copy.locationLabel, evt.location);
    }
    if (evt.description) {
      addRow(copy.descLabel, evt.description, "sc-cal-details__desc");
    }

    const actions = document.createElement("div");
    actions.className = "sc-cal-details__actions";
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "sc-cal-btn sc-cal-btn--primary";
    editBtn.textContent = copy.edit;
    editBtn.disabled = !canMutate;
    editBtn.addEventListener("click", () => openEditor({ event: evt }));

    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "sc-cal-btn";
    exportBtn.textContent = copy.exportEvent;
    exportBtn.addEventListener("click", () => {
      const ics = serializeEventsToIcs([evt], { calendarName: evt.title || "SoftCloud Event" });
      const slug = String(evt.title || evt.id || "event")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "event";
      downloadIcsFile(ics, `${slug}.ics`);
      setToast(fmt(copy.exportedToast, { count: 1 }));
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "sc-cal-btn sc-cal-btn--danger";
    const isArmed = deleteArmedEventId === evt.id;
    delBtn.textContent = isArmed ? copy.confirmDelete : copy.delete;
    delBtn.disabled = !canMutate;
    delBtn.addEventListener("click", async () => {
      if (!canMutate) return;
      if (deleteArmedEventId !== evt.id) {
        deleteArmedEventId = evt.id;
        paint();
        return;
      }
      await store.deleteEvent(evt.id);
      selectedEventId = null;
      deleteArmedEventId = null;
      paint();
    });
    actions.append(editBtn, exportBtn, delBtn);

    const diagDetails = document.createElement("details");
    diagDetails.className = "sc-cal-diagnostics";
    const diagSummary = document.createElement("summary");
    diagSummary.className = "sc-cal-diagnostics__summary";
    diagSummary.textContent = copy.diagnosticsLabel;
    const diagList = document.createElement("dl");
    diagList.className = "sc-cal-diagnostics__list";

    const addDiagItem = (label, value) => {
      const item = document.createElement("div");
      item.className = "sc-cal-diagnostics__item";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      item.append(dt, dd);
      diagList.appendChild(item);
    };

    if (evt.version != null) addDiagItem(copy.versionLabel, `v${evt.version}`);
    if (evt.updatedAt) {
      addDiagItem(copy.updatedLabel, formatTimeLabel(evt.updatedAt, displayTimeZone, locale, timeFormat));
    }
    if (evt.uid) addDiagItem(copy.uidLabel, evt.uid);

    diagDetails.append(diagSummary, diagList);
    panel.replaceChildren(head, title, dl, actions, diagDetails);
  }

  function makeEventPill(evt, copy) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.eventId = evt.id;
    btn.className = `sc-cal-pill sc-cal-pill--${evt.category || "work"}`;
    if (selectedEventId === evt.id) {
      btn.classList.add("sc-cal-pill--selected");
      btn.setAttribute("aria-pressed", "true");
    }
    const locale = getLocale();
    if (!evt.allDay) {
      const t = document.createElement("span");
      t.className = "sc-cal-pill__time";
      t.textContent = formatTimeLabel(evt.start, displayTimeZone, locale, timeFormat);
      btn.appendChild(t);
    }
    const title = document.createElement("span");
    title.className = "sc-cal-pill__title";
    title.textContent = evt.title;
    btn.appendChild(title);
    const labelTime = evt.allDay
      ? copy.allDay
      : `${formatTimeLabel(evt.start, displayTimeZone, locale, timeFormat)}–${formatTimeLabel(evt.end, displayTimeZone, locale, timeFormat)} ${formatTimeZoneOffsetLabel ? formatTimeZoneOffsetLabel(displayTimeZone, evt.start) : displayTimeZone}`;
    const fullLabel = evt.location
      ? `${evt.title} (${labelTime}) — ${evt.location}`
      : `${evt.title} (${labelTime})`;
    btn.setAttribute("aria-label", fullLabel);
    btn.title = fullLabel;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectEvent(evt);
    });
    return btn;
  }

  // Persistent DOM scaffold for zero-reflow in-place updates
  const verifyingEl = document.createElement("div");
  verifyingEl.className = "sc-cal-verifying";
  verifyingEl.style.minHeight = "clamp(620px, 76dvh, 760px)";
  verifyingEl.setAttribute("role", "status");
  verifyingEl.setAttribute("aria-live", "polite");

  const idBase = `${baseUrl}/static/identity/rc.4`;
  const makeGateImg = (src, className, dims = {}) => {
    const img = document.createElement("img");
    img.className = className;
    img.src = src;
    img.alt = "";
    img.setAttribute("decoding", "async");
    if (dims.width) img.width = dims.width;
    if (dims.height) img.height = dims.height;
    return img;
  };

  const gateEl = document.createElement("section");
  gateEl.className = "sc-cal-gate sc-id-access-panel";
  gateEl.append(
    makeGateImg(
      `${idBase}/graphics/light/cross/pattern/lattice.svg`,
      "sc-id-mark-light sc-id-access-panel__bg sc-cal-gate__bg"
    ),
    makeGateImg(
      `${idBase}/graphics/dark/cross/pattern/lattice.svg`,
      "sc-id-mark-dark sc-id-access-panel__bg sc-cal-gate__bg"
    )
  );
  const gateSurface = document.createElement("div");
  gateSurface.className = "sc-cal-gate__surface sc-id-surface";
  const gateBrand = document.createElement("div");
  gateBrand.className = "sc-cal-gate__brand";
  const gateBrandText = document.createElement("div");
  gateBrandText.className = "sc-cal-gate__brand-text";
  const gateEyebrow = document.createElement("p");
  gateEyebrow.className = "sc-cal-gate__eyebrow";
  const gateHeading = document.createElement("h2");
  gateBrandText.append(gateEyebrow, gateHeading);
  gateBrand.append(
    makeGateImg(`${idBase}/svg/cross.svg`, "sc-id-mark-light sc-cal-gate__mark", {
      width: 36,
      height: 36,
    }),
    makeGateImg(`${idBase}/svg/cross-dark.svg`, "sc-id-mark-dark sc-cal-gate__mark", {
      width: 36,
      height: 36,
    }),
    gateBrandText
  );
  const gateDesc = document.createElement("p");
  gateDesc.className = "sc-cal-gate__desc";
  const gateActions = document.createElement("div");
  gateActions.className = "sc-cal-gate__actions";
  const gateBtn = document.createElement("button");
  gateBtn.type = "button";
  gateBtn.className = "sc-cal-btn sc-cal-btn--primary";
  gateBtn.addEventListener("click", () => {
    window.SoftCloudAccount?.openSignIn?.();
  });
  gateActions.appendChild(gateBtn);
  gateSurface.append(gateBrand, gateDesc, gateActions);
  gateEl.appendChild(gateSurface);

  const appShellEl = document.createElement("div");
  appShellEl.className = "sc-cal-shell";

  // 1. Toolbar (persistent)
  const toolbarEl = document.createElement("div");
  toolbarEl.className = "sc-cal-toolbar";
  const navGroup = document.createElement("div");
  navGroup.className = "sc-cal-toolbar__group";
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "sc-cal-btn";
  prevBtn.textContent = "‹";
  prevBtn.addEventListener("click", () => stepAnchor(-1));
  const todayBtn = document.createElement("button");
  todayBtn.type = "button";
  todayBtn.className = "sc-cal-btn";
  todayBtn.addEventListener("click", () => {
    anchorDateKey = getTodayKey(displayTimeZone);
    selectedDateKey = anchorDateKey;
    paint();
  });
  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "sc-cal-btn";
  nextBtn.textContent = "›";
  nextBtn.addEventListener("click", () => stepAnchor(1));
  const headingEl = document.createElement("h2");
  headingEl.className = "sc-cal-heading";
  // Reserve the largest localized label for this anchor, even when it wraps.
  const headingSlot = document.createElement("div");
  headingSlot.className = "sc-cal-heading-slot";
  const labelSizes = VIEWS.map(() => {
    const size = document.createElement("span");
    size.className = "sc-cal-heading";
    size.setAttribute("aria-hidden", "true");
    return size;
  });
  headingSlot.append(headingEl, ...labelSizes);
  navGroup.append(prevBtn, todayBtn, nextBtn, headingSlot);

  const viewGroup = document.createElement("div");
  viewGroup.className = "sc-cal-toolbar__group";
  const tablistEl = document.createElement("div");
  tablistEl.className = "sc-cal-tablist";
  tablistEl.setAttribute("role", "tablist");
  const tabButtons = {};
  const tabPrefix = "sc-cal-view-" + ++nextViewId;
  for (const key of VIEWS) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "sc-cal-tab";
    tab.setAttribute("role", "tab");
    tab.id = tabPrefix + "-" + key;
    tab.setAttribute("aria-controls", tabPrefix + "-panel");
    tab.addEventListener("click", () => setView(key), { signal: listeners.signal });
    tabButtons[key] = tab;
    tablistEl.appendChild(tab);
  }
  const tzSel = document.createElement("select");
  tzSel.className = "sc-cal-select sc-cal-tz-select";
  tzSel.addEventListener("change", () => {
    displayTimeZone = tzSel.value;
    userSelectedTimeZone = true;
    if (siteRoute) {
      try {
        window.sessionStorage.setItem("sc-cal-tz", displayTimeZone);
      } catch { /* Storage is optional. */ }
    }
    paint();
  });
  const newBtn = document.createElement("button");
  newBtn.type = "button";
  newBtn.className = "sc-cal-btn sc-cal-btn--primary";
  newBtn.addEventListener("click", () => openEditor({ defaultDate: selectedDateKey || anchorDateKey }));
  viewGroup.append(tablistEl, newBtn);
  toolbarEl.append(navGroup, viewGroup);

  // 2. Compact Status & Workspace Controls Bar (CAL-02 / CAL-03)
  const statusBarEl = document.createElement("div");
  statusBarEl.className = "sc-cal-status-bar";
  const statusLeft = document.createElement("div");
  statusLeft.className = "sc-cal-toolbar__group sc-cal-status-left";

  const syncInfoEl = document.createElement("details");
  syncInfoEl.className = "sc-cal-sync-info";
  const syncSummaryEl = document.createElement("summary");
  syncSummaryEl.className = "sc-cal-sync-summary";
  const pillEl = document.createElement("span");
  pillEl.className = "sc-cal-sync-pill sc-cal-sync-pill--idle";
  pillEl.setAttribute("role", "status");
  const lastSyncedEl = document.createElement("span");
  lastSyncedEl.className = "sc-cal-sync-meta";
  syncSummaryEl.append(pillEl, lastSyncedEl);

  const syncPopoverEl = document.createElement("div");
  syncPopoverEl.className = "sc-cal-sync-popover";
  const syncPopDl = document.createElement("dl");
  syncPopDl.className = "sc-cal-sync-popover__list";
  const makeSyncPopRow = (valEl) => {
    const row = document.createElement("div");
    row.className = "sc-cal-sync-popover__row";
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dd.appendChild(valEl);
    row.append(dt, dd);
    return { row, dt, dd };
  };
  const principalEl = document.createElement("span");
  principalEl.className = "sc-cal-principal";
  const popPrincipalRow = makeSyncPopRow(principalEl);
  const popLastSyncVal = document.createElement("span");
  const popLastSyncRow = makeSyncPopRow(popLastSyncVal);
  const popTzVal = document.createElement("span");
  const popTzRow = makeSyncPopRow(popTzVal);
  const popDeviceTzVal = document.createElement("span");
  const popDeviceTzRow = makeSyncPopRow(popDeviceTzVal);
  const popPendingVal = document.createElement("span");
  const popPendingRow = makeSyncPopRow(popPendingVal);
  syncPopDl.append(popPrincipalRow.row, popLastSyncRow.row, popTzRow.row, popDeviceTzRow.row, popPendingRow.row);
  syncPopoverEl.appendChild(syncPopDl);
  syncInfoEl.append(syncSummaryEl, syncPopoverEl);

  const syncBtn = document.createElement("button");
  syncBtn.type = "button";
  syncBtn.className = "sc-cal-btn sc-cal-sync-btn";
  syncBtn.addEventListener("click", () => void store?.syncNow());
  statusLeft.append(syncBtn, syncInfoEl);

  const statusRight = document.createElement("div");
  statusRight.className = "sc-cal-toolbar__group sc-cal-status-right";

  const tzMismatchBtn = document.createElement("button");
  tzMismatchBtn.type = "button";
  tzMismatchBtn.className = "sc-cal-tz-mismatch";
  tzMismatchBtn.hidden = true;
  tzMismatchBtn.addEventListener("click", () => {
    displayTimeZone = getLocalTimeZone();
    userSelectedTimeZone = true;
    if (siteRoute) {
      try {
        window.sessionStorage.setItem("sc-cal-tz", displayTimeZone);
      } catch { /* Storage is optional. */ }
    }
    paint();
  });

  const timeFmtGroup = document.createElement("div");
  timeFmtGroup.className = "sc-cal-timefmt";
  timeFmtGroup.setAttribute("role", "group");
  const fmt24Btn = document.createElement("button");
  fmt24Btn.type = "button";
  fmt24Btn.className = "sc-cal-timefmt__btn";
  fmt24Btn.dataset.timeFormat = "24h";
  const fmt12Btn = document.createElement("button");
  fmt12Btn.type = "button";
  fmt12Btn.className = "sc-cal-timefmt__btn";
  fmt12Btn.dataset.timeFormat = "12h";
  const setTimeFormat = (nextFmt) => {
    if (nextFmt !== "24h" && nextFmt !== "12h") return;
    if (timeFormat === nextFmt) return;
    timeFormat = nextFmt;
    if (siteRoute) {
      try {
        window.localStorage.setItem("sc-cal-time-format", timeFormat);
      } catch { /* Storage is optional. */ }
    }
    paint();
  };
  fmt24Btn.addEventListener("click", () => setTimeFormat("24h"));
  fmt12Btn.addEventListener("click", () => setTimeFormat("12h"));
  timeFmtGroup.append(fmt24Btn, fmt12Btn);

  const overflowWrap = document.createElement("div");
  overflowWrap.className = "sc-cal-overflow";
  const overflowBtn = document.createElement("button");
  overflowBtn.type = "button";
  overflowBtn.className = "sc-cal-btn sc-cal-overflow__btn";
  overflowBtn.textContent = "⋯";
  overflowBtn.setAttribute("aria-haspopup", "menu");
  overflowBtn.setAttribute("aria-expanded", "false");
  const overflowMenu = document.createElement("div");
  overflowMenu.className = "sc-cal-overflow__menu";
  overflowMenu.setAttribute("role", "menu");
  overflowMenu.hidden = true;

  const setOverflowOpen = (open, restoreFocus = false) => {
    const next = Boolean(open);
    overflowMenu.hidden = !next;
    overflowBtn.setAttribute("aria-expanded", String(next));
    if (!next && restoreFocus) overflowBtn.focus({ preventScroll: true });
  };
  overflowBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = overflowMenu.hidden;
    setOverflowOpen(open);
    if (open) syncInfoEl.open = false;
  });

  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "sc-cal-overflow__item";
  importBtn.setAttribute("role", "menuitem");
  importBtn.addEventListener("click", () => {
    setOverflowOpen(false);
    fileInput.click();
  });
  const exportBtn = document.createElement("button");
  exportBtn.type = "button";
  exportBtn.className = "sc-cal-overflow__item";
  exportBtn.setAttribute("role", "menuitem");
  exportBtn.addEventListener("click", () => {
    setOverflowOpen(false);
    if (!store) return;
    const copy = getCopy();
    const snap = store.getSnapshot();
    const authState = authClient?.getState?.() || {};
    const hint = readValidAuthHint(authState, authClient);
    const uid = authState.user?.uid || hint?.uid || snap.principal?.split("@")[0] || "calendar";
    const ics = serializeEventsToIcs(snap.events, {
      calendarName: `${uid} — SoftCloud`,
    });
    downloadIcsFile(ics, `softcloud-${uid}.ics`);
    setToast(fmt(copy.exportedToast, { count: snap.events.length }));
  });
  overflowMenu.append(importBtn, exportBtn);
  overflowWrap.append(overflowBtn, overflowMenu);

  statusRight.append(tzSel, tzMismatchBtn, timeFmtGroup, overflowWrap);
  statusBarEl.append(statusLeft, statusRight);

  // 3. Docked workspace (main surface + docked details panel)
  const workspaceEl = document.createElement("div");
  workspaceEl.className = "sc-cal-workspace";
  const mainEl = document.createElement("div");
  mainEl.className = "sc-cal-main";
  const surfaceEl = document.createElement("div");
  surfaceEl.className = "sc-cal-surface";
  surfaceEl.id = tabPrefix + "-panel";
  surfaceEl.setAttribute("role", "tabpanel");
  surfaceEl.tabIndex = 0;
  mainEl.appendChild(surfaceEl);

  function reflectView(key) {
    for (const name of VIEWS) {
      const active = name === key;
      tabButtons[name].setAttribute("aria-selected", String(active));
      tabButtons[name].tabIndex = active ? 0 : -1;
    }
    surfaceEl.setAttribute("aria-labelledby", tabButtons[key].id);
  }

  tablistEl.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const i = VIEWS.findIndex(key => tabButtons[key] === event.target);
    if (i < 0) return;
    const n = VIEWS.length;
    const next = { ArrowLeft: (i+n-1)%n, ArrowRight: (i+1)%n, Home: 0, End: n-1 }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    event.stopPropagation();
    setView(VIEWS[next]);
    tabButtons[VIEWS[next]].focus({ preventScroll: true });
  }, { signal: listeners.signal });
  const detailsEl = document.createElement("aside");
  detailsEl.className = "sc-cal-details";
  detailsEl.setAttribute("role", "complementary");
  detailsEl.hidden = true;
  workspaceEl.append(mainEl, detailsEl);

  // 4. Non-reflowing banner slot + toast below workspace
  const bannerSlotEl = document.createElement("div");
  bannerSlotEl.className = "sc-cal-banner-slot";
  bannerSlotEl.hidden = true;
  const errBannerEl = document.createElement("div");
  errBannerEl.className = "sc-cal-error-banner";
  errBannerEl.setAttribute("role", "alert");
  errBannerEl.hidden = true;
  const conflictsWrapEl = document.createElement("div");
  conflictsWrapEl.className = "sc-cal-banner-slot__conflicts";
  bannerSlotEl.append(errBannerEl, conflictsWrapEl);

  const toastEl = document.createElement("div");
  toastEl.className = "sc-cal-toast";
  toastEl.setAttribute("role", "status");
  toastEl.setAttribute("aria-live", "polite");

  appShellEl.append(toolbarEl, statusBarEl, workspaceEl, bannerSlotEl, toastEl);
  verifyingEl.hidden = true;
  gateEl.hidden = true;
  appShellEl.hidden = true;
  root.replaceChildren(verifyingEl, gateEl, appShellEl, fileInput);

  let lastSurfaceSig = "";
  let lastDetailsSig = "";
  let lastConflictsSig = "";
  let populatedTzKey = "";

  function syncTzSelectOptions() {
    if (!listTimeZones) return;
    const key = `${displayTimeZone}`;
    if (!populatedTzKey || !Array.from(tzSel.options).some((o) => o.value === displayTimeZone)) {
      const frag = document.createDocumentFragment();
      for (const tz of listTimeZones(displayTimeZone)) {
        const opt = document.createElement("option");
        opt.value = tz;
        const offsetLbl = formatTimeZoneOffsetLabel ? formatTimeZoneOffsetLabel(tz) : "";
        opt.textContent = offsetLbl && offsetLbl !== tz ? `${tz} (${offsetLbl})` : tz;
        if (tz === displayTimeZone) opt.selected = true;
        frag.appendChild(opt);
      }
      tzSel.replaceChildren(frag);
      populatedTzKey = key;
    } else if (tzSel.value !== displayTimeZone) {
      tzSel.value = displayTimeZone;
    }
  }

  function updateSelectedStateInPlace() {
    for (const elNode of surfaceEl.querySelectorAll("[data-event-id]")) {
      const isSelected = elNode.dataset.eventId === selectedEventId;
      if (elNode.classList.contains("sc-cal-event-card")) {
        elNode.classList.toggle("sc-cal-event-card--selected", isSelected);
      } else {
        elNode.classList.toggle("sc-cal-pill--selected", isSelected);
        elNode.setAttribute("aria-pressed", String(isSelected));
      }
    }
    for (const dayEl of surfaceEl.querySelectorAll(".sc-cal-day[data-date]")) {
      const isDaySel = dayEl.dataset.date === selectedDateKey;
      dayEl.classList.toggle("sc-cal-day--selected", isDaySel);
      dayEl.dataset.selected = String(isDaySel);
    }
  }

  function renderSurfaceInPlace(snap, copy, locale, todayKey) {
    const eventsSig = snap.events
      .map((e) => `${e.id}:${e.version ?? 0}:${e.updatedAt || ""}:${e.start}:${e.end}:${e.title}:${e.category}:${e.allDay}:${e.location || ""}:${e.description || ""}`)
      .join("|");
    const sig = `${view.current}|${anchorDateKey}|${displayTimeZone}|${timeFormat}|${locale}|${todayKey}|${canMutate}|${eventsSig}`;
    if (sig === lastSurfaceSig) {
      updateSelectedStateInPlace();
      return;
    }
    lastSurfaceSig = sig;

    if (view.current === "month") {
      const dp = parseDateParts(anchorDateKey);
      const wdBar = document.createElement("div");
      wdBar.className = "sc-cal-weekdays";
      for (const wd of getWeekdayLabels(locale, 1)) {
        const wdEl = document.createElement("div");
        wdEl.className = "sc-cal-weekday";
        wdEl.textContent = wd;
        wdBar.appendChild(wdEl);
      }
      const grid = document.createElement("div");
      grid.className = "sc-cal-month-grid";
      for (const cell of buildMonthGrid(dp.year, dp.month, 1)) {
        const cellEl = document.createElement("div");
        cellEl.className = "sc-cal-day";
        cellEl.dataset.date = cell.dateKey;
        const isDaySel = cell.dateKey === selectedDateKey;
        cellEl.dataset.selected = String(isDaySel);
        if (isDaySel) cellEl.classList.add("sc-cal-day--selected");
        if (!cell.inCurrentMonth) cellEl.classList.add("sc-cal-day--outside");
        if (cell.dateKey === todayKey) cellEl.classList.add("sc-cal-day--today");
        cellEl.addEventListener("click", () => {
          selectedDateKey = cell.dateKey;
          anchorDateKey = cell.dateKey;
          updateSelectedStateInPlace();
        });

        const head = document.createElement("div");
        head.className = "sc-cal-day__head";
        const numBtn = document.createElement("button");
        numBtn.type = "button";
        numBtn.className = "sc-cal-day__num";
        numBtn.textContent = String(cell.day);
        numBtn.setAttribute("aria-label", formatFullDateHeading(cell.dateKey, locale));
        numBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          selectedDateKey = cell.dateKey;
          anchorDateKey = cell.dateKey;
          setView("day");
        });
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "sc-cal-day__add";
        addBtn.textContent = "+";
        addBtn.disabled = !canMutate;
        addBtn.setAttribute("aria-label", `${copy.newEvent}: ${cell.dateKey}`);
        addBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          selectedDateKey = cell.dateKey;
          anchorDateKey = cell.dateKey;
          openEditor({ defaultDate: cell.dateKey });
        });
        head.append(numBtn, addBtn);
        cellEl.appendChild(head);

        const dayEvents = snap.events.filter((e) => eventOccursOnDay(e, cell.dateKey, displayTimeZone));
        const visible = dayEvents.slice(0, 3);
        for (const evt of visible) {
          cellEl.appendChild(makeEventPill(evt, copy));
        }
        if (dayEvents.length > 3) {
          const more = document.createElement("button");
          more.type = "button";
          more.className = "sc-cal-more";
          more.textContent = fmt(copy.moreCount, { count: dayEvents.length - 3 });
          more.addEventListener("click", () => {
            anchorDateKey = cell.dateKey;
            setView("day");
          });
          cellEl.appendChild(more);
        }
        grid.appendChild(cellEl);
      }
      surfaceEl.replaceChildren(wdBar, grid);
    } else if (view.current === "week") {
      const wrap = document.createElement("div");
      wrap.className = "sc-cal-week-wrap";
      const weekGrid = document.createElement("div");
      weekGrid.className = "sc-cal-week-grid";
      const dayFmt = new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      for (const dk of buildWeekDays(anchorDateKey, 1)) {
        const dp = parseDateParts(dk);
        const col = document.createElement("div");
        col.className = "sc-cal-week-col";
        col.dataset.date = dk;
        const headBtn = document.createElement("button");
        headBtn.type = "button";
        headBtn.className = "sc-cal-week-col__head";
        if (dk === todayKey) headBtn.classList.add("sc-cal-week-col__head--today");
        headBtn.textContent = dayFmt.format(new Date(Date.UTC(dp.year, dp.month - 1, dp.day, 12)));
        headBtn.addEventListener("click", () => {
          anchorDateKey = dk;
          setView("day");
        });
        const body = document.createElement("div");
        body.className = "sc-cal-week-col__body";
        const dayEvents = snap.events.filter((e) => eventOccursOnDay(e, dk, displayTimeZone));
        if (dayEvents.length === 0) {
          const empty = document.createElement("div");
          empty.className = "sc-cal-week-empty";
          empty.textContent = "—";
          body.appendChild(empty);
        } else {
          for (const evt of dayEvents) {
            const card = document.createElement("button");
            card.type = "button";
            card.dataset.eventId = evt.id;
            card.className = `sc-cal-week-card sc-cal-pill--${evt.category || "work"}`;
            if (selectedEventId === evt.id) {
              card.classList.add("sc-cal-pill--selected");
              card.setAttribute("aria-pressed", "true");
            }
            const t = document.createElement("span");
            t.className = "sc-cal-week-card__time";
            t.textContent = evt.allDay
              ? copy.allDay
              : `${formatTimeLabel(evt.start, displayTimeZone, locale, timeFormat)}–${formatTimeLabel(evt.end, displayTimeZone, locale, timeFormat)}`;
            const ttl = document.createElement("span");
            ttl.className = "sc-cal-week-card__title";
            ttl.textContent = evt.title;
            card.append(t, ttl);
            card.addEventListener("click", () => selectEvent(evt));
            body.appendChild(card);
          }
        }
        col.append(headBtn, body);
        weekGrid.appendChild(col);
      }
      wrap.appendChild(weekGrid);
      surfaceEl.replaceChildren(wrap);
    } else {
      const dayView = document.createElement("div");
      dayView.className = "sc-cal-day-view";
      const dayEvents = snap.events.filter((e) => eventOccursOnDay(e, anchorDateKey, displayTimeZone));
      if (dayEvents.length === 0) {
        const empty = document.createElement("div");
        empty.className = "sc-cal-day-empty";
        empty.textContent = copy.noEvents;
        dayView.appendChild(empty);
      } else {
        for (const evt of dayEvents) {
          const card = document.createElement("article");
          card.className = "sc-cal-event-card";
          card.dataset.eventId = evt.id;
          if (selectedEventId === evt.id) card.classList.add("sc-cal-event-card--selected");
          card.addEventListener("click", () => selectEvent(evt));
          const main = document.createElement("div");
          main.className = "sc-cal-event-card__main";
          const badge = document.createElement("span");
          badge.className = `sc-cal-badge sc-cal-pill--${evt.category || "work"}`;
          badge.textContent = copy.categories[evt.category] || evt.category;
          const titleEl = document.createElement("h3");
          titleEl.className = "sc-cal-event-card__title";
          titleEl.textContent = evt.title;
          const metaEl = document.createElement("div");
          metaEl.className = "sc-cal-event-card__meta";
          const timeText = evt.allDay
            ? copy.allDay
            : `${formatTimeLabel(evt.start, displayTimeZone, locale, timeFormat)} – ${formatTimeLabel(evt.end, displayTimeZone, locale, timeFormat)} (${displayTimeZone}${formatTimeZoneOffsetLabel ? `, ${formatTimeZoneOffsetLabel(displayTimeZone, evt.start)}` : ""})`;
          metaEl.textContent = evt.location ? `${timeText} · ${evt.location}` : timeText;
          main.append(badge, titleEl, metaEl);
          if (evt.description) {
            const descEl = document.createElement("p");
            descEl.className = "sc-cal-event-card__desc";
            descEl.textContent = evt.description;
            main.appendChild(descEl);
          }
          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "sc-cal-btn";
          editBtn.textContent = copy.edit;
          editBtn.disabled = !canMutate;
          editBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openEditor({ event: evt });
          });
          card.append(main, editBtn);
          dayView.appendChild(card);
        }
      }
      surfaceEl.replaceChildren(dayView);
    }
  }

  function paint() {
    if (disposed) return;
    const copy = getCopy();
    const authState = authClient?.getState?.() || {
      authenticated: false,
      checked: false,
      status: "unresolved",
      config: { realm: "softcloud.dev" },
    };
    const status = getEffectiveAuthStatus(authState);
    const hint = readValidAuthHint(authState, authClient);
    const snap = store?.getSnapshot?.() || {
      principal: null,
      events: [],
      conflicts: [],
      pendingCount: 0,
      lastSyncedAt: null,
      syncStatus: "idle",
      syncError: null,
    };

    const hasCachedSession = Boolean(
      (status === "unresolved" || status === "error") &&
      authState.error?.code !== "SESSION_EXPIRED" &&
      authState.error?.status !== 401 &&
      (hint?.principal || snap.principal)
    );

    if (status === "unresolved" && !hasCachedSession) {
      canMutate = false;
      if (editorDialog?.open) {
        editorDialog.close();
      }
      el.style.minHeight = RESERVED_MIN_HEIGHT;
      root.style.minHeight = RESERVED_MIN_HEIGHT;
      root.dataset.calStale = "verifying";
      verifyingEl.textContent = copy.verifyingSession;
      verifyingEl.hidden = false;
      gateEl.hidden = true;
      appShellEl.hidden = true;
      return;
    }

    if (status !== "authenticated" && !hasCachedSession) {
      canMutate = false;
      if (editorDialog?.open) {
        editorDialog.close();
      }
      el.style.minHeight = "";
      root.style.minHeight = "";
      delete root.dataset.calStale;
      gateEyebrow.textContent = copy.gateEyebrow;
      gateHeading.textContent = copy.gateTitle;
      gateDesc.textContent = fmt(copy.gateDesc, { realm: authState.config?.realm || "softcloud.dev" });
      gateBtn.textContent = copy.signInBtn;
      verifyingEl.hidden = true;
      gateEl.hidden = false;
      appShellEl.hidden = true;
      return;
    }

    el.style.minHeight = RESERVED_MIN_HEIGHT;
    root.style.minHeight = RESERVED_MIN_HEIGHT;

    const isVerified = status === "authenticated" && Boolean(authState.user);
    canMutate = isVerified;
    if (isVerified) {
      delete root.dataset.calStale;
    } else {
      root.dataset.calStale = status === "unresolved" ? "verifying" : "stale";
    }

    verifyingEl.hidden = true;
    gateEl.hidden = true;
    appShellEl.hidden = false;

    const locale = getLocale();
    const todayKey = getTodayKey(displayTimeZone);
    const activePrincipal = authState.user?.principal || hint?.principal || snap.principal || "";

    // 1. Update toolbar in place
    prevBtn.setAttribute("aria-label", copy.prev);
    todayBtn.textContent = copy.today;
    nextBtn.setAttribute("aria-label", copy.next);
    const headingKey = locale + ":" + anchorDateKey;
    if (headingSlot.dataset.anchor !== headingKey) {
      headingSlot.dataset.anchor = headingKey;
      VIEWS.forEach((name, i) => { labelSizes[i].textContent = renderHeadingLabel(name); });
    }
    headingEl.textContent = labelSizes[VIEWS.indexOf(view.current)].textContent;
    tablistEl.setAttribute("aria-label", [copy.viewMonth, copy.viewWeek, copy.viewDay].join(", "));

    tabButtons.month.textContent = copy.viewMonth;
    tabButtons.week.textContent = copy.viewWeek;
    tabButtons.day.textContent = copy.viewDay;

    tzSel.setAttribute("aria-label", copy.timezoneAria);
    syncTzSelectOptions();

    newBtn.textContent = `+ ${copy.newEvent}`;
    newBtn.disabled = !canMutate;

    // 2. Update status bar in place (zero-reflow)
    if (!isVerified && status === "unresolved") {
      pillEl.className = "sc-cal-sync-pill sc-cal-sync-pill--verifying";
      pillEl.textContent = copy.syncVerifying;
    } else if (!isVerified && status === "error") {
      pillEl.className = "sc-cal-sync-pill sc-cal-sync-pill--error";
      pillEl.textContent = copy.syncError;
    } else {
      pillEl.className = `sc-cal-sync-pill sc-cal-sync-pill--${snap.syncStatus}`;
      if (snap.syncStatus === "synced") pillEl.textContent = copy.syncSynced;
      else if (snap.syncStatus === "syncing") pillEl.textContent = copy.syncSyncing;
      else if (snap.syncStatus === "offline") {
        pillEl.textContent =
          snap.pendingCount > 0
            ? fmt(copy.syncOffline, { count: snap.pendingCount })
            : copy.syncOfflineNone;
      } else if (snap.syncStatus === "error") pillEl.textContent = copy.syncError;
      else pillEl.textContent = copy.syncIdle;
    }

    principalEl.textContent = activePrincipal;
    const tzOffsetLbl = formatTimeZoneOffsetLabel ? formatTimeZoneOffsetLabel(displayTimeZone) : displayTimeZone;
    const localTz = getLocalTimeZone ? getLocalTimeZone() : "UTC";
    const localOffsetLbl = formatTimeZoneOffsetLabel ? formatTimeZoneOffsetLabel(localTz) : localTz;
    const formattedSyncTime = snap.lastSyncedAt
      ? formatTimeLabel(snap.lastSyncedAt, displayTimeZone, locale, timeFormat)
      : "";
    lastSyncedEl.textContent = formattedSyncTime || copy.lastSyncedNone;
    syncSummaryEl.setAttribute("aria-label", copy.syncDetailsAria);
    popPrincipalRow.dt.textContent = copy.accountLabel;
    popLastSyncRow.dt.textContent = copy.syncSynced;
    popLastSyncVal.textContent = formattedSyncTime
      ? fmt(copy.lastSynced, { time: `${formattedSyncTime} (${tzOffsetLbl})` })
      : copy.lastSyncedNone;
    popTzRow.dt.textContent = copy.timeZoneLabel;
    popTzVal.textContent = `${displayTimeZone} (${tzOffsetLbl})`;
    popDeviceTzRow.dt.textContent = copy.useDeviceTz;
    popDeviceTzVal.textContent = `${localTz} (${localOffsetLbl})`;
    popPendingRow.dt.textContent = copy.pendingLabel;
    popPendingVal.textContent = String(snap.pendingCount || 0);

    if (displayTimeZone !== localTz) {
      const shortLocalTz = localTz.includes("/") ? localTz.split("/").pop().replace(/_/g, " ") : localTz;
      const fullMismatch = fmt(copy.deviceTzNote, { tz: `${localTz} (${localOffsetLbl})` });
      tzMismatchBtn.textContent = fmt(copy.deviceTzNote, { tz: `${shortLocalTz} · ${localOffsetLbl}` });
      tzMismatchBtn.title = `${fullMismatch} — ${copy.useDeviceTz}`;
      tzMismatchBtn.setAttribute("aria-label", `${fullMismatch}. ${copy.useDeviceTz}`);
      tzMismatchBtn.hidden = false;
    } else {
      tzMismatchBtn.hidden = true;
    }

    timeFmtGroup.setAttribute("aria-label", copy.timeFormatAria);
    fmt24Btn.textContent = copy.format24h;
    fmt12Btn.textContent = copy.format12h;
    fmt24Btn.setAttribute("aria-pressed", String(timeFormat === "24h"));
    fmt12Btn.setAttribute("aria-pressed", String(timeFormat === "12h"));

    overflowBtn.setAttribute("aria-label", copy.moreActions);
    overflowBtn.title = copy.moreActions;

    syncBtn.textContent = copy.syncNow;
    syncBtn.disabled = !canMutate || snap.syncStatus === "syncing";
    importBtn.textContent = copy.importIcs;
    importBtn.disabled = !canMutate;
    exportBtn.textContent = copy.exportIcs;

    // 3. Update surface in place
    renderSurfaceInPlace(snap, copy, locale, todayKey);

    // 4. Update docked details panel in place
    const selectedEvent = selectedEventId
      ? snap.events.find((e) => e.id === selectedEventId) || null
      : null;
    if (selectedEventId && !selectedEvent) {
      selectedEventId = null;
      deleteArmedEventId = null;
    }
    if (selectedEvent) {
      workspaceEl.classList.add("sc-cal-workspace--with-details");
      detailsEl.hidden = false;
      const dSig = `${selectedEvent.id}:${selectedEvent.version ?? 0}:${selectedEvent.updatedAt || ""}:${selectedEvent.title}:${selectedEvent.start}:${selectedEvent.end}:${selectedEvent.location || ""}:${selectedEvent.description || ""}:${selectedEvent.category}:${selectedEvent.timeZone || ""}:${displayTimeZone}:${timeFormat}:${locale}:${deleteArmedEventId === selectedEvent.id}:${canMutate}`;
      if (dSig !== lastDetailsSig) {
        lastDetailsSig = dSig;
        patchDetailsPanel(detailsEl, selectedEvent, copy, locale);
      }
    } else {
      workspaceEl.classList.remove("sc-cal-workspace--with-details");
      detailsEl.hidden = true;
      lastDetailsSig = "";
    }

    // 5. Update error / conflict banners in non-reflowing slot
    const errMessage =
      (!isVerified && status === "error" && authState.error?.message) ||
      (snap.syncStatus === "error" ? snap.syncError : "");
    if (errMessage) {
      errBannerEl.textContent = errMessage;
      errBannerEl.hidden = false;
    } else {
      errBannerEl.hidden = true;
      errBannerEl.textContent = "";
    }

    const conflictsSig = snap.conflicts
      .map((c) => `${c.eventId}:${c.localEvent?.title || ""}:${c.serverEvent?.title || ""}:${canMutate}`)
      .join("|");
    if (conflictsSig !== lastConflictsSig) {
      lastConflictsSig = conflictsSig;
      const frag = document.createDocumentFragment();
      for (const conflict of snap.conflicts) {
        const banner = document.createElement("div");
        banner.className = "sc-cal-banner";
        banner.setAttribute("role", "alert");
        const msg = document.createElement("span");
        msg.textContent = fmt(copy.conflictTitle, {
          title: conflict.localEvent?.title || conflict.serverEvent?.title || conflict.eventId,
        });
        const actions = document.createElement("div");
        actions.className = "sc-cal-banner__actions";
        const keepBtn = document.createElement("button");
        keepBtn.type = "button";
        keepBtn.className = "sc-cal-btn";
        keepBtn.textContent = copy.keepLocal;
        keepBtn.disabled = !canMutate;
        keepBtn.addEventListener("click", () => void store.resolveConflict(conflict.eventId, "keep-local"));
        const srvBtn = document.createElement("button");
        srvBtn.type = "button";
        srvBtn.className = "sc-cal-btn sc-cal-btn--primary";
        srvBtn.textContent = copy.useServer;
        srvBtn.disabled = !canMutate;
        srvBtn.addEventListener("click", () => void store.resolveConflict(conflict.eventId, "accept-server"));
        actions.append(keepBtn, srvBtn);
        banner.append(msg, actions);
        frag.appendChild(banner);
      }
      conflictsWrapEl.replaceChildren(frag);
    }
    bannerSlotEl.hidden = !errMessage && snap.conflicts.length === 0;

    toastEl.textContent = toastMessage;
  }

  let unsubAuth = () => {};
  let unsubStore = () => {};

  const onOnline = () => {
    void store?.syncNow();
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      void store?.syncNow();
    }
  };
  const onDocClick = (e) => {
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    if (!overflowMenu.hidden && !path.includes(overflowWrap) && !overflowWrap.contains(e.target)) {
      setOverflowOpen(false);
    }
    if (syncInfoEl.open && !path.includes(syncInfoEl) && !syncInfoEl.contains(e.target)) {
      syncInfoEl.open = false;
    }
  };
  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (!overflowMenu.hidden) {
        setOverflowOpen(false, true);
        return;
      }
      if (syncInfoEl.open) {
        syncInfoEl.open = false;
        syncSummaryEl.focus({ preventScroll: true });
        return;
      }
      if (selectedEventId && !editorDialog) {
        selectEvent(null);
      }
    }
  };

  // Paint initial verifying state immediately if a valid hint exists (avoids gate flash while loading modules)
  if (readValidAuthHint(null, null)) {
    root.dataset.calStale = "verifying";
    verifyingEl.textContent = getCopy().verifyingSession;
    verifyingEl.hidden = false;
  }

  (async () => {
    const [authMod, storeMod, timeMod, icsMod, menuMod, runtime] = await Promise.all([
      import(`${baseUrl}/widgets/auth-client.mjs`),
      import(`${baseUrl}/widgets/calendar-store.mjs`),
      import(`${baseUrl}/widgets/calendar-time.mjs`),
      import(`${baseUrl}/widgets/ics-codec.mjs`),
      import(`${baseUrl}/widgets/account-menu.mjs`),
      mode === "alpine"
        ? import(`${baseUrl}/widgets/interactions/runtime.mjs`).catch(() => null)
        : null,
    ]);
    if (disposed) return;
    if (runtime) {
      try {
        const binding = runtime.mountViewState(view.current, reflectView);
        view = binding.state;
        releaseView = binding.dispose;
      } catch { /* Continue with the same local controls if binding fails. */ }
    }
    root.dataset.viewSwitcher = releaseView ? "alpine" : "legacy";
    if (!releaseView) reflectView(view.current);

    ({ getSharedAuthClient } = authMod);
    ({ createCalendarStore } = storeMod);
    ({
      addDaysToKey,
      addMonthsToKey,
      buildMonthGrid,
      buildWeekDays,
      detectDstTransition,
      eventBoundaryToZonedInput,
      eventOccursOnDay,
      formatFullDateHeading,
      formatMonthHeading,
      formatTimeLabel,
      formatTimeZoneOffsetLabel,
      getLocalTimeZone,
      getTodayKey,
      getWeekdayLabels,
      listTimeZones,
      parseDateParts,
      zonedDateTimeToIso,
    } = timeMod);
    ({ downloadIcsFile, parseIcsToEvents, serializeEventsToIcs } = icsMod);
    ({ initSiteAccountMenu } = menuMod);

    if (!userSelectedTimeZone) {
      displayTimeZone = getLocalTimeZone();
    }
    anchorDateKey = getTodayKey(displayTimeZone);
    selectedDateKey = anchorDateKey;

    // Ensure global account menu & modal exist even if opened standalone.
    if (!window.SoftCloudAccount) {
      await initSiteAccountMenu({ baseUrl });
    }
    authClient = await getSharedAuthClient({ baseUrl });
    if (disposed) return;
    store = createCalendarStore({ authClient });

    const handleAuthChange = async (state, meta = {}) => {
      const nextStatus = getEffectiveAuthStatus(state);
      const hint = readValidAuthHint(state, authClient);

      if (meta.reason === "logout" || meta.reason === "remote-logout") {
        await store.clearAccountData(meta.previousPrincipal || null);
      } else if (nextStatus === "authenticated" && state.user) {
        if (meta.previousPrincipal && meta.previousPrincipal !== state.user.principal) {
          await store.clearAccountData(meta.previousPrincipal);
        }
        if (!userSelectedTimeZone && state.user.timezone) {
          displayTimeZone = state.user.timezone;
        }
        await store.setActivePrincipal(state.user.principal, state.user.timezone);
        void store.syncNow();
      } else if (
        nextStatus === "unauthenticated" ||
        meta.reason === "session-expired" ||
        state.error?.code === "SESSION_EXPIRED" ||
        state.error?.status === 401
      ) {
        await store.setActivePrincipal(null);
      } else if (nextStatus === "unresolved" || nextStatus === "error") {
        const curPrincipal = store.getSnapshot().principal;
        if (!curPrincipal && hint?.principal) {
          await store.setActivePrincipal(hint.principal);
        }
        // Preserve already-loaded cached events during transient re-verification or network errors
      } else {
        await store.setActivePrincipal(null);
      }
      paint();
    };

    unsubAuth = authClient.subscribe(handleAuthChange);
    unsubStore = store.subscribe(() => paint());

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onDocClick);

    const intervalMs = authClient.getConfig().syncIntervalMs || 60_000;
    syncTimer = setInterval(() => {
      if (document.visibilityState === "visible" && authClient.getState().authenticated) {
        void store.syncNow();
      }
    }, intervalMs);

    const curState = authClient.getState();
    const curStatus = getEffectiveAuthStatus(curState);
    const initialHint = readValidAuthHint(curState, authClient);
    if (curStatus === "unresolved" && initialHint?.principal) {
      await store.setActivePrincipal(initialHint.principal);
      paint();
    }

    if (!curState.checked) {
      await authClient.getSession();
    } else {
      await handleAuthChange(curState, { reason: "init" });
    }
    paint();
  })();

  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    releaseView?.();
    signal?.removeEventListener("abort", dispose);
    if (cleanupEditorViewport) {
      cleanupEditorViewport();
      cleanupEditorViewport = null;
    }
    unsubAuth();
    unsubStore();
    store?.destroy();
    themeObserver?.disconnect();
    colorSchemeMql?.removeEventListener?.("change", onColorSchemeChange);
    clearInterval(syncTimer);
    clearTimeout(toastTimer);
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("click", onDocClick);
  }
  signal?.addEventListener("abort", dispose, { once: true });
  return dispose;
}

export default { render };
