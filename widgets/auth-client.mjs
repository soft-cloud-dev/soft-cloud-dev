/**
 * SoftCloud Account & FreeIPA Session Client
 *
 * Zero-dependency ESM client connecting the static my.softcloud.dev handbook
 * to the external FreeIPA Auth BFF + Calendar Sync API using HttpOnly session
 * cookies, CSRF tokens, and cross-tab BroadcastChannel synchronization.
 */

export const DEFAULT_ACCOUNT_CONFIG = Object.freeze({
  apiBaseUrl: "https://api.softcloud.dev",
  realm: "softcloud.dev",
  authMode: "bff-credentials",
  freeipaPortalUrl: "https://ipa.softcloud.dev/ipa/ui",
  syncIntervalMs: 60_000,
});

const AUTH_MODES = new Set(["bff-credentials", "oidc-redirect", "both"]);
const BROADCAST_CHANNEL_NAME = "softcloud-account";
const STORAGE_PING_KEY = "softcloud-account-sync-ping";
export const AUTH_UI_HINT_STORAGE_KEY = "sc-auth-ui-hint-v1";
export const AUTH_UI_HINT_TTL_MS = 15 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 12_000;

export class AccountError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {object} [meta]
   */
  constructor(code, message, meta = {}) {
    super(message);
    this.name = "AccountError";
    this.code = code;
    this.status = meta.status ?? 0;
    this.resetUrl = meta.resetUrl ?? null;
    this.retryAfterSeconds = meta.retryAfterSeconds ?? null;
    this.cause = meta.cause;
  }
}

/**
 * Strip trailing slashes from an API base URL and validate its scheme.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeApiBaseUrl(raw) {
  const value = String(raw || "").trim().replace(/\/+$/, "");
  if (!value) return DEFAULT_ACCOUNT_CONFIG.apiBaseUrl;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return DEFAULT_ACCOUNT_CONFIG.apiBaseUrl;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return DEFAULT_ACCOUNT_CONFIG.apiBaseUrl;
  }
}

/**
 * Validate an external or same-origin URL against safe schemes.
 * Disallows javascript:, data:, vbscript:, file:, protocol-relative, and credentials.
 * @param {string} rawUrl
 * @param {object} [opts]
 * @param {boolean} [opts.sameOriginOnly]
 * @param {string} [opts.currentOrigin]
 * @returns {string|null}
 */
export function sanitizeSafeUrl(rawUrl, { sameOriginOnly = false, currentOrigin = "" } = {}) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//") || /[\u0000-\u001f\u007f\\]/.test(trimmed)) {
    return null;
  }
  const base =
    currentOrigin || (typeof window !== "undefined" && window.location ? window.location.origin : "");
  try {
    const parsed = base ? new URL(trimmed, base) : new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    if (sameOriginOnly && base && parsed.origin !== base) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Normalize a FreeIPA username input (preserving email/principal or appending realm for display).
 * @param {string} rawInput
 * @param {string} [realm]
 * @returns {{ username: string, principal: string }}
 */
export function normalizeFreeIpaUsername(rawInput, realm = DEFAULT_ACCOUNT_CONFIG.realm) {
  const cleanRealm = String(realm || DEFAULT_ACCOUNT_CONFIG.realm).trim().toLowerCase();
  const clean = String(rawInput || "").trim();
  if (!clean) return { username: "", principal: "" };
  const atIndex = clean.indexOf("@");
  if (atIndex > 0) {
    const local = clean.slice(0, atIndex).toLowerCase();
    const domain = clean.slice(atIndex + 1).toLowerCase();
    return { username: local, principal: `${local}@${domain}` };
  }
  const lower = clean.toLowerCase();
  return { username: lower, principal: `${lower}@${cleanRealm}` };
}

/**
 * Normalize a server session payload into a predictable client shape.
 * @param {any} payload
 * @param {string} realm
 */
export function normalizeSessionPayload(payload, realm = DEFAULT_ACCOUNT_CONFIG.realm) {
  if (!payload || payload.authenticated !== true || !payload.user) {
    return {
      authenticated: false,
      csrfToken: null,
      expiresAt: null,
      user: null,
    };
  }
  const rawUser = payload.user;
  const uid = String(rawUser.uid || rawUser.username || "").trim();
  const principal = String(
    rawUser.principal || (uid ? `${uid}@${realm}` : "")
  ).trim();
  const displayName = String(rawUser.displayName || rawUser.name || uid || principal).trim();
  const email = rawUser.email ? String(rawUser.email).trim() : principal;
  const groups = Array.isArray(rawUser.groups)
    ? rawUser.groups.map((g) => String(g))
    : [];
  const timezone = rawUser.timezone ? String(rawUser.timezone).trim() : null;

  return {
    authenticated: true,
    csrfToken: payload.csrfToken ? String(payload.csrfToken) : null,
    expiresAt: payload.expiresAt ? String(payload.expiresAt) : null,
    user: {
      uid,
      principal,
      displayName,
      email,
      groups,
      timezone,
    },
  };
}

/**
 * Load runtime account configuration from window global, meta tag, or static JSON.
 * @param {object} [opts]
 * @param {string} [opts.baseUrl]
 * @param {Document|null} [opts.doc]
 * @param {Window|null} [opts.win]
 * @param {typeof fetch} [opts.fetchImpl]
 * @returns {Promise<typeof DEFAULT_ACCOUNT_CONFIG>}
 */
export async function resolveAccountConfig(opts = {}) {
  const win = opts.win ?? (typeof window !== "undefined" ? window : null);
  const doc = opts.doc ?? (typeof document !== "undefined" ? document : null);
  const fetchImpl = opts.fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const baseUrl = String(
    opts.baseUrl ?? win?.__SC_ROOT_BASE_URL__ ?? ""
  ).replace(/\/+$/, "");

  const merged = { ...DEFAULT_ACCOUNT_CONFIG };

  // 1. Static JSON config file
  if (fetchImpl) {
    try {
      const cfgUrl = `${baseUrl}/static/softcloud-account-config.json`;
      const resp = await fetchImpl(cfgUrl, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data === "object") {
          Object.assign(merged, data);
        }
      }
    } catch {
      // Static config is optional; fall through to meta/global/defaults.
    }
  }

  // 2. <meta name="sc-api-base"> override (set at build time via SOFTCLOUD_API_BASE_URL)
  const metaApi = doc?.querySelector?.('meta[name="sc-api-base"]')?.getAttribute?.("content");
  if (metaApi && metaApi.trim()) {
    merged.apiBaseUrl = metaApi.trim();
  }
  const metaMode = doc?.querySelector?.('meta[name="sc-auth-mode"]')?.getAttribute?.("content");
  if (metaMode && AUTH_MODES.has(metaMode.trim())) {
    merged.authMode = metaMode.trim();
  }

  // 3. Explicit runtime global override (highest priority)
  if (win?.__SC_ACCOUNT_CONFIG__ && typeof win.__SC_ACCOUNT_CONFIG__ === "object") {
    Object.assign(merged, win.__SC_ACCOUNT_CONFIG__);
  }

  merged.apiBaseUrl = normalizeApiBaseUrl(merged.apiBaseUrl);
  merged.realm = String(merged.realm || DEFAULT_ACCOUNT_CONFIG.realm).trim() || DEFAULT_ACCOUNT_CONFIG.realm;
  merged.authMode = AUTH_MODES.has(merged.authMode) ? merged.authMode : DEFAULT_ACCOUNT_CONFIG.authMode;
  merged.freeipaPortalUrl =
    sanitizeSafeUrl(merged.freeipaPortalUrl) || DEFAULT_ACCOUNT_CONFIG.freeipaPortalUrl;
  const interval = Number(merged.syncIntervalMs);
  merged.syncIntervalMs = Number.isFinite(interval) && interval >= 15_000 ? interval : DEFAULT_ACCOUNT_CONFIG.syncIntervalMs;

  return merged;
}

function createAbortSignal(timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  if (typeof AbortController !== "undefined") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (typeof timer?.unref === "function") timer.unref();
    return controller.signal;
  }
  return undefined;
}

/**
 * Create a stateful FreeIPA Auth client bound to a configuration object.
 * @param {object} [options]
 */
export function createAuthClient(options = {}) {
  const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  const win = options.win !== undefined ? options.win : (typeof window !== "undefined" ? window : null);
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const BroadcastChannelImpl =
    options.BroadcastChannelImpl ??
    (typeof BroadcastChannel !== "undefined" ? BroadcastChannel : null);
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
  const initialConfig = {
    ...DEFAULT_ACCOUNT_CONFIG,
    ...(options.config || {}),
  };
  initialConfig.apiBaseUrl = normalizeApiBaseUrl(initialConfig.apiBaseUrl);
  initialConfig.realm = String(initialConfig.realm || DEFAULT_ACCOUNT_CONFIG.realm).trim();
  initialConfig.authMode = AUTH_MODES.has(initialConfig.authMode)
    ? initialConfig.authMode
    : DEFAULT_ACCOUNT_CONFIG.authMode;
  initialConfig.freeipaPortalUrl =
    sanitizeSafeUrl(initialConfig.freeipaPortalUrl) || DEFAULT_ACCOUNT_CONFIG.freeipaPortalUrl;

  function getSessionStorage() {
    try {
      return options.sessionStorage ?? win?.sessionStorage ?? null;
    } catch {
      return null;
    }
  }

  function clearStoredUiHint() {
    const storage = getSessionStorage();
    if (!storage || typeof storage.removeItem !== "function") return;
    try {
      storage.removeItem(AUTH_UI_HINT_STORAGE_KEY);
    } catch {
      // Non-fatal when storage is restricted (e.g. SecurityError)
    }
  }

  function validateHintObject(parsed) {
    if (!parsed || typeof parsed !== "object" || parsed.status !== "authenticated") {
      return null;
    }
    const uid = typeof parsed.uid === "string" ? parsed.uid.trim() : "";
    const principal = typeof parsed.principal === "string" ? parsed.principal.trim() : "";
    const displayName = typeof parsed.displayName === "string" ? parsed.displayName.trim() : uid;
    const cachedAt = parsed.cachedAt;
    if (
      !uid ||
      !principal ||
      typeof cachedAt !== "number" ||
      !Number.isFinite(cachedAt) ||
      cachedAt <= 0
    ) {
      return null;
    }
    const currentNow = now();
    if (cachedAt > currentNow + 60_000 || currentNow - cachedAt >= AUTH_UI_HINT_TTL_MS) {
      return null;
    }
    let expiresAt = null;
    if (parsed.expiresAt != null && parsed.expiresAt !== "") {
      const expStr = String(parsed.expiresAt).trim();
      const expMs = Date.parse(expStr);
      if (!Number.isFinite(expMs) || expMs <= currentNow) {
        return null;
      }
      expiresAt = expStr;
    }
    return {
      status: "authenticated",
      uid,
      displayName: displayName || uid,
      principal,
      expiresAt,
      cachedAt,
    };
  }

  function readValidUiHint() {
    const storage = getSessionStorage();
    if (!storage || typeof storage.getItem !== "function") return null;
    let raw = null;
    try {
      raw = storage.getItem(AUTH_UI_HINT_STORAGE_KEY);
    } catch {
      return null;
    }
    if (!raw || typeof raw !== "string") return null;
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      clearStoredUiHint();
      return null;
    }
    const valid = validateHintObject(parsed);
    if (!valid) {
      clearStoredUiHint();
      return null;
    }
    return valid;
  }

  function writeStoredUiHint(sessionPayload) {
    if (!sessionPayload?.authenticated || !sessionPayload?.user?.uid || !sessionPayload?.user?.principal) {
      clearStoredUiHint();
      return null;
    }
    const currentNow = now();
    let expiresAt = sessionPayload.expiresAt ? String(sessionPayload.expiresAt).trim() : null;
    if (expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (!Number.isFinite(expMs) || expMs <= currentNow) {
        clearStoredUiHint();
        return null;
      }
    } else {
      expiresAt = null;
    }
    // Strictly non-secret presentation fields only (no csrfToken, passwords, or cookies).
    const hint = {
      status: "authenticated",
      uid: String(sessionPayload.user.uid).trim(),
      displayName: String(sessionPayload.user.displayName || sessionPayload.user.uid).trim(),
      principal: String(sessionPayload.user.principal).trim(),
      expiresAt,
      cachedAt: currentNow,
    };
    const storage = getSessionStorage();
    if (!storage || typeof storage.setItem !== "function") {
      return null;
    }
    try {
      storage.setItem(AUTH_UI_HINT_STORAGE_KEY, JSON.stringify(hint));
      return hint;
    } catch {
      return null;
    }
  }

  let config = initialConfig;
  const initialHint = readValidUiHint();
  let state = {
    status: "unresolved",
    authenticated: false,
    csrfToken: null,
    expiresAt: null,
    user: null,
    checked: false,
    error: null,
    uiHint: initialHint,
  };
  let inflightSessionPromise = null;
  let authEpoch = 0;
  const listeners = new Set();

  function applyRemoteLogout() {
    authEpoch += 1;
    inflightSessionPromise = null;
    clearStoredUiHint();
    const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
    setState(
      {
        status: "unauthenticated",
        authenticated: false,
        csrfToken: null,
        expiresAt: null,
        user: null,
        checked: true,
        error: null,
        uiHint: null,
      },
      { reason: "remote-logout", previousPrincipal: prevPrincipal }
    );
  }

  let channel = null;
  if (options.enableBroadcast !== false && BroadcastChannelImpl) {
    try {
      channel = new BroadcastChannelImpl(BROADCAST_CHANNEL_NAME);
      channel.addEventListener("message", (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "auth:logout") {
          applyRemoteLogout();
        } else if (msg.type === "auth:login") {
          void getSession({ force: true, broadcast: false });
        }
      });
    } catch {
      channel = null;
    }
  }

  function handleStoragePing(event) {
    if (!event || event.key !== STORAGE_PING_KEY || !event.newValue) return;
    try {
      const msg = JSON.parse(event.newValue);
      if (msg?.type === "auth:logout") {
        applyRemoteLogout();
      } else if (msg?.type === "auth:login") {
        void getSession({ force: true, broadcast: false });
      }
    } catch {
      // Ignore malformed ping payload.
    }
  }

  if (options.enableBroadcast !== false && win?.addEventListener) {
    win.addEventListener("storage", handleStoragePing);
  }

  function broadcastEvent(type) {
    if (options.enableBroadcast === false) return;
    const payload = { type, ts: now() };
    try {
      channel?.postMessage(payload);
    } catch {
      // Non-fatal
    }
    try {
      win?.localStorage?.setItem(STORAGE_PING_KEY, JSON.stringify(payload));
    } catch {
      // Non-fatal when storage is blocked
    }
  }

  function getUiHint() {
    const valid = readValidUiHint();
    if (!valid && state.uiHint) {
      state = { ...state, uiHint: null };
    }
    return valid ? { ...valid } : null;
  }

  function getUiHintPrincipal() {
    return getUiHint()?.principal || null;
  }

  function setState(next, meta = {}) {
    state = { ...state, ...next };
    const snapshot = getState();
    for (const listener of listeners) {
      try {
        listener(snapshot, meta);
      } catch {
        // Subscriber errors must not break other listeners.
      }
    }
  }

  function getState() {
    const validHint = state.uiHint ? validateHintObject(state.uiHint) : null;
    if (!validHint && state.uiHint) {
      clearStoredUiHint();
      state = { ...state, uiHint: null };
    }
    return {
      ...state,
      uiHint: validHint ? { ...validHint } : null,
      user: state.user ? { ...state.user, groups: [...state.user.groups] } : null,
      config: { ...config },
    };
  }

  function getConfig() {
    return { ...config };
  }

  function setConfig(nextConfig) {
    config = {
      ...config,
      ...(nextConfig || {}),
    };
    config.apiBaseUrl = normalizeApiBaseUrl(config.apiBaseUrl);
    config.authMode = AUTH_MODES.has(config.authMode) ? config.authMode : DEFAULT_ACCOUNT_CONFIG.authMode;
    config.freeipaPortalUrl =
      sanitizeSafeUrl(config.freeipaPortalUrl) || DEFAULT_ACCOUNT_CONFIG.freeipaPortalUrl;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function requestJson(path, init = {}) {
    if (!fetchImpl) {
      throw new AccountError("NETWORK_ERROR", "Fetch API is unavailable in this environment.");
    }
    const url = `${config.apiBaseUrl}${path}`;
    const headers = {
      Accept: "application/json",
      ...(init.headers || {}),
    };
    if (init.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (init.csrf && state.csrfToken) {
      headers["X-CSRF-Token"] = state.csrfToken;
    }

    let resp;
    try {
      resp = await fetchImpl(url, {
        method: init.method || "GET",
        credentials: "include",
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: init.signal ?? createAbortSignal(timeoutMs),
      });
    } catch (err) {
      throw new AccountError(
        "NETWORK_ERROR",
        "Unable to reach the SoftCloud authentication service.",
        { cause: err }
      );
    }

    let data = null;
    try {
      const contentType = resp.headers?.get?.("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await resp.json();
      } else {
        const text = await resp.text();
        if (text) {
          try {
            data = JSON.parse(text);
          } catch {
            data = { message: text.slice(0, 240) };
          }
        }
      }
    } catch {
      data = null;
    }

    return { resp, data };
  }

  function mapAuthError(resp, data) {
    const serverCode = data?.code ? String(data.code) : "";
    const serverMessage = data?.message || data?.error || "";
    if (resp.status === 423 || serverCode === "PASSWORD_EXPIRED") {
      return new AccountError(
        "PASSWORD_EXPIRED",
        serverMessage || "Your FreeIPA password has expired and must be changed in the FreeIPA portal.",
        {
          status: resp.status,
          resetUrl: sanitizeSafeUrl(data?.resetUrl) || config.freeipaPortalUrl,
        }
      );
    }
    if (resp.status === 429 || serverCode === "RATE_LIMITED") {
      const retryHeader = Number(resp.headers?.get?.("retry-after"));
      const retryAfterSeconds = Number.isFinite(retryHeader) && retryHeader > 0
        ? retryHeader
        : Number(data?.retryAfterSeconds) || null;
      return new AccountError(
        "RATE_LIMITED",
        serverMessage || "Too many sign-in attempts. Please wait and try again.",
        { status: resp.status, retryAfterSeconds }
      );
    }
    if (serverCode === "OTP_REQUIRED") {
      return new AccountError(
        "OTP_REQUIRED",
        serverMessage || "Enter your 6-digit FreeIPA one-time passcode.",
        { status: resp.status }
      );
    }
    if (resp.status === 401 || resp.status === 403) {
      return new AccountError(
        "INVALID_CREDENTIALS",
        serverMessage || "Invalid FreeIPA username, password, or one-time passcode.",
        { status: resp.status }
      );
    }
    return new AccountError(
      serverCode || "NETWORK_ERROR",
      serverMessage || `Authentication request failed (HTTP ${resp.status}).`,
      { status: resp.status }
    );
  }

  async function getSession({ force = false } = {}) {
    if (!force && inflightSessionPromise) return inflightSessionPromise;
    const startEpoch = authEpoch;
    const promise = (async () => {
      try {
        const { resp, data } = await requestJson("/v1/auth/session", { method: "GET" });
        if (authEpoch !== startEpoch) {
          return getState();
        }
        if (!resp.ok) {
          if (resp.status === 401) {
            const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
            clearStoredUiHint();
            setState(
              {
                status: "unauthenticated",
                authenticated: false,
                csrfToken: null,
                expiresAt: null,
                user: null,
                checked: true,
                error: null,
                uiHint: null,
              },
              { reason: "session-unauthenticated", previousPrincipal: prevPrincipal }
            );
            return getState();
          }
          const err = mapAuthError(resp, data);
          const validHint = readValidUiHint();
          setState(
            {
              status: "error",
              authenticated: false,
              csrfToken: null,
              expiresAt: null,
              user: null,
              checked: true,
              error: err,
              uiHint: validHint,
            },
            { reason: "session-error" }
          );
          return getState();
        }

        const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
        const normalized = normalizeSessionPayload(data, config.realm);
        if (normalized.authenticated) {
          const hint = writeStoredUiHint(normalized);
          setState(
            {
              status: "authenticated",
              ...normalized,
              checked: true,
              error: null,
              uiHint: hint,
            },
            {
              reason: "session-active",
              previousPrincipal: prevPrincipal,
            }
          );
        } else {
          clearStoredUiHint();
          setState(
            {
              status: "unauthenticated",
              ...normalized,
              checked: true,
              error: null,
              uiHint: null,
            },
            {
              reason: "session-unauthenticated",
              previousPrincipal: prevPrincipal,
            }
          );
        }
        return getState();
      } catch (err) {
        if (authEpoch !== startEpoch) {
          return getState();
        }
        const accountErr =
          err instanceof AccountError
            ? err
            : new AccountError("NETWORK_ERROR", "Unable to verify session.", { cause: err });
        const validHint = readValidUiHint();
        setState(
          {
            status: "error",
            authenticated: false,
            csrfToken: null,
            expiresAt: null,
            user: null,
            checked: true,
            error: accountErr,
            uiHint: validHint,
          },
          { reason: "session-error" }
        );
        return getState();
      } finally {
        if (inflightSessionPromise === promise) {
          inflightSessionPromise = null;
        }
      }
    })();
    inflightSessionPromise = promise;
    return promise;
  }

  async function login({ username, password, otp = "" }) {
    const cleanUser = normalizeFreeIpaUsername(username, config.realm);
    if (!cleanUser.username || !password) {
      throw new AccountError(
        "INVALID_CREDENTIALS",
        "Enter both your FreeIPA username and password.",
        { status: 400 }
      );
    }
    const cleanOtp = String(otp || "").replace(/\s+/g, "");
    const payload = {
      username: cleanUser.username,
      password: String(password),
    };
    if (cleanOtp) {
      payload.otp = cleanOtp;
    }

    const { resp, data } = await requestJson("/v1/auth/login", {
      method: "POST",
      body: payload,
    });
    if (!resp.ok) {
      throw mapAuthError(resp, data);
    }

    const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
    const normalized = normalizeSessionPayload(data, config.realm);
    if (!normalized.authenticated) {
      throw new AccountError(
        "INVALID_CREDENTIALS",
        "The server did not return an authenticated FreeIPA session.",
        { status: resp.status }
      );
    }
    authEpoch += 1;
    inflightSessionPromise = null;
    const hint = writeStoredUiHint(normalized);
    setState(
      {
        status: "authenticated",
        ...normalized,
        checked: true,
        error: null,
        uiHint: hint,
      },
      { reason: "login", previousPrincipal: prevPrincipal }
    );
    broadcastEvent("auth:login");
    return getState();
  }

  function getOidcStartUrl(returnTo) {
    const currentOrigin = win?.location?.origin || "";
    const fallbackReturn = win?.location?.href || currentOrigin || "https://my.softcloud.dev/";
    const safeReturn =
      sanitizeSafeUrl(returnTo || fallbackReturn, { sameOriginOnly: true, currentOrigin }) ||
      sanitizeSafeUrl(fallbackReturn, { sameOriginOnly: true, currentOrigin }) ||
      "https://my.softcloud.dev/";
    const url = new URL(`${config.apiBaseUrl}/v1/auth/oidc/start`);
    url.searchParams.set("return_to", safeReturn);
    return url.href;
  }

  function startOidcLogin(returnTo) {
    const href = getOidcStartUrl(returnTo);
    if (win?.location) {
      win.location.assign(href);
    }
    return href;
  }

  async function logout() {
    authEpoch += 1;
    inflightSessionPromise = null;
    const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
    clearStoredUiHint();
    try {
      await requestJson("/v1/auth/logout", {
        method: "POST",
        csrf: true,
        body: {},
      });
    } catch {
      // Clear local session even if server session already expired or network failed.
    }
    setState(
      {
        status: "unauthenticated",
        authenticated: false,
        csrfToken: null,
        expiresAt: null,
        user: null,
        checked: true,
        error: null,
        uiHint: null,
      },
      { reason: "logout", previousPrincipal: prevPrincipal }
    );
    broadcastEvent("auth:logout");
    return getState();
  }

  function notifySessionExpired() {
    authEpoch += 1;
    inflightSessionPromise = null;
    const prevPrincipal = state.user?.principal || state.uiHint?.principal || null;
    clearStoredUiHint();
    setState(
      {
        status: "error",
        authenticated: false,
        csrfToken: null,
        expiresAt: null,
        user: null,
        checked: true,
        error: new AccountError("SESSION_EXPIRED", "Your session has expired. Please sign in again.", { status: 401 }),
        uiHint: null,
      },
      { reason: "session-expired", previousPrincipal: prevPrincipal }
    );
  }

  function destroy() {
    listeners.clear();
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore
      }
      channel = null;
    }
    if (options.enableBroadcast !== false && win?.removeEventListener) {
      win.removeEventListener("storage", handleStoragePing);
    }
  }

  return {
    getState,
    getUiHint,
    getUiHintPrincipal,
    getConfig,
    setConfig,
    subscribe,
    getSession,
    login,
    logout,
    getOidcStartUrl,
    startOidcLogin,
    notifySessionExpired,
    requestJson,
    destroy,
  };
}

let sharedClientPromise = null;
let sharedClient = null;

/**
 * Retrieve (or initialize once) the browser singleton FreeIPA auth client.
 * @param {object} [opts]
 */
export async function getSharedAuthClient(opts = {}) {
  if (sharedClient) return sharedClient;
  if (!sharedClientPromise) {
    sharedClientPromise = (async () => {
      const config = await resolveAccountConfig(opts);
      const client = createAuthClient({ config, ...opts });
      sharedClient = client;
      if (typeof window !== "undefined") {
        window.__SC_AUTH_CLIENT__ = client;
      }
      return client;
    })();
  }
  return sharedClientPromise;
}

export function resetSharedAuthClientForTests() {
  sharedClient?.destroy?.();
  sharedClient = null;
  sharedClientPromise = null;
}
