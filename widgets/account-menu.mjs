/**
 * SoftCloud Global Account Menu & FreeIPA Sign-In Modal
 *
 * Mounts in both the custom Overview toolbar (#softcloud-account-menu-root) and
 * all MyST book-theme subpages, providing:
 * - Signed-out "Sign in" button opening an accessible <dialog closedby="any">
 *   (with Safari click-outside fallback) for FreeIPA credentials + optional OTP
 *   or OIDC SSO redirect.
 * - Signed-in account button + keyboard-navigable dropdown with My Calendar,
 *   FreeIPA Portal, and Sign out.
 * - Deferred :user-invalid validation + synchronized aria-invalid / aria-describedby.
 */

import { getSharedAuthClient, AccountError } from "./auth-client.mjs";

const LOCALE_COPY = {
  en: {
    signIn: "Sign in",
    signInTitle: "Sign in with FreeIPA",
    signInSubtitle: "Use your {realm} account to sync your personal calendar.",
    usernameLabel: "FreeIPA username",
    usernameHint: "Enter your uid or full principal (e.g. alice@{realm}).",
    usernameError: "Enter your FreeIPA username.",
    passwordLabel: "Password",
    passwordError: "Enter your password.",
    showPassword: "Show",
    hidePassword: "Hide",
    otpSummary: "Have a 2FA / OTP token?",
    otpLabel: "One-time passcode",
    otpHint: "6–8 digit code from your FreeIPA OTP token.",
    otpError: "Enter a 6–8 digit numeric code.",
    submit: "Sign in",
    submitting: "Signing in…",
    or: "or",
    ssoButton: "Continue with SoftCloud SSO",
    close: "Close sign-in dialog",
    freeipaPortal: "FreeIPA portal",
    resetPassword: "Change password in FreeIPA",
    accountMenu: "Account menu",
    myCalendar: "My Calendar",
    signOut: "Sign out",
    realmLabel: "Realm: {realm}",
    checkingSession: "Checking sign-in status",
    verifyingSession: "Verifying session…",
    sessionStale: "Session check failed — showing cached account",
    retrySession: "Retry session check",
    retryingSession: "Checking…",
    networkError: "Unable to reach the authentication service. Check your connection.",
    invalidCreds: "Invalid FreeIPA username, password, or one-time passcode.",
    passwordExpired: "Your FreeIPA password has expired. Update it in the FreeIPA portal.",
    rateLimited: "Too many sign-in attempts. Please wait and try again.",
    otpRequired: "Enter your 6-digit FreeIPA one-time passcode.",
  },
  pl: {
    signIn: "Zaloguj się",
    signInTitle: "Zaloguj się przez FreeIPA",
    signInSubtitle: "Użyj konta {realm}, aby zsynchronizować osobisty kalendarz.",
    usernameLabel: "Nazwa użytkownika FreeIPA",
    usernameHint: "Wpisz uid lub pełny identyfikator (np. alice@{realm}).",
    usernameError: "Wpisz nazwę użytkownika FreeIPA.",
    passwordLabel: "Hasło",
    passwordError: "Wpisz hasło.",
    showPassword: "Pokaż",
    hidePassword: "Ukryj",
    otpSummary: "Masz token 2FA / OTP?",
    otpLabel: "Kod jednorazowy",
    otpHint: "6–8 cyfr z tokenu OTP FreeIPA.",
    otpError: "Wpisz kod złożony z 6–8 cyfr.",
    submit: "Zaloguj się",
    submitting: "Logowanie…",
    or: "lub",
    ssoButton: "Kontynuuj z SoftCloud SSO",
    close: "Zamknij okno logowania",
    freeipaPortal: "Portal FreeIPA",
    resetPassword: "Zmień hasło w FreeIPA",
    accountMenu: "Menu konta",
    myCalendar: "Mój kalendarz",
    signOut: "Wyloguj się",
    realmLabel: "Domena: {realm}",
    checkingSession: "Sprawdzanie statusu logowania",
    verifyingSession: "Weryfikacja sesji…",
    sessionStale: "Nie udało się zweryfikować sesji — widok z pamięci",
    retrySession: "Ponów sprawdzenie sesji",
    retryingSession: "Sprawdzanie…",
    networkError: "Nie można połączyć się z usługą logowania.",
    invalidCreds: "Nieprawidłowy login, hasło lub kod OTP FreeIPA.",
    passwordExpired: "Hasło FreeIPA wygasło. Zmień je w portalu FreeIPA.",
    rateLimited: "Zbyt wiele prób logowania. Spróbuj później.",
    otpRequired: "Wpisz 6-cyfrowy kod OTP FreeIPA.",
  },
  de: {
    signIn: "Anmelden",
    signInTitle: "Mit FreeIPA anmelden",
    signInSubtitle: "Nutzen Sie Ihr {realm}-Konto, um Ihren Kalender zu synchronisieren.",
    usernameLabel: "FreeIPA-Benutzername",
    usernameHint: "UID oder vollständiger Principal (z. B. alice@{realm}).",
    usernameError: "Geben Sie Ihren FreeIPA-Benutzernamen ein.",
    passwordLabel: "Passwort",
    passwordError: "Geben Sie Ihr Passwort ein.",
    showPassword: "Zeigen",
    hidePassword: "Ausblenden",
    otpSummary: "2FA / OTP-Token vorhanden?",
    otpLabel: "Einmalpasswort",
    otpHint: "6–8 Ziffern aus Ihrem FreeIPA-OTP-Token.",
    otpError: "Geben Sie einen 6–8-stelligen Zahlencode ein.",
    submit: "Anmelden",
    submitting: "Anmeldung…",
    or: "oder",
    ssoButton: "Mit SoftCloud SSO fortfahren",
    close: "Anmeldedialog schließen",
    freeipaPortal: "FreeIPA-Portal",
    resetPassword: "Passwort in FreeIPA ändern",
    accountMenu: "Kontomenü",
    myCalendar: "Mein Kalender",
    signOut: "Abmelden",
    realmLabel: "Realm: {realm}",
    checkingSession: "Anmeldestatus wird geprüft",
    verifyingSession: "Sitzung wird überprüft…",
    sessionStale: "Sitzungsprüfung fehlgeschlagen — zwischengespeichertes Konto",
    retrySession: "Sitzungsprüfung wiederholen",
    retryingSession: "Prüfung…",
    networkError: "Der Authentifizierungsdienst ist nicht erreichbar.",
    invalidCreds: "Ungültiger Benutzername, Passwort oder OTP-Code.",
    passwordExpired: "Ihr FreeIPA-Passwort ist abgelaufen.",
    rateLimited: "Zu viele Versuche. Bitte warten Sie kurz.",
    otpRequired: "Bitte geben Sie Ihren 6-stelligen OTP-Code ein.",
  },
  es: {
    signIn: "Iniciar sesión",
    signInTitle: "Iniciar sesión con FreeIPA",
    signInSubtitle: "Usa tu cuenta de {realm} para sincronizar tu calendario personal.",
    usernameLabel: "Usuario de FreeIPA",
    usernameHint: "Introduce tu uid o principal (ej. alice@{realm}).",
    usernameError: "Introduce tu usuario de FreeIPA.",
    passwordLabel: "Contraseña",
    passwordError: "Introduce tu contraseña.",
    showPassword: "Mostrar",
    hidePassword: "Ocultar",
    otpSummary: "¿Tienes un token 2FA / OTP?",
    otpLabel: "Código de un solo uso",
    otpHint: "Código de 6–8 dígitos de tu token OTP.",
    otpError: "Introduce un código numérico de 6–8 dígitos.",
    submit: "Iniciar sesión",
    submitting: "Iniciando sesión…",
    or: "o",
    ssoButton: "Continuar con SoftCloud SSO",
    close: "Cerrar diálogo",
    freeipaPortal: "Portal FreeIPA",
    resetPassword: "Cambiar contraseña en FreeIPA",
    accountMenu: "Menú de cuenta",
    myCalendar: "Mi calendario",
    signOut: "Cerrar sesión",
    realmLabel: "Reino: {realm}",
    checkingSession: "Comprobando estado de sesión",
    verifyingSession: "Verificando sesión…",
    sessionStale: "Error al verificar sesión — cuenta en caché",
    retrySession: "Reintentar comprobación",
    retryingSession: "Comprobando…",
    networkError: "No se pudo conectar al servicio de autenticación.",
    invalidCreds: "Usuario, contraseña o código OTP incorrectos.",
    passwordExpired: "Tu contraseña de FreeIPA ha caducado.",
    rateLimited: "Demasiados intentos. Espera un momento.",
    otpRequired: "Introduce tu código OTP de 6 dígitos.",
  },
  fr: {
    signIn: "Connexion",
    signInTitle: "Connexion avec FreeIPA",
    signInSubtitle: "Utilisez votre compte {realm} pour synchroniser votre calendrier.",
    usernameLabel: "Identifiant FreeIPA",
    usernameHint: "Saisissez votre uid ou principal (ex. alice@{realm}).",
    usernameError: "Saisissez votre identifiant FreeIPA.",
    passwordLabel: "Mot de passe",
    passwordError: "Saisissez votre mot de passe.",
    showPassword: "Afficher",
    hidePassword: "Masquer",
    otpSummary: "Vous avez un code 2FA / OTP ?",
    otpLabel: "Code à usage unique",
    otpHint: "Code de 6 à 8 chiffres de votre jeton OTP.",
    otpError: "Saisissez un code de 6 à 8 chiffres.",
    submit: "Se connecter",
    submitting: "Connexion…",
    or: "ou",
    ssoButton: "Continuer avec SoftCloud SSO",
    close: "Fermer la fenêtre de connexion",
    freeipaPortal: "Portail FreeIPA",
    resetPassword: "Changer le mot de passe",
    accountMenu: "Menu du compte",
    myCalendar: "Mon calendrier",
    signOut: "Déconnexion",
    realmLabel: "Domaine : {realm}",
    checkingSession: "Vérification de la session",
    verifyingSession: "Vérification de la session…",
    sessionStale: "Échec de vérification — compte en cache",
    retrySession: "Réessayer la vérification",
    retryingSession: "Vérification…",
    networkError: "Service d’authentification inaccessible.",
    invalidCreds: "Identifiant, mot de passe ou code OTP invalide.",
    passwordExpired: "Votre mot de passe FreeIPA a expiré.",
    rateLimited: "Trop de tentatives. Veuillez patienter.",
    otpRequired: "Saisissez votre code OTP à 6 chiffres.",
  },
};

function getLocale(doc = document) {
  const raw =
    doc?.documentElement?.getAttribute?.("lang") ||
    doc?.querySelector?.('meta[name="sc-locale"]')?.getAttribute?.("content") ||
    "en";
  const code = String(raw).trim().toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(LOCALE_COPY, code) ? code : "en";
}

function getCopy(doc = document) {
  return LOCALE_COPY[getLocale(doc)] || LOCALE_COPY.en;
}

function fmt(template, vars = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ""));
}

function makeSvg(pathD, viewBox = "0 0 24 24", doc = document) {
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);
  return svg;
}

function getInitials(user) {
  const src = String(user?.displayName || user?.uid || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function resolveCalendarHref(baseUrl, doc) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const manifest =
    (typeof window !== "undefined" && (window.__SC_ROUTE_MANIFEST__ || null)) || null;
  const locale = getLocale(doc);
  const calPage = manifest?.pages?.calendar;
  const locEntry = calPage?.translations?.[locale];
  if (locEntry?.available && locEntry?.route) {
    return locEntry.route.endsWith("/") ? locEntry.route : `${locEntry.route}/`;
  }
  if (locale && locale !== "en") {
    return `${cleanBase}/${locale}/calendar/`;
  }
  return `${cleanBase}/calendar/`;
}

function installLightDismissFallback(dialogEl) {
  if (
    !dialogEl ||
    (typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype)
  ) {
    return;
  }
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

function installDeferredValidation(formEl, doc) {
  const supportsUserInvalid =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("selector(:user-invalid)");
  const dirty = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();

  let announcer = doc.getElementById("sc-acc-live-announcer");
  if (!announcer) {
    announcer = doc.createElement("div");
    announcer.id = "sc-acc-live-announcer";
    announcer.className = "sc-acc-visually-hidden";
    announcer.setAttribute("aria-live", "polite");
    doc.body.appendChild(announcer);
  }
  let announceTimer;

  function linkError(input, shown) {
    const errorId = input.dataset?.error;
    if (!errorId) return;
    const ids = (input.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) input.setAttribute("aria-describedby", ids.join(" "));
    else input.removeAttribute("aria-describedby");
  }

  function isFieldInvalid(input) {
    if (supportsUserInvalid) {
      return input.matches(":user-invalid");
    }
    return input.classList.contains("user-invalid-fallback");
  }

  function syncAria(input, shouldAnnounce = false) {
    if (!input.matches?.("input, select, textarea")) return;
    const invalid = isFieldInvalid(input);
    if (invalid) {
      if (shouldAnnounce && !announced.has(input)) {
        const errNode = input.dataset?.error ? doc.getElementById(input.dataset.error) : null;
        if (errNode) {
          clearTimeout(announceTimer);
          announcer.textContent = "";
          const msg = errNode.textContent.trim();
          announceTimer = setTimeout(() => {
            announcer.textContent = msg;
          }, 400);
        }
        announced.add(input);
      }
      input.setAttribute("aria-invalid", "true");
      linkError(input, true);
      flagged.add(input);
    } else if (flagged.has(input) || input.getAttribute("aria-invalid") !== "true") {
      input.setAttribute("aria-invalid", "false");
      linkError(input, false);
      flagged.delete(input);
      announced.delete(input);
    }
  }

  function updateFallbackState(input) {
    const valid = input.validity.valid;
    input.classList.toggle("user-invalid-fallback", !valid);
    input.classList.toggle("user-valid-fallback", valid);
    syncAria(input, true);
  }

  for (const el of formEl.querySelectorAll("input, select, textarea")) {
    el.setAttribute("aria-invalid", "false");
  }

  formEl.addEventListener("blur", (e) => {
    const el = e.target;
    if (!el.matches?.("input, select, textarea")) return;
    if (!supportsUserInvalid) {
      const s = dirty.get(el) || { interacted: false, blurred: false };
      s.blurred = true;
      dirty.set(el, s);
      if (s.interacted) updateFallbackState(el);
    } else {
      syncAria(el, true);
    }
  }, true);

  formEl.addEventListener("input", (e) => {
    const el = e.target;
    if (!el.matches?.("input, select, textarea")) return;
    if (!supportsUserInvalid) {
      const s = dirty.get(el) || { interacted: false, blurred: false };
      s.interacted = true;
      dirty.set(el, s);
      if (s.blurred) updateFallbackState(el);
    } else {
      syncAria(el, false);
    }
  });

  formEl.addEventListener("invalid", (e) => {
    const el = e.target;
    if (!el.matches?.("input, select, textarea")) return;
    announced.add(el);
    if (!supportsUserInvalid) {
      dirty.set(el, { interacted: true, blurred: true });
      updateFallbackState(el);
    } else {
      syncAria(el, false);
    }
  }, true);

  formEl.addEventListener("reset", () => {
    setTimeout(() => {
      for (const el of formEl.querySelectorAll("input, select, textarea")) {
        dirty.delete(el);
        el.classList.remove("user-invalid-fallback", "user-valid-fallback");
        el.setAttribute("aria-invalid", "false");
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
      }
    });
  });
}

let activeDialogController = null;

function makeIdentityImg(doc, src, className, { width, height } = {}) {
  const img = doc.createElement("img");
  img.className = className;
  // Defer fetching dialog artwork until open() so closed dialogs add zero page-load requests.
  img.dataset.scSrc = src;
  img.alt = "";
  img.setAttribute("decoding", "async");
  if (width) img.width = width;
  if (height) img.height = height;
  return img;
}

function ensureAuthDialog(authClient, doc = document, baseUrl = "") {
  if (
    activeDialogController &&
    activeDialogController.element?.isConnected &&
    activeDialogController.element?.ownerDocument === doc &&
    activeDialogController.authClient === authClient
  ) {
    return activeDialogController;
  }

  let dialog = doc.getElementById("sc-auth-dialog");
  if (dialog) dialog.remove();

  const copy = getCopy(doc);
  const cfg = authClient.getConfig();
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const idBase = `${cleanBase}/static/identity/rc.4`;

  dialog = doc.createElement("dialog");
  dialog.id = "sc-auth-dialog";
  dialog.className = "sc-auth-dialog";
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-labelledby", "sc-auth-dialog-title");

  // Quiet-zone container framing an opaque #FFFFFF / #0B0F19 UI island.
  const panel = doc.createElement("div");
  panel.className = "sc-auth-dialog__panel";
  panel.append(
    makeIdentityImg(
      doc,
      `${idBase}/graphics/light/cross/pattern/lattice.svg`,
      "sc-id-mark-light sc-auth-dialog__bg"
    ),
    makeIdentityImg(
      doc,
      `${idBase}/graphics/dark/cross/pattern/lattice.svg`,
      "sc-id-mark-dark sc-auth-dialog__bg"
    )
  );

  const inner = doc.createElement("div");
  inner.className = "sc-auth-dialog__inner";

  // Header
  const head = doc.createElement("div");
  head.className = "sc-auth-dialog__head";
  const brand = doc.createElement("div");
  brand.className = "sc-auth-dialog__brand";
  const headText = doc.createElement("div");
  headText.className = "sc-auth-dialog__head-text";
  const eyebrow = doc.createElement("p");
  eyebrow.className = "sc-auth-dialog__eyebrow";
  eyebrow.textContent = "SoftCloud Identity";
  const title = doc.createElement("h2");
  title.id = "sc-auth-dialog-title";
  title.className = "sc-auth-dialog__title";
  title.textContent = copy.signInTitle;
  const subtitle = doc.createElement("p");
  subtitle.className = "sc-auth-dialog__subtitle";
  subtitle.textContent = fmt(copy.signInSubtitle, { realm: cfg.realm });
  headText.append(eyebrow, title);
  brand.append(
    makeIdentityImg(
      doc,
      `${idBase}/svg/cross.svg`,
      "sc-id-mark-light sc-auth-dialog__mark",
      { width: 36, height: 36 }
    ),
    makeIdentityImg(
      doc,
      `${idBase}/svg/cross-dark.svg`,
      "sc-id-mark-dark sc-auth-dialog__mark",
      { width: 36, height: 36 }
    ),
    headText
  );

  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sc-auth-dialog__close";
  closeBtn.setAttribute("aria-label", copy.close);
  closeBtn.appendChild(makeSvg("M6 6L18 18M18 6L6 18", "0 0 24 24", doc));
  closeBtn.addEventListener("click", () => dialog.close());
  head.append(brand, closeBtn);

  // Alert box
  const alertBox = doc.createElement("div");
  alertBox.className = "sc-auth-alert";
  alertBox.setAttribute("role", "alert");
  alertBox.hidden = true;

  // Credentials form
  const form = doc.createElement("form");
  form.className = "sc-auth-form";
  form.method = "post";
  form.noValidate = false;

  // Username field
  const userField = doc.createElement("div");
  userField.className = "sc-auth-field";
  const userLabel = doc.createElement("label");
  userLabel.htmlFor = "sc-auth-username";
  userLabel.textContent = copy.usernameLabel;
  const userHint = doc.createElement("span");
  userHint.id = "sc-auth-username-hint";
  userHint.className = "sc-auth-hint";
  userHint.textContent = fmt(copy.usernameHint, { realm: cfg.realm });
  const userInput = doc.createElement("input");
  userInput.type = "text";
  userInput.id = "sc-auth-username";
  userInput.name = "username";
  userInput.autocomplete = "username";
  userInput.setAttribute("spellcheck", "false");
  userInput.setAttribute("autocorrect", "off");
  userInput.setAttribute("autocapitalize", "none");
  userInput.setAttribute("enterkeyhint", "next");
  userInput.setAttribute("aria-describedby", userHint.id);
  userInput.dataset.error = "sc-auth-username-error";
  userInput.required = true;
  const userErr = doc.createElement("div");
  userErr.id = "sc-auth-username-error";
  userErr.className = "sc-auth-field-error";
  userErr.textContent = copy.usernameError;
  userField.append(userLabel, userHint, userInput, userErr);

  // Password field
  const pwField = doc.createElement("div");
  pwField.className = "sc-auth-field";
  const pwLabel = doc.createElement("label");
  pwLabel.htmlFor = "sc-auth-password";
  pwLabel.textContent = copy.passwordLabel;
  const pwWrap = doc.createElement("div");
  pwWrap.className = "sc-auth-input-wrap";
  const pwInput = doc.createElement("input");
  pwInput.type = "password";
  pwInput.id = "sc-auth-password";
  pwInput.name = "password";
  pwInput.autocomplete = "current-password";
  pwInput.setAttribute("enterkeyhint", "done");
  pwInput.dataset.pw = "1";
  pwInput.dataset.error = "sc-auth-password-error";
  pwInput.required = true;
  const pwToggle = doc.createElement("button");
  pwToggle.type = "button";
  pwToggle.className = "sc-auth-pw-toggle";
  pwToggle.setAttribute("aria-pressed", "false");
  pwToggle.textContent = copy.showPassword;
  pwToggle.addEventListener("click", () => {
    const showing = pwInput.type === "text";
    pwInput.type = showing ? "password" : "text";
    pwToggle.setAttribute("aria-pressed", String(!showing));
    pwToggle.textContent = showing ? copy.showPassword : copy.hidePassword;
  });
  pwWrap.append(pwInput, pwToggle);
  const pwErr = doc.createElement("div");
  pwErr.id = "sc-auth-password-error";
  pwErr.className = "sc-auth-field-error";
  pwErr.textContent = copy.passwordError;
  pwField.append(pwLabel, pwWrap, pwErr);

  // Optional OTP details
  const otpDetails = doc.createElement("details");
  otpDetails.className = "sc-auth-otp-details";
  const otpSummary = doc.createElement("summary");
  otpSummary.textContent = copy.otpSummary;
  const otpField = doc.createElement("div");
  otpField.className = "sc-auth-field";
  const otpLabel = doc.createElement("label");
  otpLabel.htmlFor = "sc-auth-otp";
  otpLabel.textContent = copy.otpLabel;
  const otpHint = doc.createElement("span");
  otpHint.id = "sc-auth-otp-hint";
  otpHint.className = "sc-auth-hint";
  otpHint.textContent = copy.otpHint;
  const otpInput = doc.createElement("input");
  otpInput.type = "text";
  otpInput.id = "sc-auth-otp";
  otpInput.name = "otp";
  otpInput.setAttribute("inputmode", "numeric");
  otpInput.setAttribute("autocomplete", "one-time-code");
  otpInput.setAttribute("pattern", "[0-9]{6,8}");
  otpInput.setAttribute("aria-describedby", otpHint.id);
  otpInput.dataset.error = "sc-auth-otp-error";
  const otpErr = doc.createElement("div");
  otpErr.id = "sc-auth-otp-error";
  otpErr.className = "sc-auth-field-error";
  otpErr.textContent = copy.otpError;
  otpField.append(otpLabel, otpHint, otpInput, otpErr);
  otpDetails.append(otpSummary, otpField);

  const submitBtn = doc.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "sc-auth-submit";
  submitBtn.textContent = copy.submit;

  form.append(alertBox, userField, pwField, otpDetails, submitBtn);

  // SSO button (if enabled by config)
  const ssoContainer = doc.createElement("div");
  const showCreds = cfg.authMode === "bff-credentials" || cfg.authMode === "both";
  const showOidc = cfg.authMode === "oidc-redirect" || cfg.authMode === "both";
  form.hidden = !showCreds;
  if (showOidc) {
    if (showCreds) {
      const divider = doc.createElement("div");
      divider.className = "sc-auth-divider";
      divider.style.margin = "0.9rem 0";
      const span = doc.createElement("span");
      span.textContent = copy.or;
      divider.appendChild(span);
      ssoContainer.appendChild(divider);
    }
    const oidcBtn = doc.createElement("button");
    oidcBtn.type = "button";
    oidcBtn.className = "sc-auth-oidc-btn";
    oidcBtn.textContent = copy.ssoButton;
    oidcBtn.addEventListener("click", () => {
      authClient.startOidcLogin(window.location.href);
    });
    ssoContainer.appendChild(oidcBtn);
  }

  // Footer
  const foot = doc.createElement("div");
  foot.className = "sc-auth-foot";
  const realmSpan = doc.createElement("span");
  realmSpan.textContent = fmt(copy.realmLabel, { realm: cfg.realm });
  const portalLink = doc.createElement("a");
  portalLink.href = cfg.freeipaPortalUrl;
  portalLink.target = "_blank";
  portalLink.rel = "noopener noreferrer";
  portalLink.textContent = copy.freeipaPortal;
  foot.append(realmSpan, portalLink);

  inner.append(head, subtitle, form, ssoContainer, foot);
  panel.appendChild(inner);
  dialog.appendChild(panel);
  doc.body.appendChild(dialog);

  installLightDismissFallback(dialog);
  installDeferredValidation(form, doc);

  function clearAlert() {
    alertBox.hidden = true;
    alertBox.replaceChildren();
  }

  function showAlert(err, { showRetry = false } = {}) {
    alertBox.replaceChildren();
    const curCopy = getCopy(doc);
    let msg = err?.message || curCopy.networkError;
    if (err instanceof AccountError) {
      if (err.code === "INVALID_CREDENTIALS") msg = curCopy.invalidCreds;
      else if (err.code === "PASSWORD_EXPIRED") msg = curCopy.passwordExpired;
      else if (err.code === "RATE_LIMITED") msg = curCopy.rateLimited;
      else if (err.code === "OTP_REQUIRED") {
        msg = curCopy.otpRequired;
        otpDetails.open = true;
        otpInput.focus();
      } else if (err.code === "NETWORK_ERROR") {
        msg = curCopy.networkError;
      }
    }
    const textNode = doc.createTextNode(msg);
    alertBox.appendChild(textNode);
    if (err?.code === "PASSWORD_EXPIRED" && err?.resetUrl) {
      alertBox.appendChild(doc.createTextNode(" "));
      const link = doc.createElement("a");
      link.href = err.resetUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = curCopy.resetPassword;
      alertBox.appendChild(link);
    }
    if (showRetry) {
      alertBox.appendChild(doc.createTextNode(" "));
      const retryBtn = doc.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "sc-auth-retry-btn";
      retryBtn.textContent = curCopy.retrySession;
      retryBtn.addEventListener("click", async () => {
        retryBtn.disabled = true;
        retryBtn.textContent = curCopy.retryingSession;
        const next = await authClient.getSession({ force: true });
        if (next.authenticated) {
          dialog.close();
        } else if (next.status === "unauthenticated") {
          clearAlert();
        } else {
          showAlert(next.error, { showRetry: true });
        }
      });
      alertBox.appendChild(retryBtn);
    }
    alertBox.hidden = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearAlert();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const curCopy = getCopy(doc);
    submitBtn.disabled = true;
    submitBtn.textContent = curCopy.submitting;
    try {
      await authClient.login({
        username: userInput.value,
        password: pwInput.value,
        otp: otpInput.value,
      });
      pwInput.value = "";
      otpInput.value = "";
      form.reset();
      dialog.close();
    } catch (err) {
      showAlert(err);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = curCopy.submit;
    }
  });

  function emitAccOverlay(name, detail) {
    const accWin = doc.defaultView || (typeof window !== "undefined" ? window : null);
    if (!accWin || typeof accWin.dispatchEvent !== "function" || typeof accWin.CustomEvent !== "function") return;
    accWin.dispatchEvent(new accWin.CustomEvent(name, { detail }));
  }

  dialog.addEventListener("close", () => {
    clearAlert();
    pwInput.value = "";
    otpInput.value = "";
    if (typeof window !== "undefined" && window.__SC_MODAL_COORDINATOR__) {
      window.__SC_MODAL_COORDINATOR__.popModal("auth");
    }
    emitAccOverlay("sc:overlay-close", { id: "account-dialog", reason: "dismiss" });
  });

  const accWin = doc.defaultView || (typeof window !== "undefined" ? window : null);
  if (accWin && typeof accWin.addEventListener === "function") {
    accWin.addEventListener("sc:overlay-open", (event) => {
      const id = event?.detail?.id;
      if (id && id !== "account-dialog" && dialog.open) {
        dialog.close();
      }
    });
  }

  function hydrateIdentityArtwork() {
    for (const img of dialog.querySelectorAll("img[data-sc-src]")) {
      if (!img.getAttribute("src")) {
        img.src = img.dataset.scSrc;
      }
    }
  }

  activeDialogController = {
    open() {
      if (!dialog.isConnected && doc.body) {
        doc.body.appendChild(dialog);
      }
      hydrateIdentityArtwork();
      clearAlert();
      const curState = authClient.getState();
      if (curState.status === "error" && curState.error) {
        showAlert(curState.error, { showRetry: true });
      }
      if (!dialog.open) {
        emitAccOverlay("sc:overlay-open", { id: "account-dialog", source: dialog });
        if (typeof window !== "undefined" && window.__SC_MODAL_COORDINATOR__) {
          window.__SC_MODAL_COORDINATOR__.pushModal("auth", dialog, doc.activeElement, () => {
            if (dialog.open) dialog.close();
          });
        }
        dialog.showModal();
      }
      if (showCreds) {
        userInput.focus();
      }
    },
    close() {
      if (dialog.open) dialog.close();
    },
    authClient,
    element: dialog,
    dialog,
  };
  return activeDialogController;
}

function isMystSubpage(doc = document) {
  if (doc?.documentElement?.hasAttribute?.("data-sc-overview-shell")) return false;
  return Boolean(
    (typeof window !== "undefined" && (window.__remixContext || window.__remixManifest)) ||
      doc?.querySelector?.('.myst-top-nav-bar, #myst-primary-sidebar, script[src*="entry.client"]')
  );
}

function isHydrationReady(doc = document) {
  if (!isMystSubpage(doc)) return true;
  return typeof window !== "undefined" && window.__SC_MYST_HYDRATED__ === true;
}

function waitForPostHydration(doc = document, timeoutMs = 5000) {
  if (isHydrationReady(doc)) return Promise.resolve();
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

/**
 * Find or create a stable host element in the MyST top navigation bar (after
 * `.myst-theme-button`), the Overview toolbar, or a header fallback.
 * @param {Document} doc
 * @param {string} baseUrl
 */
export function ensureAccountMenuHost(doc = document, baseUrl = "") {
  const topNav = doc.querySelector(".myst-top-nav-bar");
  const topThemeBtn = topNav?.querySelector(".myst-theme-button");
  const existing = doc.getElementById("softcloud-account-menu-root");

  if (existing) {
    if (!existing.dataset.scAccountMenu) {
      existing.dataset.scAccountMenu = "1";
    }
    if (baseUrl && !existing.dataset.scBaseUrl) {
      existing.dataset.scBaseUrl = baseUrl;
    }
    if (topNav && !topNav.contains(existing)) {
      existing.classList.remove("sc-acc-host--sidebar-footer", "sc-acc-host-floating");
      if (topThemeBtn?.parentElement) {
        topThemeBtn.parentElement.insertBefore(existing, topThemeBtn.nextSibling);
      } else {
        const utilityCluster = topNav.querySelector(":scope > div:nth-child(2)") || topNav;
        utilityCluster.appendChild(existing);
      }
    }
    return existing;
  }

  const host = doc.createElement("div");
  host.id = "softcloud-account-menu-root";
  host.dataset.scAccountMenu = "1";
  host.dataset.scBaseUrl = baseUrl;
  host.className = "sc-acc-host";

  if (topNav) {
    if (topThemeBtn?.parentElement) {
      topThemeBtn.parentElement.insertBefore(host, topThemeBtn.nextSibling);
      return host;
    }
    const topLangRoot = topNav.querySelector("#softcloud-lang-switcher-root");
    if (topLangRoot?.parentElement) {
      topLangRoot.parentElement.insertBefore(host, topLangRoot.nextSibling);
      return host;
    }
    const utilityCluster = topNav.querySelector(":scope > div:nth-child(2)") || topNav;
    utilityCluster.appendChild(host);
    return host;
  }
  const overviewToolbar = doc.querySelector("header.toolbar");
  if (overviewToolbar) {
    host.classList.add("popup");
    overviewToolbar.appendChild(host);
    return host;
  }
  const langRoot = doc.getElementById("softcloud-lang-switcher-root");
  if (langRoot?.parentElement) {
    langRoot.parentElement.insertBefore(host, langRoot.nextSibling);
    return host;
  }
  const headerEnd = doc.querySelector(".navbar-header-items__end, .myst-header-bar");
  if (headerEnd) {
    headerEnd.appendChild(host);
    return host;
  }
  host.classList.add("sc-acc-host-floating");
  doc.body.appendChild(host);
  return host;
}

/**
 * Mount the interactive Account Menu inside `hostEl`.
 * @param {HTMLElement} hostEl
 * @param {object} [opts]
 */
function resolveAccountRenderMode(state) {
  const status =
    state?.status ||
    (state?.authenticated && state?.user
      ? "authenticated"
      : !state?.checked
        ? "unresolved"
        : state?.error
          ? "error"
          : "unauthenticated");

  if (status === "authenticated" && state?.user) {
    return { mode: "authenticated", account: state.user };
  }
  if (status === "unresolved") {
    if (state?.uiHint?.uid) {
      return { mode: "verifying", account: state.uiHint };
    }
    return { mode: "unresolved", account: null };
  }
  if (status === "error") {
    if (state?.uiHint?.uid) {
      return { mode: "stale", account: state.uiHint };
    }
    return { mode: "error", account: null };
  }
  return { mode: "unauthenticated", account: null };
}

/**
 * Mount the interactive Account Menu inside `hostEl`.
 * @param {HTMLElement} hostEl
 * @param {object} [opts]
 */
export async function mountAccountMenu(hostEl, opts = {}) {
  if (!hostEl) return null;
  const doc = hostEl.ownerDocument || document;
  const win = opts.win !== undefined ? opts.win : (typeof window !== "undefined" ? window : null);
  const baseUrl = String(
    opts.baseUrl ?? hostEl.dataset?.scBaseUrl ?? win?.__SC_ROOT_BASE_URL__ ?? ""
  ).replace(/\/+$/, "");

  const authClient = opts.authClient ?? (await getSharedAuthClient({ baseUrl, doc, win }));
  if (typeof hostEl._scAccCleanup === "function") {
    hostEl._scAccCleanup();
  }
  const dialogCtrl = ensureAuthDialog(authClient, doc, baseUrl);

  hostEl.classList.add("sc-acc-host");
  hostEl.classList.remove("sc-acc-host--sidebar-footer");
  if (hostEl.closest?.("header.toolbar")) {
    hostEl.classList.add("popup");
  }

  let menuOpen = false;
  let currentMode = null;
  let triggerBtn = null;
  let menuEl = null;

  function emitMenuOverlay(name, detail) {
    if (!win || typeof win.dispatchEvent !== "function" || typeof win.CustomEvent !== "function") return;
    win.dispatchEvent(new win.CustomEvent(name, { detail }));
  }

  function setMenuOpen(next, restoreFocus = false) {
    const nextBool = Boolean(next);
    const changed = nextBool !== menuOpen;
    menuOpen = nextBool;
    if (menuEl) {
      menuEl.hidden = !menuOpen;
      if (menuOpen) {
        menuEl.style.left = "";
        menuEl.style.right = "";
        const rect = menuEl.getBoundingClientRect?.();
        const vw = doc.documentElement?.clientWidth || win?.innerWidth || 0;
        if (rect && vw > 0 && rect.left < 8) {
          menuEl.style.right = `${Math.round(rect.left - 8)}px`;
        }
      }
    }
    if (triggerBtn) triggerBtn.setAttribute("aria-expanded", String(menuOpen));
    if (menuOpen && menuEl) {
      if (changed) emitMenuOverlay("sc:overlay-open", { id: "account-menu", source: triggerBtn });
      const firstItem = menuEl.querySelector?.('[role="menuitem"]');
      firstItem?.focus?.({ preventScroll: true });
    } else if (!menuOpen) {
      if (changed) emitMenuOverlay("sc:overlay-close", { id: "account-menu", reason: "dismiss" });
      if (restoreFocus) {
        triggerBtn?.focus?.({ preventScroll: true });
      }
    }
  }

  if (win && typeof win.addEventListener === "function") {
    win.addEventListener("sc:overlay-open", (event) => {
      const id = event?.detail?.id;
      if (id && id !== "account-menu" && menuOpen) {
        setMenuOpen(false);
      }
    });
  }

  function render(state) {
    const copy = getCopy(doc);
    const { mode, account } = resolveAccountRenderMode(state);
    const preserveOpen = menuOpen && currentMode === "verifying" && mode === "authenticated";
    currentMode = mode;

    hostEl.replaceChildren();
    hostEl.dataset.authState = mode;
    menuEl = null;
    menuOpen = false;

    if (mode === "unresolved") {
      triggerBtn = doc.createElement("div");
      triggerBtn.id = "sc-account-trigger";
      triggerBtn.className = "sc-acc-trigger sc-acc-trigger--unresolved";
      triggerBtn.setAttribute("role", "status");
      triggerBtn.setAttribute("aria-busy", "true");
      triggerBtn.setAttribute("aria-label", copy.checkingSession);
      triggerBtn.dataset.authState = "unresolved";

      const dot = doc.createElement("span");
      dot.className = "sc-acc-skeleton-dot";
      dot.setAttribute("aria-hidden", "true");

      const bar = doc.createElement("span");
      bar.className = "sc-acc-skeleton-bar";
      bar.setAttribute("aria-hidden", "true");

      triggerBtn.append(dot, bar);
      hostEl.appendChild(triggerBtn);
      return;
    }

    if (mode === "unauthenticated" || mode === "error") {
      triggerBtn = doc.createElement("button");
      triggerBtn.type = "button";
      triggerBtn.id = "sc-account-trigger";
      triggerBtn.className =
        mode === "error"
          ? "sc-acc-trigger sc-acc-trigger--signed-out sc-acc-trigger--error"
          : "sc-acc-trigger sc-acc-trigger--signed-out";
      triggerBtn.dataset.authState = mode;
      triggerBtn.setAttribute("aria-haspopup", "dialog");
      triggerBtn.setAttribute(
        "aria-label",
        mode === "error" ? `${copy.signInTitle} (${copy.retrySession})` : copy.signInTitle
      );
      triggerBtn.appendChild(
        makeSvg("M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3", "0 0 24 24", doc)
      );
      const label = doc.createElement("span");
      label.className = "sc-acc-trigger__label";
      label.textContent = copy.signIn;
      triggerBtn.appendChild(label);
      triggerBtn.addEventListener("click", () => dialogCtrl.open());
      hostEl.appendChild(triggerBtn);
      return;
    }

    const user = account;
    triggerBtn = doc.createElement("button");
    triggerBtn.type = "button";
    triggerBtn.id = "sc-account-trigger";
    triggerBtn.className = "sc-acc-trigger";
    if (mode === "verifying") {
      triggerBtn.classList.add("sc-acc-trigger--verifying");
      triggerBtn.setAttribute("aria-busy", "true");
    } else if (mode === "stale") {
      triggerBtn.classList.add("sc-acc-trigger--stale");
    }
    triggerBtn.dataset.authState = mode;
    triggerBtn.setAttribute("aria-haspopup", "menu");
    triggerBtn.setAttribute("aria-expanded", "false");
    triggerBtn.setAttribute("aria-controls", "sc-account-dropdown");
    triggerBtn.setAttribute("aria-label", `${copy.accountMenu}: ${user.displayName}`);

    const avatar = doc.createElement("span");
    avatar.className = "sc-acc-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = getInitials(user);

    const uidSpan = doc.createElement("span");
    uidSpan.className = "sc-acc-trigger__label";
    uidSpan.textContent = user.uid || user.displayName;
    triggerBtn.append(avatar, uidSpan);

    menuEl = doc.createElement("div");
    menuEl.id = "sc-account-dropdown";
    menuEl.className = "sc-acc-menu";
    menuEl.setAttribute("role", "menu");
    menuEl.hidden = true;

    const header = doc.createElement("div");
    header.className = "sc-acc-menu__header";
    const nameEl = doc.createElement("span");
    nameEl.className = "sc-acc-menu__name";
    nameEl.textContent = user.displayName;
    const principalEl = doc.createElement("span");
    principalEl.className = "sc-acc-menu__principal";
    principalEl.textContent = user.principal;
    header.append(nameEl, principalEl);

    if (mode === "verifying" || mode === "stale") {
      const statusNote = doc.createElement("span");
      statusNote.className =
        mode === "stale"
          ? "sc-acc-menu__status sc-acc-menu__status--warn"
          : "sc-acc-menu__status";
      statusNote.textContent = mode === "stale" ? copy.sessionStale : copy.verifyingSession;
      header.appendChild(statusNote);
    }

    const calLink = doc.createElement("a");
    calLink.className = "sc-acc-menu__item";
    calLink.setAttribute("role", "menuitem");
    calLink.href = resolveCalendarHref(baseUrl, doc);
    calLink.appendChild(
      makeSvg("M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "0 0 24 24", doc)
    );
    calLink.appendChild(doc.createTextNode(copy.myCalendar));

    const ipaLink = doc.createElement("a");
    ipaLink.className = "sc-acc-menu__item";
    ipaLink.setAttribute("role", "menuitem");
    ipaLink.href = authClient.getConfig().freeipaPortalUrl;
    ipaLink.target = "_blank";
    ipaLink.rel = "noopener noreferrer";
    ipaLink.appendChild(
      makeSvg("M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm3 8H9V7a3 3 0 0 1 6 0v3z", "0 0 24 24", doc)
    );
    ipaLink.appendChild(doc.createTextNode(copy.freeipaPortal));

    const menuItems = [header, calLink, ipaLink];

    if (mode === "stale") {
      const retryItem = doc.createElement("button");
      retryItem.type = "button";
      retryItem.className = "sc-acc-menu__item sc-acc-menu__item--retry";
      retryItem.setAttribute("role", "menuitem");
      retryItem.appendChild(
        makeSvg("M21 2v6h-6M3 12a9 9 0 0 1 15.5-6.36L21 8M3 22v-6h6M21 12a9 9 0 0 1-15.5 6.36L3 16", "0 0 24 24", doc)
      );
      const retryLabel = doc.createTextNode(copy.retrySession);
      retryItem.appendChild(retryLabel);
      retryItem.addEventListener("click", async () => {
        retryItem.disabled = true;
        retryLabel.nodeValue = copy.retryingSession;
        const next = await authClient.getSession({ force: true });
        if (next.status === "error" && retryItem.isConnected) {
          retryItem.disabled = false;
          retryLabel.nodeValue = copy.retrySession;
        }
      });
      menuItems.push(retryItem);
    }

    const divider = doc.createElement("div");
    divider.className = "sc-acc-menu__divider";
    divider.setAttribute("role", "separator");

    const logoutBtn = doc.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "sc-acc-menu__item sc-acc-menu__item--danger";
    logoutBtn.setAttribute("role", "menuitem");
    logoutBtn.appendChild(
      makeSvg("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9", "0 0 24 24", doc)
    );
    logoutBtn.appendChild(doc.createTextNode(copy.signOut));
    logoutBtn.addEventListener("click", async () => {
      setMenuOpen(false);
      await authClient.logout();
    });

    menuItems.push(divider, logoutBtn);
    menuEl.append(...menuItems);

    triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setMenuOpen(!menuOpen);
    });

    menuEl.addEventListener("keydown", (e) => {
      const items = Array.from(menuEl.querySelectorAll('[role="menuitem"]'));
      const idx = items.indexOf(doc.activeElement);
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuOpen(false, true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    });

    hostEl.append(triggerBtn, menuEl);
    if (preserveOpen) {
      menuOpen = true;
      menuEl.hidden = false;
      triggerBtn.setAttribute("aria-expanded", "true");
    }
  }

  const onDocClick = (event) => {
    if (menuOpen && !hostEl.contains(event.target)) {
      setMenuOpen(false);
    }
  };
  const onDocFocusIn = (event) => {
    if (menuOpen && !hostEl.contains(event.target)) {
      setMenuOpen(false);
    }
  };
  doc.addEventListener("click", onDocClick);
  doc.addEventListener("focusin", onDocFocusIn);

  const unsub = authClient.subscribe((state) => render(state));
  render(authClient.getState());
  hostEl.dataset.scAccMounted = "1";

  const cleanup = () => {
    unsub();
    doc.removeEventListener("click", onDocClick);
    doc.removeEventListener("focusin", onDocFocusIn);
    delete hostEl.dataset.scAccMounted;
    if (hostEl._scAccCleanup === cleanup) {
      delete hostEl._scAccCleanup;
    }
  };
  hostEl._scAccCleanup = cleanup;

  // Expose public helper so /calendar/ and other widgets can trigger the modal.
  if (win) {
    win.SoftCloudAccount = {
      openSignIn: () => ensureAuthDialog(authClient, doc).open(),
      closeSignIn: () => activeDialogController?.close(),
      collapseMenu: () => setMenuOpen(false),
      getClient: () => authClient,
    };
  }

  if (!authClient.getState().checked) {
    void authClient.getSession();
  }

  return { destroy: cleanup, openSignIn: () => ensureAuthDialog(authClient, doc).open() };
}

const pendingSiteInitByDoc = new WeakMap();

/**
 * Initialize the global Account Menu across Overview and MyST book-theme pages,
 * keeping it mounted across MyST client-side navigation / React hydration.
 */
export async function initSiteAccountMenu(opts = {}) {
  const doc = opts.doc || document;
  const baseUrl = String(opts.baseUrl ?? window.__SC_ROOT_BASE_URL__ ?? "").replace(/\/+$/, "");

  if (pendingSiteInitByDoc.has(doc)) {
    return pendingSiteInitByDoc.get(doc);
  }

  const initPromise = (async () => {
    await waitForPostHydration(doc, 5000);
    let hostEl = ensureAccountMenuHost(doc, baseUrl);
    let mounted = await mountAccountMenu(hostEl, { baseUrl, doc });

    // Re-verify host & dialog connectivity if React replaced DOM while async auth resolved.
    if (!hostEl.isConnected || !activeDialogController?.dialog?.isConnected) {
      hostEl = ensureAccountMenuHost(doc, baseUrl);
      mounted = await mountAccountMenu(hostEl, { baseUrl, doc });
    }

    // Re-attach if React SPA navigation replaces the top navigation bar or body children.
    if (typeof MutationObserver !== "undefined" && !window.__SC_ACCOUNT_OBSERVER__) {
      let reattaching = false;
      const obs = new MutationObserver(() => {
        if (reattaching || !isHydrationReady(doc)) return;
        const curHost = doc.getElementById("softcloud-account-menu-root");
        const topNav = doc.querySelector(".myst-top-nav-bar");
        const needsHost =
          !curHost ||
          !curHost.isConnected ||
          (topNav && !topNav.contains(curHost)) ||
          !curHost.querySelector("#sc-account-trigger");
        const needsDialog = !activeDialogController?.dialog?.isConnected;
        if (needsHost || needsDialog) {
          reattaching = true;
          const nextHost = ensureAccountMenuHost(doc, baseUrl);
          void mountAccountMenu(nextHost, { baseUrl, doc }).finally(() => {
            reattaching = false;
          });
        }
      });
      obs.observe(doc.body, { childList: true, subtree: true });
      window.__SC_ACCOUNT_OBSERVER__ = obs;
    }

    return mounted;
  })().finally(() => {
    if (pendingSiteInitByDoc.get(doc) === initPromise) {
      pendingSiteInitByDoc.delete(doc);
    }
  });

  pendingSiteInitByDoc.set(doc, initPromise);
  return initPromise;
}

export default {
  mountAccountMenu,
  ensureAccountMenuHost,
  initSiteAccountMenu,
};
