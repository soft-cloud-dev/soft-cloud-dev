/**
 * Cloudflare Worker + D1 BFF for my.softcloud.dev
 *
 * Implements docs/freeipa-calendar-api-contract.md:
 *   GET    /v1/health
 *   GET    /v1/auth/session
 *   POST   /v1/auth/login
 *   POST   /v1/auth/logout
 *   GET    /v1/calendar/events
 *   POST   /v1/calendar/sync
 *   PUT    /v1/calendar/events/:id
 *   DELETE /v1/calendar/events/:id
 */

import { timingSafeEqual } from "node:crypto";
import { authenticateWithFreeIpa, FreeIpaAuthError, normalizeUid } from "./freeipa.mjs";

const COOKIE_NAME = "sc_session";
const MAX_BODY_BYTES = 512 * 1024;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const VALID_CATEGORIES = new Set(["work", "ops", "meeting", "personal"]);
const MUTATING_METHODS = new Set(["POST", "PUT", "DELETE"]);

const encoder = new TextEncoder();

function logJson(level, payload) {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...payload });
  if (level === "error") console.error(line);
  else console.log(line);
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(input)));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  return timingSafeEqual(new Uint8Array(hashA), new Uint8Array(hashB));
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function parseAllowedOrigins(raw) {
  const list = String(raw || "https://my.softcloud.dev")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(list);
}

function buildCorsHeaders(origin, allowedOrigins) {
  const headers = {
    "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && allowedOrigins.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
    headers["Vary"] = "Origin";
  }
  return headers;
}

function jsonResponse(status, payload, corsHeaders, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

function buildSessionCookie(value, maxAgeSeconds, requestUrl, cookieDomain) {
  const isHttps = requestUrl.protocol === "https:";
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${Math.max(0, Math.trunc(maxAgeSeconds))}`,
  ];
  if (isHttps) {
    parts.push("Secure");
    if (cookieDomain) {
      parts.push(`Domain=${cookieDomain}`);
    }
  }
  return parts.join("; ");
}

/**
 * Stream and parse a bounded JSON request body (rejects > 512 KB with 413).
 * @param {Request} request
 */
async function readBoundedJson(request) {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw { status: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 512 KB limit." };
  }
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw { status: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 512 KB limit." };
    }
    chunks.push(value);
  }
  if (total === 0) return {};
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw { status: 400, code: "INVALID_JSON", message: "Request body must be valid JSON." };
  }
}

function parseRevToken(token) {
  const match = /^rev_(\d+)$/.exec(String(token || ""));
  return match ? Number(match[1]) : 0;
}

function mapEventRow(row) {
  return {
    id: row.event_id,
    uid: row.uid,
    title: row.title,
    description: row.description,
    location: row.location,
    allDay: Boolean(row.all_day),
    start: row.start_iso,
    end: row.end_iso,
    timeZone: row.time_zone,
    category: row.category,
    version: Number(row.version),
    updatedAt: row.updated_at,
  };
}

function sanitizeEventFields(rawEvent, eventId) {
  const title = String(rawEvent?.title || "").trim().slice(0, 200);
  if (!title) {
    throw { status: 400, code: "INVALID_EVENT", message: "Event title is required." };
  }
  const start = String(rawEvent?.start || "").trim();
  const end = String(rawEvent?.end || start).trim();
  if (!start) {
    throw { status: 400, code: "INVALID_EVENT", message: "Event start is required." };
  }
  const rawCat = String(rawEvent?.category || "work").trim().toLowerCase();
  return {
    uid: String(rawEvent?.uid || `${eventId}@my.softcloud.dev`).trim().slice(0, 255),
    title,
    description: String(rawEvent?.description || "").slice(0, 4000),
    location: String(rawEvent?.location || "").slice(0, 400),
    allDay: rawEvent?.allDay ? 1 : 0,
    start,
    end,
    timeZone: String(rawEvent?.timeZone || "UTC").trim().slice(0, 64),
    category: VALID_CATEGORIES.has(rawCat) ? rawCat : "work",
  };
}

async function getAuthenticatedSession(request, env) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return null;
  const sessionHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare(
    "SELECT session_hash, csrf_token, uid, principal, display_name, email, groups_json, timezone, expires_at FROM sessions WHERE session_hash = ?"
  )
    .bind(sessionHash)
    .first();
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE session_hash = ?")
      .bind(sessionHash)
      .run();
    return null;
  }
  let groups = [];
  try {
    const parsed = JSON.parse(row.groups_json || "[]");
    if (Array.isArray(parsed)) groups = parsed.map((g) => String(g));
  } catch {
    groups = [];
  }
  return {
    sessionHash: row.session_hash,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
    user: {
      uid: row.uid,
      principal: row.principal,
      displayName: row.display_name,
      email: row.email,
      groups,
      timezone: row.timezone || "UTC",
    },
  };
}

async function verifyCsrf(request, session) {
  const provided = request.headers.get("x-csrf-token") || "";
  return constantTimeEqual(provided, session.csrfToken);
}

async function ensureCalendarMeta(db, user) {
  const now = new Date().toISOString();
  await db
    .prepare(
      "INSERT OR IGNORE INTO calendar_meta (principal, name, timezone, current_rev, updated_at) VALUES (?, ?, ?, 0, ?)"
    )
    .bind(user.principal, `${user.displayName} — SoftCloud`, user.timezone || "UTC", now)
    .run();
  const meta = await db
    .prepare("SELECT principal, name, timezone, current_rev FROM calendar_meta WHERE principal = ?")
    .bind(user.principal)
    .first();
  return meta || { principal: user.principal, name: `${user.displayName} — SoftCloud`, timezone: "UTC", current_rev: 0 };
}

async function checkRateLimit(db, bucketKey) {
  const now = Date.now();
  const row = await db
    .prepare("SELECT attempts, window_start FROM login_rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first();
  if (!row) return { limited: false, retryAfterSeconds: 0 };
  const elapsed = now - Number(row.window_start);
  if (elapsed >= RATE_LIMIT_WINDOW_MS) {
    return { limited: false, retryAfterSeconds: 0 };
  }
  if (Number(row.attempts) >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - elapsed) / 1000)),
    };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

async function recordFailedLogin(db, bucketKey) {
  const now = Date.now();
  const row = await db
    .prepare("SELECT attempts, window_start FROM login_rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first();
  if (!row || now - Number(row.window_start) >= RATE_LIMIT_WINDOW_MS) {
    await db
      .prepare(
        "INSERT INTO login_rate_limits (bucket_key, attempts, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET attempts = 1, window_start = excluded.window_start"
      )
      .bind(bucketKey, now)
      .run();
  } else {
    await db
      .prepare("UPDATE login_rate_limits SET attempts = attempts + 1 WHERE bucket_key = ?")
      .bind(bucketKey)
      .run();
  }
}

async function clearFailedLogins(db, bucketKey) {
  await db.prepare("DELETE FROM login_rate_limits WHERE bucket_key = ?").bind(bucketKey).run();
}

async function cleanupExpiredRecords(db) {
  const nowIso = new Date().toISOString();
  const cutoffMs = Date.now() - RATE_LIMIT_WINDOW_MS;
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(nowIso),
    db.prepare("DELETE FROM login_rate_limits WHERE window_start < ?").bind(cutoffMs),
  ]);
}

function sessionResponseBody(session) {
  return {
    authenticated: true,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    user: session.user,
  };
}

/**
 * Create a Worker fetch handler (allows injecting fetchImpl in unit tests).
 * @param {object} [deps]
 * @param {typeof fetch} [deps.fetchImpl]
 */
export function createWorkerHandler(deps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;

  return async function handleRequest(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const origin = request.headers.get("origin");
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Strict origin check on mutating requests when an Origin header is supplied.
    if (MUTATING_METHODS.has(method) && origin && !allowedOrigins.has(origin)) {
      logJson("error", { message: "origin_rejected", origin, path, method });
      return jsonResponse(403, { code: "FORBIDDEN_ORIGIN", message: "Origin not allowed." }, corsHeaders);
    }

    const ipaBaseUrl = String(env.IPA_BASE_URL || "https://ipa.softcloud.dev").replace(/\/+$/, "");
    const realm = String(env.IPA_REALM || "softcloud.dev").trim();
    const portalUrl = String(env.IPA_PORTAL_URL || `${ipaBaseUrl}/ipa/ui`).trim();
    const cookieDomain = String(env.COOKIE_DOMAIN || "").trim();
    const ttlSeconds = Math.max(300, Number(env.SESSION_TTL_SECONDS || 86_400));

    try {
      // Health check
      if (method === "GET" && path === "/v1/health") {
        return jsonResponse(200, { ok: true, realm, ipaBaseUrl }, corsHeaders);
      }

      // GET /v1/auth/session
      if (method === "GET" && path === "/v1/auth/session") {
        const session = await getAuthenticatedSession(request, env);
        if (!session) {
          return jsonResponse(200, { authenticated: false }, corsHeaders);
        }
        return jsonResponse(200, sessionResponseBody(session), corsHeaders);
      }

      // POST /v1/auth/login
      if (method === "POST" && path === "/v1/auth/login") {
        const body = await readBoundedJson(request);
        const ip = request.headers.get("cf-connecting-ip") || "local";
        let normalizedUser;
        try {
          normalizedUser = normalizeUid(body.username, realm);
        } catch (err) {
          if (err instanceof FreeIpaAuthError) {
            return jsonResponse(err.status, { code: err.code, message: err.message }, corsHeaders);
          }
          throw err;
        }
        const bucketKey = `${ip}:${normalizedUser.uid}`;
        const rl = await checkRateLimit(env.DB, bucketKey);
        if (rl.limited) {
          return jsonResponse(
            429,
            {
              code: "RATE_LIMITED",
              message: "Too many sign-in attempts. Please wait and try again.",
              retryAfterSeconds: rl.retryAfterSeconds,
            },
            corsHeaders,
            { "Retry-After": String(rl.retryAfterSeconds) }
          );
        }

        let profile;
        try {
          profile = await authenticateWithFreeIpa({
            ipaBaseUrl,
            realm,
            portalUrl,
            username: normalizedUser.uid,
            password: body.password,
            otp: body.otp,
            fetchImpl,
          });
        } catch (err) {
          if (err instanceof FreeIpaAuthError) {
            if (err.status === 401) {
              await recordFailedLogin(env.DB, bucketKey);
            }
            logJson("info", {
              message: "login_failed",
              uid: normalizedUser.uid,
              code: err.code,
              status: err.status,
              ...(err.meta ? { diagnostics: err.meta } : {}),
            });
            const payload = { code: err.code, message: err.message };
            if (err.resetUrl) payload.resetUrl = err.resetUrl;
            return jsonResponse(err.status, payload, corsHeaders);
          }
          throw err;
        }

        await clearFailedLogins(env.DB, bucketKey);

        const rawToken = randomToken(32);
        const sessionHash = await sha256Hex(rawToken);
        const csrfToken = `csrf_${randomToken(24)}`;
        const nowIso = new Date().toISOString();
        const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

        await env.DB.prepare(
          "INSERT INTO sessions (session_hash, csrf_token, uid, principal, display_name, email, groups_json, timezone, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(
            sessionHash,
            csrfToken,
            profile.uid,
            profile.principal,
            profile.displayName,
            profile.email,
            JSON.stringify(profile.groups),
            profile.timezone || "UTC",
            nowIso,
            expiresAt
          )
          .run();

        await ensureCalendarMeta(env.DB, profile);

        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(
            cleanupExpiredRecords(env.DB).catch((err) => {
              logJson("error", { message: "cleanup_failed", error: err instanceof Error ? err.message : String(err) });
            })
          );
        }

        logJson("info", { message: "login_succeeded", principal: profile.principal });
        const setCookie = buildSessionCookie(rawToken, ttlSeconds, url, cookieDomain);
        return jsonResponse(
          200,
          sessionResponseBody({ csrfToken, expiresAt, user: profile }),
          corsHeaders,
          { "Set-Cookie": setCookie }
        );
      }

      // POST /v1/auth/logout
      if (method === "POST" && path === "/v1/auth/logout") {
        const session = await getAuthenticatedSession(request, env);
        if (session) {
          const validCsrf = await verifyCsrf(request, session);
          if (!validCsrf) {
            return jsonResponse(403, { code: "INVALID_CSRF", message: "Missing or invalid CSRF token." }, corsHeaders);
          }
          await env.DB.prepare("DELETE FROM sessions WHERE session_hash = ?")
            .bind(session.sessionHash)
            .run();
        }
        const clearCookie = buildSessionCookie("", 0, url, cookieDomain);
        return jsonResponse(200, { ok: true }, corsHeaders, { "Set-Cookie": clearCookie });
      }

      // Calendar endpoints require an active session.
      if (path.startsWith("/v1/calendar/")) {
        const session = await getAuthenticatedSession(request, env);
        if (!session) {
          return jsonResponse(401, { code: "SESSION_EXPIRED", message: "Authentication required." }, corsHeaders);
        }
        const principal = session.user.principal;
        const meta = await ensureCalendarMeta(env.DB, session.user);

        // GET /v1/calendar/events
        if (method === "GET" && path === "/v1/calendar/events") {
          const sinceRev = parseRevToken(url.searchParams.get("since"));
          const res =
            sinceRev > 0
              ? await env.DB.prepare(
                  "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? AND rev > ? ORDER BY rev ASC"
                )
                  .bind(principal, sinceRev)
                  .all()
              : await env.DB.prepare(
                  "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? ORDER BY start_iso ASC"
                )
                  .bind(principal)
                  .all();

          const events = [];
          const deletedIds = [];
          for (const row of res.results || []) {
            if (row.deleted) {
              if (sinceRev > 0) deletedIds.push(row.event_id);
            } else {
              events.push(mapEventRow(row));
            }
          }
          return jsonResponse(
            200,
            {
              calendar: { id: "primary", name: meta.name, timezone: meta.timezone },
              events,
              deletedIds,
              syncToken: `rev_${Number(meta.current_rev)}`,
              serverTime: new Date().toISOString(),
            },
            corsHeaders
          );
        }

        // POST /v1/calendar/sync
        if (method === "POST" && path === "/v1/calendar/sync") {
          const validCsrf = await verifyCsrf(request, session);
          if (!validCsrf) {
            return jsonResponse(403, { code: "INVALID_CSRF", message: "Missing or invalid CSRF token." }, corsHeaders);
          }
          const body = await readBoundedJson(request);
          const sinceRev = parseRevToken(body.syncToken);
          const mutations = Array.isArray(body.mutations) ? body.mutations.slice(0, 200) : [];

          let currentRev = Number(meta.current_rev);
          const applied = [];
          const conflicts = [];
          const touchedIds = new Set();
          const nowIso = new Date().toISOString();

          for (const mut of mutations) {
            const eventId = String(mut?.eventId || "").trim().slice(0, 128);
            const clientMutationId = String(mut?.clientMutationId || crypto.randomUUID());
            if (!eventId) continue;

            const existing = await env.DB.prepare(
              "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? AND event_id = ?"
            )
              .bind(principal, eventId)
              .first();

            const serverVersion = existing ? Number(existing.version) : 0;
            const baseVersion = Number(mut?.baseVersion ?? 0);
            if (existing && baseVersion !== serverVersion) {
              conflicts.push({
                clientMutationId,
                eventId,
                serverEvent: existing.deleted ? null : mapEventRow(existing),
              });
              continue;
            }

            currentRev += 1;
            touchedIds.add(eventId);
            const nextVersion = serverVersion + 1;

            if (mut.op === "delete") {
              await env.DB.prepare(
                "INSERT INTO calendar_events (principal, event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at) VALUES (?, ?, ?, '', '', '', 0, ?, ?, 'UTC', 'work', ?, ?, 1, ?) ON CONFLICT(principal, event_id) DO UPDATE SET version = excluded.version, rev = excluded.rev, deleted = 1, updated_at = excluded.updated_at"
              )
                .bind(
                  principal,
                  eventId,
                  existing?.uid || `${eventId}@my.softcloud.dev`,
                  existing?.start_iso || nowIso,
                  existing?.end_iso || nowIso,
                  nextVersion,
                  currentRev,
                  nowIso
                )
                .run();
              applied.push({ clientMutationId, eventId, version: nextVersion });
            } else if (mut.op === "upsert" && mut.event) {
              const fields = sanitizeEventFields(mut.event, eventId);
              await env.DB.prepare(
                "INSERT INTO calendar_events (principal, event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?) ON CONFLICT(principal, event_id) DO UPDATE SET uid = excluded.uid, title = excluded.title, description = excluded.description, location = excluded.location, all_day = excluded.all_day, start_iso = excluded.start_iso, end_iso = excluded.end_iso, time_zone = excluded.time_zone, category = excluded.category, version = excluded.version, rev = excluded.rev, deleted = 0, updated_at = excluded.updated_at"
              )
                .bind(
                  principal,
                  eventId,
                  fields.uid,
                  fields.title,
                  fields.description,
                  fields.location,
                  fields.allDay,
                  fields.start,
                  fields.end,
                  fields.timeZone,
                  fields.category,
                  nextVersion,
                  currentRev,
                  nowIso
                )
                .run();
              applied.push({ clientMutationId, eventId, version: nextVersion });
            }
          }

          if (currentRev !== Number(meta.current_rev)) {
            await env.DB.prepare(
              "UPDATE calendar_meta SET current_rev = ?, updated_at = ? WHERE principal = ?"
            )
              .bind(currentRev, nowIso, principal)
              .run();
          }

          const deltaRes =
            sinceRev > 0
              ? await env.DB.prepare(
                  "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? AND rev > ? ORDER BY rev ASC"
                )
                  .bind(principal, sinceRev)
                  .all()
              : await env.DB.prepare(
                  "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? ORDER BY start_iso ASC"
                )
                  .bind(principal)
                  .all();

          const changes = [];
          const deletedIds = [];
          for (const row of deltaRes.results || []) {
            if (touchedIds.has(row.event_id)) continue;
            if (row.deleted) {
              if (sinceRev > 0) deletedIds.push(row.event_id);
            } else {
              changes.push(mapEventRow(row));
            }
          }

          return jsonResponse(
            200,
            {
              calendar: { id: "primary", name: meta.name, timezone: meta.timezone },
              applied,
              conflicts,
              changes,
              deletedIds,
              syncToken: `rev_${currentRev}`,
              serverTime: nowIso,
            },
            corsHeaders
          );
        }

        // Single-event PUT / DELETE /v1/calendar/events/:id
        const singleMatch = /^\/v1\/calendar\/events\/([^/]+)$/.exec(path);
        if (singleMatch && (method === "PUT" || method === "DELETE")) {
          const validCsrf = await verifyCsrf(request, session);
          if (!validCsrf) {
            return jsonResponse(403, { code: "INVALID_CSRF", message: "Missing or invalid CSRF token." }, corsHeaders);
          }
          const eventId = decodeURIComponent(singleMatch[1]).slice(0, 128);
          const existing = await env.DB.prepare(
            "SELECT event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at FROM calendar_events WHERE principal = ? AND event_id = ?"
          )
            .bind(principal, eventId)
            .first();
          const serverVersion = existing ? Number(existing.version) : 0;
          const nowIso = new Date().toISOString();

          if (method === "DELETE") {
            const nextRev = Number(meta.current_rev) + 1;
            const nextVersion = serverVersion + 1;
            await env.DB.batch([
              env.DB.prepare(
                "INSERT INTO calendar_events (principal, event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at) VALUES (?, ?, ?, '', '', '', 0, ?, ?, 'UTC', 'work', ?, ?, 1, ?) ON CONFLICT(principal, event_id) DO UPDATE SET version = excluded.version, rev = excluded.rev, deleted = 1, updated_at = excluded.updated_at"
              ).bind(
                principal,
                eventId,
                existing?.uid || `${eventId}@my.softcloud.dev`,
                existing?.start_iso || nowIso,
                existing?.end_iso || nowIso,
                nextVersion,
                nextRev,
                nowIso
              ),
              env.DB.prepare("UPDATE calendar_meta SET current_rev = ?, updated_at = ? WHERE principal = ?").bind(
                nextRev,
                nowIso,
                principal
              ),
            ]);
            return jsonResponse(200, { deletedId: eventId, syncToken: `rev_${nextRev}` }, corsHeaders);
          }

          const body = await readBoundedJson(request);
          const expectedVersion = body.version !== undefined ? Number(body.version) : serverVersion;
          if (existing && expectedVersion !== serverVersion) {
            return jsonResponse(
              409,
              { code: "CONFLICT", serverEvent: existing.deleted ? null : mapEventRow(existing) },
              corsHeaders
            );
          }
          const fields = sanitizeEventFields(body, eventId);
          const nextRev = Number(meta.current_rev) + 1;
          const nextVersion = serverVersion + 1;
          await env.DB.batch([
            env.DB.prepare(
              "INSERT INTO calendar_events (principal, event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?) ON CONFLICT(principal, event_id) DO UPDATE SET uid = excluded.uid, title = excluded.title, description = excluded.description, location = excluded.location, all_day = excluded.all_day, start_iso = excluded.start_iso, end_iso = excluded.end_iso, time_zone = excluded.time_zone, category = excluded.category, version = excluded.version, rev = excluded.rev, deleted = 0, updated_at = excluded.updated_at"
            ).bind(
              principal,
              eventId,
              fields.uid,
              fields.title,
              fields.description,
              fields.location,
              fields.allDay,
              fields.start,
              fields.end,
              fields.timeZone,
              fields.category,
              nextVersion,
              nextRev,
              nowIso
            ),
            env.DB.prepare("UPDATE calendar_meta SET current_rev = ?, updated_at = ? WHERE principal = ?").bind(
              nextRev,
              nowIso,
              principal
            ),
          ]);
          const event = {
            id: eventId,
            uid: fields.uid,
            title: fields.title,
            description: fields.description,
            location: fields.location,
            allDay: Boolean(fields.allDay),
            start: fields.start,
            end: fields.end,
            timeZone: fields.timeZone,
            category: fields.category,
            version: nextVersion,
            updatedAt: nowIso,
          };
          return jsonResponse(200, { event, syncToken: `rev_${nextRev}` }, corsHeaders);
        }
      }

      return jsonResponse(404, { code: "NOT_FOUND", message: "Route not found." }, corsHeaders);
    } catch (err) {
      if (err && typeof err === "object" && "status" in err && "code" in err) {
        return jsonResponse(err.status, { code: err.code, message: err.message }, corsHeaders);
      }
      logJson("error", {
        message: "unhandled_error",
        path,
        method,
        error: err instanceof Error ? err.message : String(err),
      });
      return jsonResponse(500, { code: "INTERNAL_ERROR", message: "Internal server error." }, corsHeaders);
    }
  };
}

export default {
  fetch: createWorkerHandler(),
};
