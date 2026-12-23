/**
 * FreeIPA HTTPS session & JSON-RPC client for Cloudflare Workers.
 *
 * Authenticates against:
 *   POST {ipaBaseUrl}/ipa/session/login_password
 *   POST {ipaBaseUrl}/ipa/session/json (method: user_show/1)
 */

const VALID_UID_RE = /^[a-zA-Z0-9._-]+$/;
const DEFAULT_TIMEOUT_MS = 10_000;

export class FreeIpaAuthError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {string|null} [resetUrl]
   * @param {Record<string, unknown>|null} [meta]
   */
  constructor(status, code, message, resetUrl = null, meta = null) {
    super(message);
    this.name = "FreeIpaAuthError";
    this.status = status;
    this.code = code;
    this.resetUrl = resetUrl;
    this.meta = meta;
  }
}

/**
 * Normalize a username or principal (`alice` or `alice@softcloud.dev`) and validate it.
 * @param {string} rawInput
 * @param {string} realm
 * @returns {{ uid: string, principal: string }}
 */
export function normalizeUid(rawInput, realm = "softcloud.dev") {
  const cleanRealm = String(realm || "softcloud.dev").trim().toLowerCase();
  const trimmed = String(rawInput || "").trim().toLowerCase();
  if (!trimmed) {
    throw new FreeIpaAuthError(400, "INVALID_CREDENTIALS", "Username and password are required.");
  }
  const atIndex = trimmed.indexOf("@");
  let uid = trimmed;
  if (atIndex > 0) {
    const domain = trimmed.slice(atIndex + 1);
    if (domain !== cleanRealm) {
      throw new FreeIpaAuthError(401, "INVALID_CREDENTIALS", "Invalid FreeIPA username, password, or one-time passcode.");
    }
    uid = trimmed.slice(0, atIndex);
  }
  if (!VALID_UID_RE.test(uid) || uid.length > 128) {
    throw new FreeIpaAuthError(401, "INVALID_CREDENTIALS", "Invalid FreeIPA username, password, or one-time passcode.");
  }
  return { uid, principal: `${uid}@${cleanRealm}` };
}

/**
 * Unwrap FreeIPA's single-element array attribute encoding.
 * @param {unknown} value
 * @returns {string}
 */
function firstAttr(value) {
  if (Array.isArray(value)) return value.length > 0 ? String(value[0]) : "";
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * Collect all Set-Cookie header values across Fetch implementations
 * (standard getSetCookie(), Workers legacy getAll(), and get("set-cookie")).
 * @param {Headers} headers
 * @returns {string[]}
 */
function collectSetCookieHeaders(headers) {
  const out = [];
  if (typeof headers.getSetCookie === "function") {
    try {
      const vals = headers.getSetCookie();
      if (Array.isArray(vals)) {
        for (const v of vals) {
          if (v) out.push(String(v));
        }
      }
    } catch {
      // Fall through to getAll / get
    }
  }
  if (out.length === 0 && typeof headers.getAll === "function") {
    try {
      const vals = headers.getAll("set-cookie");
      if (Array.isArray(vals)) {
        for (const v of vals) {
          if (v) out.push(String(v));
        }
      }
    } catch {
      // Fall through to get
    }
  }
  if (out.length === 0) {
    const single = headers.get("set-cookie");
    if (single) out.push(String(single));
  }
  return out;
}

/**
 * Extract the FreeIPA session cookie `{ name, value }` pair from a Fetch Response.
 * Matches `ipa_session`, `__Host-ipa_session`, and `__Secure-ipa_session`.
 * @param {Headers} headers
 * @returns {{ name: string, value: string } | null}
 */
export function extractIpaSessionCookie(headers) {
  const list = collectSetCookieHeaders(headers);
  for (const raw of list) {
    const match = /(?:^|[,;\s])((?:__(?:Host|Secure)-)?ipa_session)=("?)([^;,\s"]+)\2/i.exec(raw);
    if (match && match[1] && match[3]) {
      return { name: match[1], value: match[3] };
    }
  }
  return null;
}

/**
 * Build safe non-secret diagnostic metadata for structured error logs.
 * Never includes cookie values, passwords, or OTP tokens.
 * @param {Response} resp
 */
function buildResponseDiagnostics(resp) {
  const cookies = collectSetCookieHeaders(resp.headers);
  const cookieNames = [];
  for (const raw of cookies) {
    for (const part of raw.split(/,(?=[^;=\s]+=)/)) {
      const eq = part.indexOf("=");
      if (eq > 0) cookieNames.push(part.slice(0, eq).trim());
    }
  }
  const headerNames = [];
  try {
    for (const key of resp.headers.keys()) {
      headerNames.push(key);
    }
  } catch {
    // Ignore
  }
  return {
    upstreamStatus: resp.status,
    contentType: resp.headers.get("content-type") || null,
    location: resp.headers.get("location") || null,
    headerNames,
    setCookieCount: cookies.length,
    cookieNames,
  };
}

/**
 * Authenticate a user against FreeIPA's session/login_password endpoint and
 * hydrate profile attributes from user_show/1.
 *
 * @param {object} params
 * @param {string} params.ipaBaseUrl
 * @param {string} params.realm
 * @param {string} params.portalUrl
 * @param {string} params.username
 * @param {string} params.password
 * @param {string} [params.otp]
 * @param {typeof fetch} [params.fetchImpl]
 */
export async function authenticateWithFreeIpa({
  ipaBaseUrl,
  realm = "softcloud.dev",
  portalUrl,
  username,
  password,
  otp = "",
  fetchImpl = fetch,
}) {
  const baseUrl = String(ipaBaseUrl || "https://ipa.softcloud.dev").replace(/\/+$/, "");
  const effectivePortal = portalUrl || `${baseUrl}/ipa/ui`;
  const { uid, principal } = normalizeUid(username, realm);
  const rawPassword = String(password || "");
  if (!rawPassword) {
    throw new FreeIpaAuthError(400, "INVALID_CREDENTIALS", "Username and password are required.");
  }
  const cleanOtp = String(otp || "").replace(/\s+/g, "");
  // FreeIPA ipa-otpd expects the 6-8 digit OTP appended directly to the password.
  const combinedPassword = cleanOtp ? `${rawPassword}${cleanOtp}` : rawPassword;

  const loginUrl = `${baseUrl}/ipa/session/login_password`;
  const body = new URLSearchParams({ user: uid, password: combinedPassword }).toString();

  let loginResp;
  try {
    loginResp = await fetchImpl(loginUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "text/plain",
        Referer: `${baseUrl}/ipa`,
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (err) {
    throw new FreeIpaAuthError(
      503,
      "UPSTREAM_UNAVAILABLE",
      `Unable to reach FreeIPA server: ${err instanceof Error ? err.message : "network error"}`
    );
  }

  if (!loginResp.ok) {
    const reason = String(loginResp.headers.get("x-ipa-rejection-reason") || "")
      .trim()
      .toLowerCase();
    if (reason === "password-expired") {
      throw new FreeIpaAuthError(
        423,
        "PASSWORD_EXPIRED",
        "Your FreeIPA password has expired. Update it in the FreeIPA portal.",
        effectivePortal
      );
    }
    if (reason === "locked" || reason === "user-locked") {
      throw new FreeIpaAuthError(
        423,
        "PASSWORD_EXPIRED",
        "Your FreeIPA account is locked. Contact an administrator or check the FreeIPA portal.",
        effectivePortal
      );
    }
    if (loginResp.status >= 500) {
      throw new FreeIpaAuthError(
        503,
        "UPSTREAM_UNAVAILABLE",
        "FreeIPA authentication service returned an unexpected error.",
        null,
        buildResponseDiagnostics(loginResp)
      );
    }
    throw new FreeIpaAuthError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid FreeIPA username, password, or one-time passcode."
    );
  }

  const ipaSessionCookie = extractIpaSessionCookie(loginResp.headers);
  const fallbackProfile = {
    uid,
    principal,
    displayName: uid,
    email: principal,
    groups: ["ipausers"],
    timezone: "UTC",
  };

  if (!ipaSessionCookie) {
    throw new FreeIpaAuthError(
      502,
      "UPSTREAM_UNAVAILABLE",
      "FreeIPA did not issue a session cookie.",
      null,
      buildResponseDiagnostics(loginResp)
    );
  }

  try {
    const rpcResp = await fetchImpl(`${baseUrl}/ipa/session/json`, {
      method: "POST",
      headers: {
        Cookie: `${ipaSessionCookie.name}=${ipaSessionCookie.value}`,
        Referer: `${baseUrl}/ipa`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        id: 0,
        method: "user_show/1",
        params: [[uid], { no_members: false }],
      }),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });

    if (!rpcResp.ok) {
      return fallbackProfile;
    }

    const rpcData = await rpcResp.json();
    if (rpcData?.error || !rpcData?.result?.result) {
      return fallbackProfile;
    }

    const entry = rpcData.result.result;
    const resolvedUid = firstAttr(entry.uid) || uid;
    const rawPrincipal = firstAttr(entry.krbprincipalname);
    const resolvedPrincipal = rawPrincipal
      ? rawPrincipal.replace(/@[A-Z0-9.-]+$/, (m) => m.toLowerCase())
      : `${resolvedUid}@${String(realm || "softcloud.dev").toLowerCase()}`;
    const displayName = firstAttr(entry.displayname) || firstAttr(entry.cn) || resolvedUid;
    const email = firstAttr(entry.mail) || resolvedPrincipal;
    const groups = Array.isArray(entry.memberof_group)
      ? entry.memberof_group.map((g) => String(g))
      : ["ipausers"];

    return {
      uid: resolvedUid,
      principal: resolvedPrincipal,
      displayName,
      email,
      groups,
      timezone: "UTC",
    };
  } catch {
    return fallbackProfile;
  }
}
