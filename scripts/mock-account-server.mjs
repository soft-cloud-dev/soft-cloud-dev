#!/usr/bin/env node
/**
 * scripts/mock-account-server.mjs
 * Zero-dependency local mock FreeIPA Auth BFF + Calendar Sync API server
 * implementing docs/freeipa-calendar-api-contract.md for local dev & E2E tests.
 */

import http from "node:http";
import crypto from "node:crypto";

const port = Number(process.env.PORT || 4175);
const allowedOrigins = new Set(
  String(process.env.ALLOWED_ORIGIN || "http://127.0.0.1:4174,http://localhost:4174")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);
const COOKIE_NAME = "sc_mock_session";

const USERS = {
  alice: {
    uid: "alice",
    principal: "alice@softcloud.dev",
    displayName: "Alice Example",
    email: "alice@softcloud.dev",
    groups: ["ipausers", "calendar-users"],
    timezone: "UTC",
    password: "softcloud-dev-pass",
    requireOtp: false,
    expired: false,
  },
  bob: {
    uid: "bob",
    principal: "bob@softcloud.dev",
    displayName: "Bob Operator",
    email: "bob@softcloud.dev",
    groups: ["ipausers", "admins"],
    timezone: "Europe/Warsaw",
    password: "softcloud-dev-pass",
    requireOtp: true,
    otpCode: "123456",
    expired: false,
  },
  expired: {
    uid: "expired",
    principal: "expired@softcloud.dev",
    displayName: "Expired User",
    email: "expired@softcloud.dev",
    groups: ["ipausers"],
    timezone: "UTC",
    password: "softcloud-dev-pass",
    requireOtp: false,
    expired: true,
  },
};

function todayIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

let sessions = new Map();
let calendars = new Map();

function seedCalendars() {
  calendars = new Map();
  const today = todayIsoDate(0);
  const tomorrow = todayIsoDate(1);
  calendars.set("alice@softcloud.dev", {
    name: "Alice — SoftCloud",
    timezone: "UTC",
    rev: 2,
    events: new Map([
      [
        "evt_seed_1",
        {
          id: "evt_seed_1",
          uid: "evt_seed_1@my.softcloud.dev",
          title: "FreeIPA Replica Check",
          description: "Verify 389-DS replication and Dogtag certificate expiry.",
          location: "lab-dc1",
          allDay: false,
          start: `${today}T10:00:00Z`,
          end: `${today}T11:00:00Z`,
          timeZone: "UTC",
          category: "ops",
          version: 1,
          rev: 1,
          deleted: false,
          updatedAt: new Date().toISOString(),
        },
      ],
      [
        "evt_seed_2",
        {
          id: "evt_seed_2",
          uid: "evt_seed_2@my.softcloud.dev",
          title: "Handbook Release Review",
          description: "Review multilingual build verification checks.",
          location: "Online",
          allDay: false,
          start: `${tomorrow}T14:00:00Z`,
          end: `${tomorrow}T15:00:00Z`,
          timeZone: "UTC",
          category: "meeting",
          version: 1,
          rev: 2,
          deleted: false,
          updatedAt: new Date().toISOString(),
        },
      ],
    ]),
  });
}

seedCalendars();

function getOrCreateCal(principal, timezone = "UTC", name = `${principal} Calendar`) {
  if (!calendars.has(principal)) {
    calendars.set(principal, { name, timezone, rev: 0, events: new Map() });
  }
  return calendars.get(principal);
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.has(origin) || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function stripInternal(evt) {
  const { rev: _r, deleted: _d, ...pub } = evt;
  return pub;
}

function parseRevToken(token) {
  const m = /^rev_(\d+)$/.exec(String(token || ""));
  return m ? Number(m[1]) : 0;
}

function getSession(req) {
  const cookies = parseCookies(req);
  const sid = cookies[COOKIE_NAME];
  if (!sid) return null;
  return sessions.get(sid) || null;
}

function sessionPayload(sess) {
  const u = USERS[sess.uid];
  return {
    authenticated: true,
    csrfToken: sess.csrfToken,
    expiresAt: sess.expiresAt,
    user: {
      uid: u.uid,
      principal: u.principal,
      displayName: u.displayName,
      email: u.email,
      groups: u.groups,
      timezone: u.timezone,
    },
  };
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const path = url.pathname;

  try {
    // Test helpers (only for local mock)
    if (req.method === "POST" && path === "/__test__/reset") {
      sessions = new Map();
      seedCalendars();
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && path === "/__test__/inject-server-update") {
      const body = await readJson(req);
      const principal = body.principal || "alice@softcloud.dev";
      const cal = getOrCreateCal(principal);
      const evt = cal.events.get(body.eventId);
      if (!evt) return sendJson(res, 404, { error: "event not found" });
      cal.rev += 1;
      evt.title = body.title || `${evt.title} (server)`;
      evt.version += 1;
      evt.rev = cal.rev;
      evt.updatedAt = new Date().toISOString();
      return sendJson(res, 200, { event: stripInternal(evt), syncToken: `rev_${cal.rev}` });
    }

    // Auth endpoints
    if (req.method === "GET" && path === "/v1/auth/session") {
      const sess = getSession(req);
      if (!sess) return sendJson(res, 200, { authenticated: false });
      return sendJson(res, 200, sessionPayload(sess));
    }

    if (req.method === "POST" && path === "/v1/auth/login") {
      const body = await readJson(req);
      const rawUser = String(body.username || "").trim().toLowerCase().split("@")[0];
      const password = String(body.password || "");
      const otp = String(body.otp || "").trim();
      const user = USERS[rawUser];
      if (!user || user.password !== password) {
        return sendJson(res, 401, {
          code: "INVALID_CREDENTIALS",
          message: "Invalid FreeIPA username or password.",
        });
      }
      if (user.expired) {
        return sendJson(res, 423, {
          code: "PASSWORD_EXPIRED",
          message: "Your FreeIPA password has expired.",
          resetUrl: "https://ipa.softcloud.dev/ipa/ui",
        });
      }
      if (user.requireOtp && !otp) {
        return sendJson(res, 401, {
          code: "OTP_REQUIRED",
          message: "Enter your 6-digit FreeIPA OTP code.",
        });
      }
      if (user.requireOtp && otp !== user.otpCode) {
        return sendJson(res, 401, {
          code: "INVALID_CREDENTIALS",
          message: "Invalid one-time passcode.",
        });
      }
      const sid = crypto.randomBytes(18).toString("base64url");
      const csrfToken = `csrf_${crypto.randomBytes(12).toString("base64url")}`;
      const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
      const sess = { sid, uid: user.uid, principal: user.principal, csrfToken, expiresAt };
      sessions.set(sid, sess);
      return sendJson(res, 200, sessionPayload(sess), {
        "Set-Cookie": `${COOKIE_NAME}=${encodeURIComponent(sid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`,
      });
    }

    if (req.method === "POST" && path === "/v1/auth/logout") {
      const sess = getSession(req);
      if (sess) {
        const csrf = req.headers["x-csrf-token"];
        if (csrf !== sess.csrfToken) {
          return sendJson(res, 403, { code: "INVALID_CSRF", message: "Missing or invalid CSRF token." });
        }
        sessions.delete(sess.sid);
      }
      return sendJson(res, 200, { ok: true }, {
        "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
      });
    }

    if (req.method === "GET" && path === "/v1/auth/oidc/start") {
      const returnTo = url.searchParams.get("return_to") || "http://127.0.0.1:4174/";
      return sendJson(res, 200, { oidcRedirect: true, returnTo });
    }

    // Calendar endpoints
    if (path.startsWith("/v1/calendar/")) {
      const sess = getSession(req);
      if (!sess) {
        return sendJson(res, 401, { code: "SESSION_EXPIRED", message: "Authentication required." });
      }
      const user = USERS[sess.uid];
      const cal = getOrCreateCal(sess.principal, user.timezone, `${user.displayName} — SoftCloud`);

      if (req.method === "GET" && path === "/v1/calendar/events") {
        const sinceRev = parseRevToken(url.searchParams.get("since"));
        const events = [];
        const deletedIds = [];
        for (const evt of cal.events.values()) {
          if (sinceRev > 0 && evt.rev <= sinceRev) continue;
          if (evt.deleted) {
            if (sinceRev > 0) deletedIds.push(evt.id);
          } else {
            events.push(stripInternal(evt));
          }
        }
        return sendJson(res, 200, {
          calendar: { id: "primary", name: cal.name, timezone: cal.timezone },
          events,
          deletedIds,
          syncToken: `rev_${cal.rev}`,
          serverTime: new Date().toISOString(),
        });
      }

      if (req.method === "POST" && path === "/v1/calendar/sync") {
        const csrf = req.headers["x-csrf-token"];
        if (csrf !== sess.csrfToken) {
          return sendJson(res, 403, { code: "INVALID_CSRF", message: "Missing or invalid CSRF token." });
        }
        const body = await readJson(req);
        const sinceRev = parseRevToken(body.syncToken);
        const applied = [];
        const conflicts = [];
        const touchedIds = new Set();

        for (const mut of body.mutations || []) {
          const eventId = mut.eventId;
          const existing = cal.events.get(eventId);
          const serverVersion = existing && !existing.deleted ? existing.version : (existing?.version || 0);
          const baseVersion = Number(mut.baseVersion || 0);

          if (existing && baseVersion !== serverVersion) {
            conflicts.push({
              clientMutationId: mut.clientMutationId,
              eventId,
              serverEvent: existing.deleted ? null : stripInternal(existing),
            });
            continue;
          }

          cal.rev += 1;
          touchedIds.add(eventId);
          if (mut.op === "delete") {
            const nextVer = serverVersion + 1;
            cal.events.set(eventId, {
              ...(existing || { id: eventId }),
              id: eventId,
              version: nextVer,
              rev: cal.rev,
              deleted: true,
              updatedAt: new Date().toISOString(),
            });
            applied.push({ clientMutationId: mut.clientMutationId, eventId, version: nextVer });
          } else if (mut.op === "upsert" && mut.event) {
            const nextVer = serverVersion + 1;
            const stored = {
              ...mut.event,
              id: eventId,
              version: nextVer,
              rev: cal.rev,
              deleted: false,
              updatedAt: new Date().toISOString(),
            };
            cal.events.set(eventId, stored);
            applied.push({ clientMutationId: mut.clientMutationId, eventId, version: nextVer });
          }
        }

        const changes = [];
        const deletedIds = [];
        for (const evt of cal.events.values()) {
          if (touchedIds.has(evt.id)) continue;
          if (sinceRev > 0 && evt.rev <= sinceRev) continue;
          if (evt.deleted) {
            if (sinceRev > 0) deletedIds.push(evt.id);
          } else {
            changes.push(stripInternal(evt));
          }
        }

        return sendJson(res, 200, {
          calendar: { id: "primary", name: cal.name, timezone: cal.timezone },
          applied,
          conflicts,
          changes,
          deletedIds,
          syncToken: `rev_${cal.rev}`,
          serverTime: new Date().toISOString(),
        });
      }
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err?.message || "Internal error" });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Mock FreeIPA & Calendar Sync API listening on http://127.0.0.1:${port}`);
});
