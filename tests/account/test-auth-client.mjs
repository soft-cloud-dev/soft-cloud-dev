import test from "node:test";
import assert from "node:assert/strict";
import {
  AccountError,
  createAuthClient,
  normalizeApiBaseUrl,
  normalizeFreeIpaUsername,
  normalizeSessionPayload,
  sanitizeSafeUrl,
} from "../../widgets/auth-client.mjs";

function makeMockResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (key) => headers[String(key).toLowerCase()] ?? (key.toLowerCase() === "content-type" ? "application/json" : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

test("normalizeFreeIpaUsername handles bare uid and full principal", () => {
  assert.deepEqual(normalizeFreeIpaUsername("  Alice  ", "softcloud.dev"), {
    username: "alice",
    principal: "alice@softcloud.dev",
  });
  assert.deepEqual(normalizeFreeIpaUsername("Bob@SOFTCLOUD.DEV", "softcloud.dev"), {
    username: "bob",
    principal: "bob@softcloud.dev",
  });
  assert.deepEqual(normalizeFreeIpaUsername("", "softcloud.dev"), {
    username: "",
    principal: "",
  });
});

test("sanitizeSafeUrl rejects unsafe schemes and cross-origin return_to", () => {
  assert.equal(sanitizeSafeUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeSafeUrl("data:text/html,<script>"), null);
  assert.equal(sanitizeSafeUrl("//evil.example/foo"), null);
  assert.equal(sanitizeSafeUrl("https://user:pass@softcloud.dev/"), null);
  assert.equal(sanitizeSafeUrl("https://ipa.softcloud.dev/ipa/ui"), "https://ipa.softcloud.dev/ipa/ui");
  assert.equal(
    sanitizeSafeUrl("https://evil.example/cb", { sameOriginOnly: true, currentOrigin: "https://my.softcloud.dev" }),
    null
  );
  assert.equal(
    sanitizeSafeUrl("/calendar/", { sameOriginOnly: true, currentOrigin: "https://my.softcloud.dev" }),
    "https://my.softcloud.dev/calendar/"
  );
});

test("normalizeApiBaseUrl strips trailing slashes and blocks non-http schemes", () => {
  assert.equal(normalizeApiBaseUrl("https://api.softcloud.dev///"), "https://api.softcloud.dev");
  assert.equal(normalizeApiBaseUrl("javascript:void(0)"), "https://api.softcloud.dev");
});

test("createAuthClient login, session, CSRF logout flow", async () => {
  const calls = [];
  const client = createAuthClient({
    enableBroadcast: false,
    config: { apiBaseUrl: "https://api.softcloud.dev", realm: "softcloud.dev" },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith("/v1/auth/login")) {
        return makeMockResponse(200, {
          authenticated: true,
          csrfToken: "csrf_abc",
          expiresAt: "2026-12-24T00:00:00Z",
          user: { uid: "alice", displayName: "Alice", groups: ["ipausers"] },
        });
      }
      if (url.endsWith("/v1/auth/logout")) {
        assert.equal(init.headers["X-CSRF-Token"], "csrf_abc");
        return makeMockResponse(200, { ok: true });
      }
      return makeMockResponse(200, { authenticated: false });
    },
  });

  const loggedIn = await client.login({ username: "alice@softcloud.dev", password: "secret" });
  assert.equal(loggedIn.authenticated, true);
  assert.equal(loggedIn.user.principal, "alice@softcloud.dev");
  assert.equal(calls[0].init.credentials, "include");
  assert.equal(JSON.parse(calls[0].init.body).username, "alice");

  const loggedOut = await client.logout();
  assert.equal(loggedOut.authenticated, false);
  assert.equal(loggedOut.user, null);
  assert.equal(loggedOut.csrfToken, null);
});

test("createAuthClient maps 423 PASSWORD_EXPIRED, 401 OTP_REQUIRED, and 429 RATE_LIMITED", async () => {
  const makeClient = (status, body, headers = {}) =>
    createAuthClient({
      enableBroadcast: false,
      config: { apiBaseUrl: "https://api.softcloud.dev", freeipaPortalUrl: "https://ipa.softcloud.dev/ipa/ui" },
      fetchImpl: async () => makeMockResponse(status, body, headers),
    });

  await assert.rejects(
    () => makeClient(423, { code: "PASSWORD_EXPIRED", resetUrl: "javascript:alert(1)" }).login({ username: "a", password: "b" }),
    (err) => err instanceof AccountError && err.code === "PASSWORD_EXPIRED" && err.resetUrl === "https://ipa.softcloud.dev/ipa/ui"
  );
  await assert.rejects(
    () => makeClient(401, { code: "OTP_REQUIRED" }).login({ username: "a", password: "b" }),
    (err) => err instanceof AccountError && err.code === "OTP_REQUIRED"
  );
  await assert.rejects(
    () => makeClient(429, { code: "RATE_LIMITED" }, { "retry-after": "30" }).login({ username: "a", password: "b" }),
    (err) => err instanceof AccountError && err.code === "RATE_LIMITED" && err.retryAfterSeconds === 30
  );
});

test("normalizeSessionPayload handles unauthenticated payloads cleanly", () => {
  assert.equal(normalizeSessionPayload({ authenticated: false }).authenticated, false);
  assert.equal(normalizeSessionPayload(null).user, null);
});
