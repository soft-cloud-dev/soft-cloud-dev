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
    syncIdle: "Ready",
    syncOffline: "Offline ({count} pending)",
    syncOfflineNone: "Offline",
    syncError: "Sync error",
    lastSynced: "Last synced {time}",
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
    syncIdle: "Gotowy",
    syncOffline: "Offline ({count} oczekuje)",
    syncOfflineNone: "Offline",
    syncError: "Błąd synchronizacji",
    lastSynced: "Ostatnia synchr.: {time}",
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
    syncIdle: "Bereit",
    syncOffline: "Offline ({count} ausstehend)",
    syncOfflineNone: "Offline",
    syncError: "Sync-Fehler",
    lastSynced: "Zuletzt synchronisiert: {time}",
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
    syncIdle: "Listo",
    syncOffline: "Sin conexión ({count} pendiente)",
    syncOfflineNone: "Sin conexión",
    syncError: "Error de sincronización",
    lastSynced: "Última sincr.: {time}",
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
    syncIdle: "Prêt",
    syncOffline: "Hors ligne ({count} en attente)",
    syncOfflineNone: "Hors ligne",
    syncError: "Erreur de sync",
    lastSynced: "Dernière sync : {time}",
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

function installLightDismissFallback(dialogEl) {
  if (!dialogEl || "closedBy" in HTMLDialogElement.prototype) return;
  dialogEl.addEventListener("click", (event) => {
    if (event.target !== dialogEl) return;
    const rect = dialogEl.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialogEl.close();
  });
}

function render({ model, el }) {
  const baseUrl = String(window.__SC_ROOT_BASE_URL__ || "").replace(/\/+$/, "");
  ensureCalendarStylesheet(baseUrl, el);

  const root = document.createElement("div");
  root.className = "sc-cal";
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

  let view = model?.get?.("view") || "month";
  try {
    const saved = window.sessionStorage.getItem("sc-cal-view");
    if (saved === "month" || saved === "week" || saved === "day") view = saved;
  } catch {
    // Ignore storage error
  }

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
  let anchorDateKey = new Date().toISOString().slice(0, 10);
  let disposed = false;
  let authClient = null;
  let store = null;
  let syncTimer = null;
  let toastMessage = "";
  let toastTimer = null;
  let editorDialog = null;
  let selectedEventId = null;
  let deleteArmedEventId = null;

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
    if (view === "month") {
      anchorDateKey = addMonthsToKey(anchorDateKey, delta);
    } else if (view === "week") {
      anchorDateKey = addDaysToKey(anchorDateKey, delta * 7);
    } else {
      anchorDateKey = addDaysToKey(anchorDateKey, delta);
    }
    paint();
  }

  function setView(nextView) {
    view = nextView;
    try {
      window.sessionStorage.setItem("sc-cal-view", view);
    } catch {
      // Ignore
    }
    paint();
  }

  function openEditor({ event = null, defaultDate = anchorDateKey } = {}) {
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
    closeBtn.className = "sc-cal-btn";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", copy.cancel);
    closeBtn.addEventListener("click", () => dialog.close());
    head.append(h2, closeBtn);

    const form = document.createElement("form");
    form.className = "sc-cal-form";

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

    form.append(
      errorBanner,
      titleField,
      allDayWrap,
      startRow,
      endRow,
      dstWarn,
      metaRow,
      locField,
      descField,
      foot
    );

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
    });

    inner.append(head, form);
    dialog.appendChild(inner);
    root.appendChild(dialog);
    installLightDismissFallback(dialog);
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (editorDialog === dialog) editorDialog = null;
    });
    dialog.showModal();
    titleInput.focus();
  }

  fileInput.addEventListener("change", async () => {
    const copy = getCopy();
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file || !store) return;
    try {
      const text = await file.text();
      const drafts = parseIcsToEvents(text, displayTimeZone);
      const imported = await store.importEvents(drafts);
      setToast(fmt(copy.importedToast, { count: imported.length }));
    } catch (err) {
      setToast(fmt(copy.importErrorToast, { msg: err?.message || "Invalid file" }));
    }
  });

  function renderHeadingLabel() {
    const locale = getLocale();
    if (view === "month") return formatMonthHeading(anchorDateKey, locale);
    if (view === "day") return formatFullDateHeading(anchorDateKey, locale);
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
    const startTime = formatTimeLabel(evt.start, displayTimeZone, locale);
    const endTime = formatTimeLabel(evt.end, displayTimeZone, locale);
    if (startDate === endDate) {
      return `${formatFullDateHeading(startDate, locale)} · ${startTime} – ${endTime}`;
    }
    return `${formatFullDateHeading(startDate, locale)} ${startTime} – ${formatFullDateHeading(endDate, locale)} ${endTime}`;
  }

  function renderDetailsPanel(evt, copy, locale) {
    const panel = document.createElement("aside");
    panel.className = "sc-cal-details";
    panel.setAttribute("role", "complementary");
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
    delBtn.addEventListener("click", async () => {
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

    const footer = document.createElement("div");
    footer.className = "sc-cal-details__footer";
    const parts = [];
    if (evt.version != null) parts.push(`${copy.versionLabel}: v${evt.version}`);
    if (evt.updatedAt) {
      parts.push(`${copy.updatedLabel}: ${formatTimeLabel(evt.updatedAt, displayTimeZone, locale)}`);
    }
    if (evt.uid) parts.push(`${copy.uidLabel}: ${evt.uid}`);
    footer.textContent = parts.join(" · ");

    panel.append(head, title, dl, actions, footer);
    return panel;
  }

  function makeEventPill(evt, copy) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `sc-cal-pill sc-cal-pill--${evt.category || "work"}`;
    if (selectedEventId === evt.id) {
      btn.classList.add("sc-cal-pill--selected");
      btn.setAttribute("aria-pressed", "true");
    }
    if (!evt.allDay) {
      const t = document.createElement("span");
      t.className = "sc-cal-pill__time";
      t.textContent = formatTimeLabel(evt.start, displayTimeZone, getLocale());
      btn.appendChild(t);
    }
    const title = document.createElement("span");
    title.className = "sc-cal-pill__title";
    title.textContent = evt.title;
    btn.appendChild(title);
    btn.setAttribute("aria-label", `${evt.title} (${evt.allDay ? copy.allDay : formatTimeLabel(evt.start, displayTimeZone, getLocale())})`);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectEvent(evt);
    });
    return btn;
  }

  function paint() {
    const copy = getCopy();
    const authState = authClient?.getState?.() || { authenticated: false, config: { realm: "softcloud.dev" } };

    // Preserve hidden file input & open dialog across re-renders
    const keepNodes = [fileInput];
    if (editorDialog) keepNodes.push(editorDialog);

    const container = document.createElement("div");

    if (!authState.authenticated || !authState.user) {
      const gate = document.createElement("section");
      gate.className = "sc-cal-gate";
      const ey = document.createElement("p");
      ey.className = "sc-cal-gate__eyebrow";
      ey.textContent = copy.gateEyebrow;
      const h2 = document.createElement("h2");
      h2.textContent = copy.gateTitle;
      const p = document.createElement("p");
      p.textContent = fmt(copy.gateDesc, { realm: authState.config?.realm || "softcloud.dev" });
      const actions = document.createElement("div");
      actions.className = "sc-cal-gate__actions";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sc-cal-btn sc-cal-btn--primary";
      btn.textContent = copy.signInBtn;
      btn.addEventListener("click", () => {
        window.SoftCloudAccount?.openSignIn?.();
      });
      actions.appendChild(btn);
      gate.append(ey, h2, p, actions);
      container.appendChild(gate);
      root.replaceChildren(container, ...keepNodes);
      return;
    }

    const snap = store.getSnapshot();
    const locale = getLocale();
    const todayKey = getTodayKey(displayTimeZone);

    // 1. Toolbar
    const toolbar = document.createElement("div");
    toolbar.className = "sc-cal-toolbar";

    const navGroup = document.createElement("div");
    navGroup.className = "sc-cal-toolbar__group";
    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "sc-cal-btn";
    prevBtn.textContent = "‹";
    prevBtn.setAttribute("aria-label", copy.prev);
    prevBtn.addEventListener("click", () => stepAnchor(-1));
    const todayBtn = document.createElement("button");
    todayBtn.type = "button";
    todayBtn.className = "sc-cal-btn";
    todayBtn.textContent = copy.today;
    todayBtn.addEventListener("click", () => {
      anchorDateKey = getTodayKey(displayTimeZone);
      paint();
    });
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "sc-cal-btn";
    nextBtn.textContent = "›";
    nextBtn.setAttribute("aria-label", copy.next);
    nextBtn.addEventListener("click", () => stepAnchor(1));
    const heading = document.createElement("h2");
    heading.className = "sc-cal-heading";
    heading.textContent = renderHeadingLabel();
    navGroup.append(prevBtn, todayBtn, nextBtn, heading);

    const viewGroup = document.createElement("div");
    viewGroup.className = "sc-cal-toolbar__group";
    const tablist = document.createElement("div");
    tablist.className = "sc-cal-tablist";
    tablist.setAttribute("role", "tablist");
    for (const [key, label] of [
      ["month", copy.viewMonth],
      ["week", copy.viewWeek],
      ["day", copy.viewDay],
    ]) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "sc-cal-tab";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(view === key));
      tab.textContent = label;
      tab.addEventListener("click", () => setView(key));
      tablist.appendChild(tab);
    }

    const tzSel = document.createElement("select");
    tzSel.className = "sc-cal-select";
    tzSel.setAttribute("aria-label", copy.timezoneAria);
    for (const tz of listTimeZones(displayTimeZone)) {
      const opt = document.createElement("option");
      opt.value = tz;
      opt.textContent = tz;
      if (tz === displayTimeZone) opt.selected = true;
      tzSel.appendChild(opt);
    }
    tzSel.addEventListener("change", () => {
      displayTimeZone = tzSel.value;
      paint();
    });

    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "sc-cal-btn sc-cal-btn--primary";
    newBtn.textContent = `+ ${copy.newEvent}`;
    newBtn.addEventListener("click", () => openEditor({ defaultDate: anchorDateKey }));

    viewGroup.append(tablist, tzSel, newBtn);
    toolbar.append(navGroup, viewGroup);
    container.appendChild(toolbar);

    // 2. Status bar
    const statusBar = document.createElement("div");
    statusBar.className = "sc-cal-status-bar";
    const statusLeft = document.createElement("div");
    statusLeft.className = "sc-cal-toolbar__group";
    const pill = document.createElement("span");
    pill.className = `sc-cal-sync-pill sc-cal-sync-pill--${snap.syncStatus}`;
    pill.setAttribute("role", "status");
    if (snap.syncStatus === "synced") pill.textContent = copy.syncSynced;
    else if (snap.syncStatus === "syncing") pill.textContent = copy.syncSyncing;
    else if (snap.syncStatus === "offline") {
      pill.textContent =
        snap.pendingCount > 0
          ? fmt(copy.syncOffline, { count: snap.pendingCount })
          : copy.syncOfflineNone;
    } else if (snap.syncStatus === "error") pill.textContent = copy.syncError;
    else pill.textContent = copy.syncIdle;

    const principalSpan = document.createElement("span");
    principalSpan.className = "sc-cal-principal";
    principalSpan.textContent = authState.user.principal;
    statusLeft.append(pill, principalSpan);

    if (snap.lastSyncedAt && snap.syncStatus === "synced") {
      const lastEl = document.createElement("span");
      lastEl.className = "sc-cal-principal";
      lastEl.textContent = fmt(copy.lastSynced, {
        time: formatTimeLabel(snap.lastSyncedAt, displayTimeZone, locale),
      });
      statusLeft.appendChild(lastEl);
    }

    const statusRight = document.createElement("div");
    statusRight.className = "sc-cal-toolbar__group";
    const syncBtn = document.createElement("button");
    syncBtn.type = "button";
    syncBtn.className = "sc-cal-btn";
    syncBtn.textContent = copy.syncNow;
    syncBtn.disabled = snap.syncStatus === "syncing";
    syncBtn.addEventListener("click", () => void store.syncNow());

    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "sc-cal-btn";
    importBtn.textContent = copy.importIcs;
    importBtn.addEventListener("click", () => fileInput.click());

    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "sc-cal-btn";
    exportBtn.textContent = copy.exportIcs;
    exportBtn.addEventListener("click", () => {
      const ics = serializeEventsToIcs(snap.events, {
        calendarName: `${authState.user.uid} — SoftCloud`,
      });
      downloadIcsFile(ics, `softcloud-${authState.user.uid || "calendar"}.ics`);
      setToast(fmt(copy.exportedToast, { count: snap.events.length }));
    });
    statusRight.append(syncBtn, importBtn, exportBtn);
    statusBar.append(statusLeft, statusRight);
    container.appendChild(statusBar);

    // 3. Error / Conflict banners
    if (snap.syncStatus === "error" && snap.syncError) {
      const errBanner = document.createElement("div");
      errBanner.className = "sc-cal-banner sc-cal-banner--error";
      errBanner.setAttribute("role", "alert");
      errBanner.textContent = snap.syncError;
      container.appendChild(errBanner);
    }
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
      keepBtn.addEventListener("click", () => void store.resolveConflict(conflict.eventId, "keep-local"));
      const srvBtn = document.createElement("button");
      srvBtn.type = "button";
      srvBtn.className = "sc-cal-btn sc-cal-btn--primary";
      srvBtn.textContent = copy.useServer;
      srvBtn.addEventListener("click", () => void store.resolveConflict(conflict.eventId, "accept-server"));
      actions.append(keepBtn, srvBtn);
      banner.append(msg, actions);
      container.appendChild(banner);
    }

    // 4. Active View Surface
    const surface = document.createElement("div");
    surface.className = "sc-cal-surface";

    if (view === "month") {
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
        if (!cell.inCurrentMonth) cellEl.classList.add("sc-cal-day--outside");
        if (cell.dateKey === todayKey) cellEl.classList.add("sc-cal-day--today");

        const head = document.createElement("div");
        head.className = "sc-cal-day__head";
        const numBtn = document.createElement("button");
        numBtn.type = "button";
        numBtn.className = "sc-cal-day__num";
        numBtn.textContent = String(cell.day);
        numBtn.setAttribute("aria-label", formatFullDateHeading(cell.dateKey, locale));
        numBtn.addEventListener("click", () => {
          anchorDateKey = cell.dateKey;
          setView("day");
        });
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "sc-cal-day__add";
        addBtn.textContent = "+";
        addBtn.setAttribute("aria-label", `${copy.newEvent}: ${cell.dateKey}`);
        addBtn.addEventListener("click", () => openEditor({ defaultDate: cell.dateKey }));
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
      surface.append(wdBar, grid);
    } else if (view === "week") {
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
            card.className = `sc-cal-week-card sc-cal-pill--${evt.category || "work"}`;
            if (selectedEventId === evt.id) {
              card.classList.add("sc-cal-pill--selected");
              card.setAttribute("aria-pressed", "true");
            }
            const t = document.createElement("span");
            t.className = "sc-cal-week-card__time";
            t.textContent = evt.allDay
              ? copy.allDay
              : `${formatTimeLabel(evt.start, displayTimeZone, locale)}–${formatTimeLabel(evt.end, displayTimeZone, locale)}`;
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
      surface.appendChild(wrap);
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
            : `${formatTimeLabel(evt.start, displayTimeZone, locale)} – ${formatTimeLabel(evt.end, displayTimeZone, locale)} (${displayTimeZone})`;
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
          editBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openEditor({ event: evt });
          });
          card.append(main, editBtn);
          dayView.appendChild(card);
        }
      }
      surface.appendChild(dayView);
    }

    container.appendChild(surface);
    const toast = document.createElement("div");
    toast.className = "sc-cal-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.textContent = toastMessage;
    container.appendChild(toast);

    const selectedEvent = selectedEventId
      ? snap.events.find((e) => e.id === selectedEventId) || null
      : null;
    if (selectedEventId && !selectedEvent) {
      selectedEventId = null;
      deleteArmedEventId = null;
    }
    if (selectedEvent) {
      container.appendChild(renderDetailsPanel(selectedEvent, copy, locale));
    }

    root.replaceChildren(container, ...keepNodes);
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
  const onKeyDown = (e) => {
    if (e.key === "Escape" && selectedEventId && !editorDialog) {
      selectEvent(null);
    }
  };

  (async () => {
    const [authMod, storeMod, timeMod, icsMod, menuMod] = await Promise.all([
      import(`${baseUrl}/widgets/auth-client.mjs`),
      import(`${baseUrl}/widgets/calendar-store.mjs`),
      import(`${baseUrl}/widgets/calendar-time.mjs`),
      import(`${baseUrl}/widgets/ics-codec.mjs`),
      import(`${baseUrl}/widgets/account-menu.mjs`),
    ]);
    if (disposed) return;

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
      getLocalTimeZone,
      getTodayKey,
      getWeekdayLabels,
      listTimeZones,
      parseDateParts,
      zonedDateTimeToIso,
    } = timeMod);
    ({ downloadIcsFile, parseIcsToEvents, serializeEventsToIcs } = icsMod);
    ({ initSiteAccountMenu } = menuMod);

    displayTimeZone = getLocalTimeZone();
    anchorDateKey = getTodayKey(displayTimeZone);

    // Ensure global account menu & modal exist even if opened standalone.
    if (!window.SoftCloudAccount) {
      await initSiteAccountMenu({ baseUrl });
    }
    authClient = await getSharedAuthClient({ baseUrl });
    if (disposed) return;
    store = createCalendarStore({ authClient });

    const handleAuthChange = async (state, meta = {}) => {
      if (meta.reason === "logout" || meta.reason === "remote-logout") {
        await store.clearAccountData(meta.previousPrincipal || null);
      } else if (state.authenticated && state.user) {
        if (meta.previousPrincipal && meta.previousPrincipal !== state.user.principal) {
          await store.clearAccountData(meta.previousPrincipal);
        }
        if (state.user.timezone) {
          displayTimeZone = state.user.timezone;
        }
        await store.setActivePrincipal(state.user.principal, state.user.timezone);
        void store.syncNow();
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

    const intervalMs = authClient.getConfig().syncIntervalMs || 60_000;
    syncTimer = setInterval(() => {
      if (document.visibilityState === "visible" && authClient.getState().authenticated) {
        void store.syncNow();
      }
    }, intervalMs);

    const curState = authClient.getState();
    if (!curState.checked) {
      await authClient.getSession();
    } else {
      await handleAuthChange(curState, { reason: "init" });
    }
    paint();
  })();

  return () => {
    disposed = true;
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
  };
}

export default { render };
