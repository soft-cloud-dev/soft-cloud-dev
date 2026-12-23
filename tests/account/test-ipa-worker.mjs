import test from "node:test";
import assert from "node:assert/strict";
import { createWorkerHandler } from "../../workers/ipa-calendar-api/src/index.mjs";
import {
  authenticateWithFreeIpa,
  extractIpaSessionCookie,
  FreeIpaAuthError,
  normalizeUid,
} from "../../workers/ipa-calendar-api/src/freeipa.mjs";

/**
 * Minimal in-memory Cloudflare D1 mock supporting the SQL statements executed by
 * workers/ipa-calendar-api/src/index.mjs.
 */
function createMockD1() {
  const sessions = new Map();
  const rateLimits = new Map();
  const calendarMeta = new Map();
  const calendarEvents = new Map(); // key: `${principal}::${event_id}`

  function evtKey(principal, eventId) {
    return `${principal}::${eventId}`;
  }

  function makeStatement(sql, params = []) {
    const normalized = sql.replace(/\s+/g, " ").trim();
    return {
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        if (normalized.startsWith("SELECT session_hash, csrf_token")) {
          return sessions.get(params[0]) ?? null;
        }
        if (normalized.startsWith("SELECT principal, name, timezone, current_rev FROM calendar_meta")) {
          return calendarMeta.get(params[0]) ?? null;
        }
        if (normalized.startsWith("SELECT attempts, window_start FROM login_rate_limits")) {
          return rateLimits.get(params[0]) ?? null;
        }
        if (normalized.startsWith("SELECT event_id, uid, title") && normalized.includes("AND event_id = ?")) {
          return calendarEvents.get(evtKey(params[0], params[1])) ?? null;
        }
        return null;
      },
      async all() {
        if (normalized.startsWith("SELECT event_id, uid, title") && normalized.includes("AND rev > ?")) {
          const [principal, sinceRev] = params;
          const rows = Array.from(calendarEvents.values())
            .filter((r) => r.principal === principal && r.rev > Number(sinceRev))
            .sort((a, b) => a.rev - b.rev);
          return { results: rows };
        }
        if (normalized.startsWith("SELECT event_id, uid, title") && normalized.includes("ORDER BY start_iso ASC")) {
          const [principal] = params;
          const rows = Array.from(calendarEvents.values())
            .filter((r) => r.principal === principal)
            .sort((a, b) => String(a.start_iso).localeCompare(String(b.start_iso)));
          return { results: rows };
        }
        return { results: [] };
      },
      async run() {
        if (normalized.startsWith("INSERT INTO sessions")) {
          const [session_hash, csrf_token, uid, principal, display_name, email, groups_json, timezone, created_at, expires_at] = params;
          sessions.set(session_hash, {
            session_hash,
            csrf_token,
            uid,
            principal,
            display_name,
            email,
            groups_json,
            timezone,
            created_at,
            expires_at,
          });
        } else if (normalized.startsWith("DELETE FROM sessions WHERE session_hash = ?")) {
          sessions.delete(params[0]);
        } else if (normalized.startsWith("DELETE FROM sessions WHERE expires_at <=")) {
          const cutoff = Date.parse(params[0]);
          for (const [k, v] of sessions.entries()) {
            if (Date.parse(v.expires_at) <= cutoff) sessions.delete(k);
          }
        } else if (normalized.startsWith("INSERT OR IGNORE INTO calendar_meta")) {
          const [principal, name, timezone, updated_at] = params;
          if (!calendarMeta.has(principal)) {
            calendarMeta.set(principal, { principal, name, timezone, current_rev: 0, updated_at });
          }
        } else if (normalized.startsWith("UPDATE calendar_meta SET current_rev = ?")) {
          const [rev, updated_at, principal] = params;
          const meta = calendarMeta.get(principal);
          if (meta) {
            meta.current_rev = Number(rev);
            meta.updated_at = updated_at;
          }
        } else if (normalized.startsWith("INSERT INTO login_rate_limits")) {
          const [bucket_key, window_start] = params;
          rateLimits.set(bucket_key, { bucket_key, attempts: 1, window_start: Number(window_start) });
        } else if (normalized.startsWith("UPDATE login_rate_limits SET attempts = attempts + 1")) {
          const row = rateLimits.get(params[0]);
          if (row) row.attempts += 1;
        } else if (normalized.startsWith("DELETE FROM login_rate_limits WHERE bucket_key = ?")) {
          rateLimits.delete(params[0]);
        } else if (normalized.startsWith("DELETE FROM login_rate_limits WHERE window_start <")) {
          const cutoff = Number(params[0]);
          for (const [k, v] of rateLimits.entries()) {
            if (v.window_start < cutoff) rateLimits.delete(k);
          }
        } else if (normalized.startsWith("INSERT INTO calendar_events") && normalized.includes("1, ?) ON CONFLICT")) {
          const [principal, event_id, uid, start_iso, end_iso, version, rev, updated_at] = params;
          calendarEvents.set(evtKey(principal, event_id), {
            principal,
            event_id,
            uid,
            title: "",
            description: "",
            location: "",
            all_day: 0,
            start_iso,
            end_iso,
            time_zone: "UTC",
            category: "work",
            version: Number(version),
            rev: Number(rev),
            deleted: 1,
            updated_at,
          });
        } else if (normalized.startsWith("INSERT INTO calendar_events") && normalized.includes("0, ?) ON CONFLICT")) {
          const [principal, event_id, uid, title, description, location, all_day, start_iso, end_iso, time_zone, category, version, rev, updated_at] = params;
          calendarEvents.set(evtKey(principal, event_id), {
            principal,
            event_id,
            uid,
            title,
            description,
            location,
            all_day: Number(all_day),
            start_iso,
            end_iso,
            time_zone,
            category,
            version: Number(version),
            rev: Number(rev),
            deleted: 0,
            updated_at,
          });
        }
        return { success: true };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(statements) {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    },
    _debug: { sessions, rateLimits, calendarMeta, calendarEvents },
  };
}

function makeMockCtx() {
  const pending = [];
  return {
    waitUntil(p) {
      pending.push(p);
    },
    flush: () => Promise.all(pending),
  };
}

function makeEnv(db) {
  return {
    DB: db,
    IPA_BASE_URL: "https://ipa.softcloud.dev",
    IPA_REALM: "softcloud.dev",
    IPA_PORTAL_URL: "https://ipa.softcloud.dev/ipa/ui",
    ALLOWED_ORIGINS: "https://my.softcloud.dev",
    COOKIE_DOMAIN: ".softcloud.dev",
    SESSION_TTL_SECONDS: "86400",
  };
}

function extractCookiePair(resp) {
  const setCookie = resp.headers.get("set-cookie") || "";
  return setCookie.split(";")[0];
}

function makeMockFreeIpaFetch(users, calls = []) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/ipa/session/login_password")) {
      const params = new URLSearchParams(String(init.body || ""));
      const uid = params.get("user");
      const pw = params.get("password");
      const user = users[uid];
      if (!user) {
        return new Response("Denied", {
          status: 401,
          headers: { "X-IPA-Rejection-Reason": "invalid-password" },
        });
      }
      if (user.expired) {
        return new Response("Expired", {
          status: 401,
          headers: { "X-IPA-Rejection-Reason": "password-expired" },
        });
      }
      if (pw !== user.expectedPassword) {
        return new Response("Invalid", {
          status: 401,
          headers: { "X-IPA-Rejection-Reason": "invalid-password" },
        });
      }
      return new Response("OK", {
        status: 200,
        headers: {
          "Set-Cookie": `ipa_session=ipa_tok_${uid}; Domain=ipa.softcloud.dev; Path=/ipa; HttpOnly; Secure`,
        },
      });
    }
    if (String(url).endsWith("/ipa/session/json")) {
      const cookie = String(init.headers?.Cookie || init.headers?.cookie || "");
      const m = /ipa_session=ipa_tok_([a-z0-9._-]+)/.exec(cookie);
      const user = m ? users[m[1]] : null;
      if (!user) {
        return new Response("Unauthorized", { status: 401 });
      }
      return Response.json({
        error: null,
        id: 0,
        result: {
          result: {
            uid: [user.uid],
            displayname: [user.displayName],
            mail: [user.email],
            krbprincipalname: [`${user.uid}@SOFTCLOUD.DEV`],
            memberof_group: user.groups,
          },
        },
      });
    }
    return new Response("Not Found", { status: 404 });
  };
}

const TEST_USERS = {
  alice: {
    uid: "alice",
    expectedPassword: "correct-password123456",
    displayName: "Alice SoftCloud",
    email: "alice@softcloud.dev",
    groups: ["ipausers", "admins"],
  },
  bob: {
    uid: "bob",
    expectedPassword: "bob-password",
    displayName: "Bob Operator",
    email: "bob@softcloud.dev",
    groups: ["ipausers"],
  },
  oldpw: {
    uid: "oldpw",
    expired: true,
    expectedPassword: "pw",
  },
};

test("normalizeUid strips realm and rejects invalid characters or foreign realms", () => {
  assert.deepEqual(normalizeUid("Alice@SOFTCLOUD.DEV", "softcloud.dev"), {
    uid: "alice",
    principal: "alice@softcloud.dev",
  });
  assert.throws(() => normalizeUid("alice@evil.example", "softcloud.dev"), FreeIpaAuthError);
  assert.throws(() => normalizeUid("alice&evil=1", "softcloud.dev"), FreeIpaAuthError);
});

test("authenticateWithFreeIpa sends Referer, appends OTP, and maps password-expired to 423", async () => {
  const calls = [];
  const profile = await authenticateWithFreeIpa({
    ipaBaseUrl: "https://ipa.softcloud.dev",
    realm: "softcloud.dev",
    portalUrl: "https://ipa.softcloud.dev/ipa/ui",
    username: "alice@softcloud.dev",
    password: "correct-password",
    otp: "123456",
    fetchImpl: makeMockFreeIpaFetch(TEST_USERS, calls),
  });
  assert.equal(profile.uid, "alice");
  assert.equal(profile.principal, "alice@softcloud.dev");
  assert.equal(profile.displayName, "Alice SoftCloud");
  assert.deepEqual(profile.groups, ["ipausers", "admins"]);
  assert.equal(calls[0].init.headers.Referer, "https://ipa.softcloud.dev/ipa");
  assert.equal(calls[0].init.body, "user=alice&password=correct-password123456");
  assert.equal(calls[1].init.headers.Referer, "https://ipa.softcloud.dev/ipa");

  await assert.rejects(
    () =>
      authenticateWithFreeIpa({
        ipaBaseUrl: "https://ipa.softcloud.dev",
        realm: "softcloud.dev",
        portalUrl: "https://ipa.softcloud.dev/ipa/ui",
        username: "oldpw",
        password: "pw",
        fetchImpl: makeMockFreeIpaFetch(TEST_USERS),
      }),
    (err) =>
      err instanceof FreeIpaAuthError &&
      err.status === 423 &&
      err.code === "PASSWORD_EXPIRED" &&
      err.resetUrl === "https://ipa.softcloud.dev/ipa/ui"
  );
});

test("Worker login stores hashed session in D1, enforces CORS/CSRF, and syncs isolated per-user calendars", async () => {
  const db = createMockD1();
  const env = makeEnv(db);
  const ctx = makeMockCtx();
  const handler = createWorkerHandler({ fetchImpl: makeMockFreeIpaFetch(TEST_USERS) });

  // Disallowed origin on mutation is rejected with 403
  const badOriginResp = await handler(
    new Request("https://api.softcloud.dev/v1/auth/login", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "bob", password: "bob-password" }),
    }),
    env,
    ctx
  );
  assert.equal(badOriginResp.status, 403);
  assert.equal(badOriginResp.headers.get("access-control-allow-origin"), null);

  // Alice login succeeds from https://my.softcloud.dev
  const aliceLoginResp = await handler(
    new Request("https://api.softcloud.dev/v1/auth/login", {
      method: "POST",
      headers: { Origin: "https://my.softcloud.dev", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "alice", password: "correct-password", otp: "123456" }),
    }),
    env,
    ctx
  );
  assert.equal(aliceLoginResp.status, 200);
  assert.equal(aliceLoginResp.headers.get("access-control-allow-origin"), "https://my.softcloud.dev");
  assert.equal(aliceLoginResp.headers.get("access-control-allow-credentials"), "true");
  const setCookie = aliceLoginResp.headers.get("set-cookie") || "";
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Domain=\.softcloud\.dev/i);
  const aliceCookie = extractCookiePair(aliceLoginResp);
  const rawToken = decodeURIComponent(aliceCookie.split("=")[1]);
  assert.equal(db._debug.sessions.has(rawToken), false, "Raw session token must not be stored in D1");
  assert.equal(db._debug.sessions.size, 1);

  const aliceSession = await aliceLoginResp.json();
  assert.equal(aliceSession.user.principal, "alice@softcloud.dev");

  // Missing CSRF on sync is rejected with 403
  const noCsrfResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/sync", {
      method: "POST",
      headers: { Origin: "https://my.softcloud.dev", Cookie: aliceCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ mutations: [] }),
    }),
    env,
    ctx
  );
  assert.equal(noCsrfResp.status, 403);

  // Alice creates an event via /v1/calendar/sync
  const createResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/sync", {
      method: "POST",
      headers: {
        Origin: "https://my.softcloud.dev",
        Cookie: aliceCookie,
        "X-CSRF-Token": aliceSession.csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        syncToken: null,
        mutations: [
          {
            clientMutationId: "mut_1",
            op: "upsert",
            eventId: "evt_a1",
            baseVersion: 0,
            event: {
              title: "IPA Cert Audit",
              start: "2026-12-23T14:00:00Z",
              end: "2026-12-23T15:00:00Z",
              timeZone: "UTC",
              category: "ops",
            },
          },
        ],
      }),
    }),
    env,
    ctx
  );
  assert.equal(createResp.status, 200);
  const createData = await createResp.json();
  assert.equal(createData.applied.length, 1);
  assert.equal(createData.applied[0].version, 1);
  assert.equal(createData.syncToken, "rev_1");

  // Stale baseVersion triggers conflict without overwriting
  const conflictResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/sync", {
      method: "POST",
      headers: {
        Origin: "https://my.softcloud.dev",
        Cookie: aliceCookie,
        "X-CSRF-Token": aliceSession.csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        syncToken: "rev_1",
        mutations: [
          {
            clientMutationId: "mut_stale",
            op: "upsert",
            eventId: "evt_a1",
            baseVersion: 0,
            event: { title: "Stale Edit", start: "2026-12-23T14:00:00Z", end: "2026-12-23T15:00:00Z" },
          },
        ],
      }),
    }),
    env,
    ctx
  );
  const conflictData = await conflictResp.json();
  assert.equal(conflictData.conflicts.length, 1);
  assert.equal(conflictData.conflicts[0].serverEvent.title, "IPA Cert Audit");

  // Bob logs in and must NOT see Alice's event
  const bobLoginResp = await handler(
    new Request("https://api.softcloud.dev/v1/auth/login", {
      method: "POST",
      headers: { Origin: "https://my.softcloud.dev", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "bob", password: "bob-password" }),
    }),
    env,
    ctx
  );
  const bobCookie = extractCookiePair(bobLoginResp);
  const bobEventsResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/events", {
      method: "GET",
      headers: { Origin: "https://my.softcloud.dev", Cookie: bobCookie },
    }),
    env,
    ctx
  );
  const bobEvents = await bobEventsResp.json();
  assert.equal(bobEvents.events.length, 0);

  // Alice deletes evt_a1 and pulls delta tombstone
  const delResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/sync", {
      method: "POST",
      headers: {
        Origin: "https://my.softcloud.dev",
        Cookie: aliceCookie,
        "X-CSRF-Token": aliceSession.csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        syncToken: "rev_1",
        mutations: [{ clientMutationId: "mut_del", op: "delete", eventId: "evt_a1", baseVersion: 1 }],
      }),
    }),
    env,
    ctx
  );
  const delData = await delResp.json();
  assert.equal(delData.applied[0].version, 2);
  assert.equal(delData.syncToken, "rev_2");

  const deltaResp = await handler(
    new Request("https://api.softcloud.dev/v1/calendar/events?since=rev_1", {
      method: "GET",
      headers: { Origin: "https://my.softcloud.dev", Cookie: aliceCookie },
    }),
    env,
    ctx
  );
  const deltaData = await deltaResp.json();
  assert.deepEqual(deltaData.deletedIds, ["evt_a1"]);

  // Alice logout removes D1 session
  const logoutResp = await handler(
    new Request("https://api.softcloud.dev/v1/auth/logout", {
      method: "POST",
      headers: {
        Origin: "https://my.softcloud.dev",
        Cookie: aliceCookie,
        "X-CSRF-Token": aliceSession.csrfToken,
      },
    }),
    env,
    ctx
  );
  assert.equal(logoutResp.status, 200);
  const afterLogoutResp = await handler(
    new Request("https://api.softcloud.dev/v1/auth/session", {
      method: "GET",
      headers: { Origin: "https://my.softcloud.dev", Cookie: aliceCookie },
    }),
    env,
    ctx
  );
  assert.equal((await afterLogoutResp.json()).authenticated, false);
  await ctx.flush();
});

test("extractIpaSessionCookie falls back when getSetCookie is empty and supports __Host- prefix", () => {
  const fakeHeaders = {
    getSetCookie: () => [],
    get: (name) =>
      name.toLowerCase() === "set-cookie"
        ? "other=1; Path=/, __Host-ipa_session=MagBearerToken=abc+123=; Path=/; HttpOnly; Secure"
        : null,
  };
  assert.deepEqual(extractIpaSessionCookie(fakeHeaders), {
    name: "__Host-ipa_session",
    value: "MagBearerToken=abc+123=",
  });
});

test("authenticateWithFreeIpa maps X-IPA-Rejection-Reason: user-locked to 423", async () => {
  await assert.rejects(
    () =>
      authenticateWithFreeIpa({
        ipaBaseUrl: "https://ipa.softcloud.dev",
        realm: "softcloud.dev",
        portalUrl: "https://ipa.softcloud.dev/ipa/ui",
        username: "lukasz",
        password: "pw",
        fetchImpl: async () =>
          new Response("Locked", {
            status: 401,
            headers: { "X-IPA-Rejection-Reason": "user-locked" },
          }),
      }),
    (err) => err instanceof FreeIpaAuthError && err.status === 423 && err.code === "PASSWORD_EXPIRED"
  );
});

test("Worker rate-limits repeated failed logins per IP and uid", async () => {
  const db = createMockD1();
  const env = makeEnv(db);
  const ctx = makeMockCtx();
  const handler = createWorkerHandler({ fetchImpl: makeMockFreeIpaFetch(TEST_USERS) });

  for (let i = 0; i < 10; i++) {
    const r = await handler(
      new Request("https://api.softcloud.dev/v1/auth/login", {
        method: "POST",
        headers: {
          Origin: "https://my.softcloud.dev",
          "CF-Connecting-IP": "198.51.100.1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username: "bob", password: "wrong" }),
      }),
      env,
      ctx
    );
    assert.equal(r.status, 401);
  }

  const limited = await handler(
    new Request("https://api.softcloud.dev/v1/auth/login", {
      method: "POST",
      headers: {
        Origin: "https://my.softcloud.dev",
        "CF-Connecting-IP": "198.51.100.1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username: "bob", password: "bob-password" }),
    }),
    env,
    ctx
  );
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, "RATE_LIMITED");
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
});
