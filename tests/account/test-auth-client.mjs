import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTH_UI_HINT_STORAGE_KEY,
  AUTH_UI_HINT_TTL_MS,
  AccountError,
  createAuthClient,
  normalizeApiBaseUrl,
  normalizeFreeIpaUsername,
  normalizeSessionPayload,
  sanitizeSafeUrl,
} from "../../widgets/auth-client.mjs";
import {
  ensureAccountMenuHost,
  mountAccountMenu,
  resolveCalendarHref,
} from "../../widgets/account-menu.mjs";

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

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    _map: map,
  };
}

function makeMockWindow(sessionStorage = makeMemoryStorage()) {
  const listeners = new Map();
  return {
    sessionStorage,
    localStorage: makeMemoryStorage(),
    location: { origin: "https://my.softcloud.dev", href: "https://my.softcloud.dev/" },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      for (const fn of listeners.get(event.type) || []) {
        fn(event);
      }
    },
  };
}

function makeFakeDom(locale = "en") {
  class FakeClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || "").split(/\s+/).filter(Boolean));
    }
    add(...tokens) {
      for (const t of tokens) if (t) this._set.add(t);
    }
    remove(...tokens) {
      for (const t of tokens) this._set.delete(t);
    }
    toggle(token, force) {
      if (force === undefined) {
        if (this._set.has(token)) { this._set.delete(token); return false; }
        this._set.add(token); return true;
      }
      if (force) this._set.add(token);
      else this._set.delete(token);
      return Boolean(force);
    }
    contains(token) {
      return this._set.has(token);
    }
    toString() {
      return Array.from(this._set).join(" ");
    }
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.tagName = String(tagName).toUpperCase();
      this.ownerDocument = ownerDocument;
      this.children = [];
      this.parentElement = null;
      this.attributes = new Map();
      this._dataset = {};
      this.dataset = new Proxy(this._dataset, {
        set: (target, prop, value) => {
          target[prop] = String(value);
          const attr = "data-" + String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          this.attributes.set(attr, String(value));
          return true;
        },
        deleteProperty: (target, prop) => {
          delete target[prop];
          const attr = "data-" + String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          this.attributes.delete(attr);
          return true;
        },
      });
      this.style = {};
      this.classList = new FakeClassList(this);
      this._listeners = new Map();
      this._id = "";
      this._textContent = null;
      this.hidden = false;
      this.disabled = false;
      this.open = false;
      this.value = "";
      this.type = "";
      this.name = "";
      this.required = false;
      this.validity = { valid: true };
    }
    get id() { return this._id; }
    set id(v) { this._id = String(v); }
    get className() { return this.classList.toString(); }
    set className(v) { this.classList._syncFromString(v); }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentElement.children.length
        ? this.parentElement.children[idx + 1]
        : null;
    }
    get textContent() {
      if (this._textContent !== null) return this._textContent;
      return this.children.map((c) => c.textContent || c.nodeValue || "").join("");
    }
    set textContent(v) {
      this.children = [];
      this._textContent = String(v ?? "");
    }
    appendChild(child) {
      if (child.parentElement) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx >= 0) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = this;
      this.children.push(child);
      this._textContent = null;
      return child;
    }
    append(...nodes) {
      for (const n of nodes) this.appendChild(n);
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentElement) {
        const idx = newNode.parentElement.children.indexOf(newNode);
        if (idx >= 0) newNode.parentElement.children.splice(idx, 1);
      }
      const refIdx = this.children.indexOf(refNode);
      if (refIdx === -1) return this.appendChild(newNode);
      newNode.parentElement = this;
      this.children.splice(refIdx, 0, newNode);
      this._textContent = null;
      return newNode;
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentElement = null;
      this.children = [];
      this._textContent = null;
      for (const n of nodes) this.appendChild(n);
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    setAttribute(k, v) {
      const key = String(k);
      const val = String(v);
      this.attributes.set(key, val);
      if (key === "id") this._id = val;
      if (key === "class") this.className = val;
      if (key.startsWith("data-")) {
        const camel = key.slice(5).replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
        this.dataset[camel] = val;
      }
    }
    getAttribute(k) {
      if (k === "id") return this._id || null;
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) {
      if (k === "id") return Boolean(this._id);
      return this.attributes.has(k);
    }
    removeAttribute(k) {
      this.attributes.delete(k);
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    dispatchEvent(event) {
      event.target = event.target ?? this;
      event.preventDefault = event.preventDefault ?? (() => {});
      event.stopPropagation = event.stopPropagation ?? (() => {});
      for (const fn of this._listeners.get(event.type) || []) fn(event);
    }
    click() {
      this.dispatchEvent({ type: "click" });
    }
    focus() {
      this.ownerDocument.activeElement = this;
    }
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
      this.dispatchEvent({ type: "close" });
    }
    checkValidity() { return true; }
    reportValidity() { return true; }
    reset() {}
    matches(sel) {
      return matchesSimpleSelector(this, sel);
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSimpleSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelector(sel) {
      for (const part of String(sel).split(",")) {
        const hit = findFirst(this, part.trim());
        if (hit) return hit;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      for (const part of String(sel).split(",")) {
        collectAll(this, part.trim(), out);
      }
      return out;
    }
    getBoundingClientRect() {
      return { left: 100, right: 200, top: 0, bottom: 40, width: 100, height: 40 };
    }
  }

  function matchesSimpleSelector(el, sel) {
    if (!el || !sel || !el.tagName) return false;
    const s = sel.trim();
    if (s.startsWith("#")) return el.id === s.slice(1);
    if (s.startsWith(".")) return el.classList.contains(s.slice(1));
    if (s.startsWith("[") && s.endsWith("]")) {
      const inner = s.slice(1, -1);
      const eqIdx = inner.indexOf("=");
      if (eqIdx === -1) return el.hasAttribute(inner);
      const k = inner.slice(0, eqIdx).trim();
      const v = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      return el.getAttribute(k) === v;
    }
    return el.tagName.toLowerCase() === s.toLowerCase();
  }

  function findFirst(root, sel) {
    for (const child of root.children || []) {
      if (!child.tagName) continue;
      if (matchesSimpleSelector(child, sel)) return child;
      const nested = findFirst(child, sel);
      if (nested) return nested;
    }
    return null;
  }

  function collectAll(root, sel, out) {
    for (const child of root.children || []) {
      if (!child.tagName) continue;
      if (matchesSimpleSelector(child, sel) && !out.includes(child)) out.push(child);
      collectAll(child, sel, out);
    }
  }

  const doc = {
    activeElement: null,
    _listeners: new Map(),
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new FakeElement(tag, doc);
    },
    createTextNode(text) {
      return { nodeValue: String(text), get textContent() { return this.nodeValue; }, parentElement: null };
    },
    getElementById(id) {
      return findFirst(doc.documentElement, `#${id}`);
    },
    querySelector(sel) {
      for (const part of String(sel).split(",")) {
        const hit = findFirst(doc.documentElement, part.trim());
        if (hit) return hit;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      for (const part of String(sel).split(",")) {
        collectAll(doc.documentElement, part.trim(), out);
      }
      return out;
    },
    addEventListener(type, fn) {
      if (!doc._listeners.has(type)) doc._listeners.set(type, new Set());
      doc._listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      doc._listeners.get(type)?.delete(fn);
    },
  };

  doc.documentElement = new FakeElement("html", doc);
  doc.documentElement.setAttribute("lang", locale);
  doc.body = new FakeElement("body", doc);
  doc.documentElement.appendChild(doc.body);
  return doc;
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

test("createAuthClient exposes 4 explicit status states and non-secret sc-auth-ui-hint-v1 lifecycle", async () => {
  let clock = 1_700_000_000_000;
  const sessionStorage = makeMemoryStorage();
  const win = makeMockWindow(sessionStorage);
  let mode = "ok";

  const client = createAuthClient({
    enableBroadcast: false,
    win,
    now: () => clock,
    config: { apiBaseUrl: "https://api.softcloud.dev", realm: "softcloud.dev" },
    fetchImpl: async (url) => {
      if (url.endsWith("/v1/auth/login")) {
        return makeMockResponse(200, {
          authenticated: true,
          csrfToken: "csrf_secret_token",
          expiresAt: new Date(clock + 60 * 60 * 1000).toISOString(),
          user: { uid: "alice", displayName: "Alice Example", groups: ["ipausers"] },
        });
      }
      if (url.endsWith("/v1/auth/session")) {
        if (mode === "ok") {
          return makeMockResponse(200, {
            authenticated: true,
            csrfToken: "csrf_secret_2",
            expiresAt: new Date(clock + 60 * 60 * 1000).toISOString(),
            user: { uid: "alice", displayName: "Alice Example" },
          });
        }
        if (mode === "401") return makeMockResponse(401, { authenticated: false });
        if (mode === "500") return makeMockResponse(503, { message: "Upstream unavailable" });
        throw new Error("ECONNREFUSED");
      }
      if (url.endsWith("/v1/auth/logout")) {
        return makeMockResponse(200, { ok: true });
      }
      return makeMockResponse(200, { authenticated: false });
    },
  });

  // 1. Initial state is "unresolved" with no hint
  assert.equal(client.getState().status, "unresolved");
  assert.equal(client.getState().checked, false);
  assert.equal(client.getUiHint(), null);
  assert.equal(client.getUiHintPrincipal(), null);

  // 2. Login transitions to "authenticated" and writes strictly non-secret hint
  const afterLogin = await client.login({ username: "alice", password: "pw" });
  assert.equal(afterLogin.status, "authenticated");
  const rawHint = sessionStorage.getItem(AUTH_UI_HINT_STORAGE_KEY);
  assert.ok(rawHint);
  const parsedHint = JSON.parse(rawHint);
  assert.deepEqual(Object.keys(parsedHint).sort(), [
    "cachedAt",
    "displayName",
    "expiresAt",
    "principal",
    "status",
    "uid",
  ]);
  assert.equal(rawHint.includes("csrf_secret"), false);
  assert.equal(parsedHint.uid, "alice");
  assert.equal(parsedHint.principal, "alice@softcloud.dev");

  // 3. New client instance reads hint synchronously while status === "unresolved"
  const client2 = createAuthClient({
    enableBroadcast: false,
    win,
    now: () => clock,
    config: { apiBaseUrl: "https://api.softcloud.dev", realm: "softcloud.dev" },
    fetchImpl: async () => {
      if (mode === "500") return makeMockResponse(503, { message: "Down" });
      if (mode === "401") return makeMockResponse(401, { authenticated: false });
      return makeMockResponse(200, {
        authenticated: true,
        csrfToken: "csrf_secret_3",
        expiresAt: new Date(clock + 60 * 60 * 1000).toISOString(),
        user: { uid: "alice", displayName: "Alice Example" },
      });
    },
  });
  const unresolvedWithHint = client2.getState();
  assert.equal(unresolvedWithHint.status, "unresolved");
  assert.equal(unresolvedWithHint.authenticated, false);
  assert.equal(unresolvedWithHint.csrfToken, null);
  assert.equal(unresolvedWithHint.user, null);
  assert.equal(unresolvedWithHint.uiHint?.principal, "alice@softcloud.dev");
  assert.equal(client2.getUiHintPrincipal(), "alice@softcloud.dev");

  // 4. Network/5xx error transitions to "error" while preserving valid hint
  mode = "500";
  const errState = await client2.getSession({ force: true });
  assert.equal(errState.status, "error");
  assert.equal(errState.checked, true);
  assert.ok(errState.error instanceof AccountError);
  assert.equal(errState.uiHint?.uid, "alice");

  // 5. 401 response clears hint and transitions to "unauthenticated"
  mode = "401";
  const unauthState = await client2.getSession({ force: true });
  assert.equal(unauthState.status, "unauthenticated");
  assert.equal(unauthState.uiHint, null);
  assert.equal(sessionStorage.getItem(AUTH_UI_HINT_STORAGE_KEY), null);

  // 6. Logout clears hint immediately
  await client.logout();
  assert.equal(client.getState().status, "unauthenticated");
  assert.equal(client.getUiHint(), null);
  assert.equal(sessionStorage.getItem(AUTH_UI_HINT_STORAGE_KEY), null);
});

test("sc-auth-ui-hint-v1 respects 15-minute TTL, expiresAt boundary, and SecurityError", async () => {
  let clock = 1_700_000_000_000;
  const sessionStorage = makeMemoryStorage();
  const win = makeMockWindow(sessionStorage);

  // Seed hint with 20-minute expiresAt -> 15-minute TTL bounds it
  sessionStorage.setItem(
    AUTH_UI_HINT_STORAGE_KEY,
    JSON.stringify({
      status: "authenticated",
      uid: "alice",
      displayName: "Alice",
      principal: "alice@softcloud.dev",
      expiresAt: new Date(clock + 20 * 60 * 1000).toISOString(),
      cachedAt: clock,
    })
  );

  const client = createAuthClient({
    enableBroadcast: false,
    win,
    now: () => clock,
    fetchImpl: async () => makeMockResponse(200, { authenticated: false }),
  });
  assert.equal(client.getUiHintPrincipal(), "alice@softcloud.dev");

  clock += AUTH_UI_HINT_TTL_MS;
  assert.equal(client.getUiHint(), null);
  assert.equal(client.getState().uiHint, null);
  assert.equal(sessionStorage.getItem(AUTH_UI_HINT_STORAGE_KEY), null);

  // Seed hint with 2-minute expiresAt -> expiresAt bounds it earlier than 15-min TTL
  sessionStorage.setItem(
    AUTH_UI_HINT_STORAGE_KEY,
    JSON.stringify({
      status: "authenticated",
      uid: "alice",
      displayName: "Alice",
      principal: "alice@softcloud.dev",
      expiresAt: new Date(clock + 2 * 60 * 1000).toISOString(),
      cachedAt: clock,
    })
  );
  const clientExp = createAuthClient({
    enableBroadcast: false,
    win,
    now: () => clock,
    fetchImpl: async () => makeMockResponse(200, { authenticated: false }),
  });
  assert.equal(clientExp.getUiHint()?.uid, "alice");
  clock += 2 * 60 * 1000 + 1;
  assert.equal(clientExp.getUiHint(), null);
  assert.equal(sessionStorage.getItem(AUTH_UI_HINT_STORAGE_KEY), null);

  // SecurityError when accessing sessionStorage must not throw
  const restrictedWin = {
    get sessionStorage() {
      throw new DOMException("Blocked", "SecurityError");
    },
  };
  const safeClient = createAuthClient({
    enableBroadcast: false,
    win: restrictedWin,
    fetchImpl: async () =>
      makeMockResponse(200, {
        authenticated: true,
        csrfToken: "csrf_1",
        user: { uid: "alice", displayName: "Alice" },
      }),
  });
  assert.equal(safeClient.getState().status, "unresolved");
  assert.equal(safeClient.getUiHint(), null);
  const active = await safeClient.getSession();
  assert.equal(active.status, "authenticated");
});

test("cross-tab logout via BroadcastChannel and storage event clears sc-auth-ui-hint-v1", async () => {
  const clock = 1_700_000_000_000;
  const storageA = makeMemoryStorage();
  const winA = makeMockWindow(storageA);

  const channels = [];
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.listeners = new Set();
      channels.push(this);
    }
    addEventListener(type, fn) {
      if (type === "message") this.listeners.add(fn);
    }
    postMessage(data) {
      for (const ch of channels) {
        if (ch !== this && ch.name === this.name) {
          for (const fn of ch.listeners) fn({ data });
        }
      }
    }
    close() {
      this.listeners.clear();
    }
  }

  storageA.setItem(
    AUTH_UI_HINT_STORAGE_KEY,
    JSON.stringify({
      status: "authenticated",
      uid: "alice",
      displayName: "Alice",
      principal: "alice@softcloud.dev",
      expiresAt: new Date(clock + 600_000).toISOString(),
      cachedAt: clock,
    })
  );

  const clientA = createAuthClient({
    win: winA,
    now: () => clock,
    BroadcastChannelImpl: FakeBroadcastChannel,
    fetchImpl: async () => makeMockResponse(200, { authenticated: false }),
  });
  assert.equal(clientA.getUiHint()?.uid, "alice");

  const clientB = createAuthClient({
    win: makeMockWindow(makeMemoryStorage()),
    now: () => clock,
    BroadcastChannelImpl: FakeBroadcastChannel,
    fetchImpl: async () => makeMockResponse(200, { ok: true }),
  });
  await clientB.logout();

  assert.equal(clientA.getState().status, "unauthenticated");
  assert.equal(clientA.getUiHint(), null);
  assert.equal(storageA.getItem(AUTH_UI_HINT_STORAGE_KEY), null);

  // Also test storage event ping fallback when BroadcastChannel is absent
  const storageC = makeMemoryStorage();
  const winC = makeMockWindow(storageC);
  storageC.setItem(
    AUTH_UI_HINT_STORAGE_KEY,
    JSON.stringify({
      status: "authenticated",
      uid: "bob",
      displayName: "Bob",
      principal: "bob@softcloud.dev",
      expiresAt: new Date(clock + 600_000).toISOString(),
      cachedAt: clock,
    })
  );
  const clientC = createAuthClient({
    win: winC,
    now: () => clock,
    BroadcastChannelImpl: null,
    fetchImpl: async () => makeMockResponse(200, { authenticated: false }),
  });
  assert.equal(clientC.getUiHint()?.uid, "bob");
  winC.dispatchEvent({
    type: "storage",
    key: "softcloud-account-sync-ping",
    newValue: JSON.stringify({ type: "auth:logout", ts: clock }),
  });
  assert.equal(clientC.getState().status, "unauthenticated");
  assert.equal(clientC.getUiHint(), null);
  assert.equal(storageC.getItem(AUTH_UI_HINT_STORAGE_KEY), null);

  clientA.destroy();
  clientB.destroy();
  clientC.destroy();
});

test("account-menu adopts SSR host in-place and renders all 4 states without Sign-in flash", async () => {
  const clock = 1_700_000_000_000;

  // 1. ensureAccountMenuHost adopts SSR #softcloud-account-menu-root in-place
  {
    const doc = makeFakeDom("en");
    const topNav = doc.createElement("nav");
    topNav.className = "myst-top-nav-bar";
    const cluster = doc.createElement("div");
    const themeBtn = doc.createElement("button");
    themeBtn.className = "myst-theme-button";
    const ssrHost = doc.createElement("div");
    ssrHost.id = "softcloud-account-menu-root";
    ssrHost.setAttribute("data-sc-account-menu", "1");
    cluster.append(themeBtn, ssrHost);
    topNav.appendChild(cluster);
    doc.body.appendChild(topNav);

    const adopted = ensureAccountMenuHost(doc, "/docs");
    assert.equal(adopted, ssrHost);
    assert.equal(adopted.parentElement, cluster);
    assert.equal(themeBtn.nextSibling, adopted);
  }

  // 2. Unresolved without hint -> neutral placeholder (NEVER "Sign in"), then unauthenticated -> "Sign in"
  {
    const doc = makeFakeDom("en");
    const win = makeMockWindow(makeMemoryStorage());
    const host = doc.createElement("div");
    host.id = "softcloud-account-menu-root";
    doc.body.appendChild(host);

    let resolveSession;
    const authClient = createAuthClient({
      enableBroadcast: false,
      win,
      now: () => clock,
      fetchImpl: () =>
        new Promise((res) => {
          resolveSession = () => res(makeMockResponse(200, { authenticated: false }));
        }),
    });

    const mounted = await mountAccountMenu(host, { authClient, win });
    const unresolvedTrigger = host.querySelector("#sc-account-trigger");
    assert.ok(unresolvedTrigger);
    assert.equal(unresolvedTrigger.getAttribute("data-auth-state"), "unresolved");
    assert.equal(unresolvedTrigger.getAttribute("aria-busy"), "true");
    assert.equal(unresolvedTrigger.textContent.includes("Sign in"), false);

    resolveSession();
    await authClient.getSession();
    const unauthTrigger = host.querySelector("#sc-account-trigger");
    assert.equal(unauthTrigger.getAttribute("data-auth-state"), "unauthenticated");
    assert.ok(unauthTrigger.textContent.includes("Sign in"));
    mounted.destroy();
  }

  // 3. Unresolved WITH valid hint -> verifying chip, error WITH hint -> stale + retry in menu
  {
    const doc = makeFakeDom("en");
    const storage = makeMemoryStorage();
    storage.setItem(
      AUTH_UI_HINT_STORAGE_KEY,
      JSON.stringify({
        status: "authenticated",
        uid: "alice",
        displayName: "Alice Example",
        principal: "alice@softcloud.dev",
        expiresAt: new Date(clock + 600_000).toISOString(),
        cachedAt: clock,
      })
    );
    const win = makeMockWindow(storage);
    const host = doc.createElement("div");
    host.id = "softcloud-account-menu-root";
    doc.body.appendChild(host);

    let sessionCall = 0;
    let resolveFirst;
    const authClient = createAuthClient({
      enableBroadcast: false,
      win,
      now: () => clock,
      fetchImpl: () => {
        sessionCall += 1;
        if (sessionCall === 1) {
          return new Promise((res) => {
            resolveFirst = () => res(makeMockResponse(503, { message: "Temporary outage" }));
          });
        }
        return Promise.resolve(
          makeMockResponse(200, {
            authenticated: true,
            csrfToken: "csrf_recovered",
            expiresAt: new Date(clock + 600_000).toISOString(),
            user: { uid: "alice", displayName: "Alice Example" },
          })
        );
      },
    });

    const mounted = await mountAccountMenu(host, { authClient, win });
    const verifyingTrigger = host.querySelector("#sc-account-trigger");
    assert.equal(verifyingTrigger.getAttribute("data-auth-state"), "verifying");
    assert.equal(verifyingTrigger.getAttribute("aria-busy"), "true");
    assert.ok(verifyingTrigger.textContent.includes("alice"));
    assert.equal(verifyingTrigger.textContent.includes("Sign in"), false);

    resolveFirst();
    await authClient.getSession();
    const staleTrigger = host.querySelector("#sc-account-trigger");
    assert.equal(staleTrigger.getAttribute("data-auth-state"), "stale");
    assert.ok(staleTrigger.textContent.includes("alice"));
    assert.equal(staleTrigger.textContent.includes("Sign in"), false);

    const retryBtn = host.querySelector(".sc-acc-menu__item--retry");
    assert.ok(retryBtn);
    retryBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    const recoveredTrigger = host.querySelector("#sc-account-trigger");
    assert.equal(recoveredTrigger.getAttribute("data-auth-state"), "authenticated");
    assert.ok(recoveredTrigger.textContent.includes("alice"));
    mounted.destroy();
  }

  // 4. Error WITHOUT hint -> actionable "Sign in" / retry trigger with data-auth-state="error"
  {
    const doc = makeFakeDom("pl");
    const win = makeMockWindow(makeMemoryStorage());
    const host = doc.createElement("div");
    host.id = "softcloud-account-menu-root";
    doc.body.appendChild(host);

    let fail = true;
    const authClient = createAuthClient({
      enableBroadcast: false,
      win,
      now: () => clock,
      fetchImpl: async () => {
        if (fail) return makeMockResponse(502, { message: "Bad gateway" });
        return makeMockResponse(200, {
          authenticated: true,
          csrfToken: "csrf_ok",
          user: { uid: "alice", displayName: "Alice" },
        });
      },
    });

    const mounted = await mountAccountMenu(host, { authClient, win });
    await authClient.getSession();
    const errTrigger = host.querySelector("#sc-account-trigger");
    assert.equal(errTrigger.getAttribute("data-auth-state"), "error");
    assert.ok(errTrigger.textContent.includes("Zaloguj się"));

    // Clicking opens dialog with error alert and retry button
    errTrigger.click();
    const dialog = doc.getElementById("sc-auth-dialog");
    assert.equal(dialog.open, true);
    const retryInDialog = dialog.querySelector(".sc-auth-retry-btn");
    assert.ok(retryInDialog);
    fail = false;
    retryInDialog.click();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(dialog.open, false);
    assert.equal(host.querySelector("#sc-account-trigger").getAttribute("data-auth-state"), "authenticated");
    mounted.destroy();
  }
});

test("inflightSessionPromise resets and authEpoch discards stale getSession racing logout/remote-logout", async () => {
  const clock = 1_700_000_000_000;
  const sessionStorage = makeMemoryStorage();
  const win = makeMockWindow(sessionStorage);

  let sessionCalls = 0;
  let resolveSlowFirstSession;
  let nextResponse = makeMockResponse(200, { authenticated: false });

  const client = createAuthClient({
    win,
    now: () => clock,
    BroadcastChannelImpl: null,
    fetchImpl: async (url) => {
      if (url.endsWith("/v1/auth/logout")) {
        return makeMockResponse(200, { ok: true });
      }
      sessionCalls += 1;
      if (sessionCalls === 1) {
        return new Promise((res) => {
          resolveSlowFirstSession = () =>
            res(
              makeMockResponse(200, {
                authenticated: true,
                csrfToken: "csrf_stale",
                user: { uid: "alice", displayName: "Alice" },
              })
            );
        });
      }
      return nextResponse;
    },
  });

  // Start slow getSession(), then logout() before it resolves
  const slowPromise = client.getSession();
  await client.logout();
  assert.equal(client.getState().status, "unauthenticated");

  // Starting a new getSession() must issue a fresh request (call #2), NOT reuse slowPromise
  const freshPromise = client.getSession();
  assert.equal(sessionCalls, 2);
  const freshState = await freshPromise;
  assert.equal(freshState.status, "unauthenticated");

  // When the slow pre-logout getSession() finally resolves, authEpoch discards it
  resolveSlowFirstSession();
  const staleResult = await slowPromise;
  assert.equal(staleResult.status, "unauthenticated");
  assert.equal(client.getState().status, "unauthenticated");
  assert.equal(client.getUiHint(), null);

  // Also test remote-logout via storage event racing an in-flight getSession()
  sessionCalls = 0;
  let resolveSlowRemoteRace;
  const clientRemote = createAuthClient({
    win,
    now: () => clock,
    BroadcastChannelImpl: null,
    fetchImpl: async () => {
      sessionCalls += 1;
      if (sessionCalls === 1) {
        return new Promise((res) => {
          resolveSlowRemoteRace = () =>
            res(
              makeMockResponse(200, {
                authenticated: true,
                csrfToken: "csrf_stale_remote",
                user: { uid: "alice", displayName: "Alice" },
              })
            );
        });
      }
      return makeMockResponse(200, { authenticated: false });
    },
  });

  const remoteRacePromise = clientRemote.getSession();
  win.dispatchEvent({
    type: "storage",
    key: "softcloud-account-sync-ping",
    newValue: JSON.stringify({ type: "auth:logout", ts: clock }),
  });
  const secondRemoteCall = clientRemote.getSession();
  assert.equal(sessionCalls, 2);
  await secondRemoteCall;
  resolveSlowRemoteRace();
  await remoteRacePromise;
  assert.equal(clientRemote.getState().status, "unauthenticated");
  clientRemote.destroy();
  client.destroy();
});

test("validateHintObject rejects cachedAt: null, 0, NaN, and non-numbers even near epoch 0", async () => {
  const storage = makeMemoryStorage();
  const win = makeMockWindow(storage);

  for (const badCachedAt of [null, 0, -5, "1000", NaN]) {
    storage.setItem(
      AUTH_UI_HINT_STORAGE_KEY,
      JSON.stringify({
        status: "authenticated",
        uid: "alice",
        displayName: "Alice",
        principal: "alice@softcloud.dev",
        cachedAt: badCachedAt,
      })
    );
    const client = createAuthClient({
      enableBroadcast: false,
      win,
      now: () => 1000,
      fetchImpl: async () => makeMockResponse(200, { authenticated: false }),
    });
    assert.equal(client.getUiHint(), null, `should reject cachedAt=${String(badCachedAt)}`);
    assert.equal(client.getState().uiHint, null);
    assert.equal(storage.getItem(AUTH_UI_HINT_STORAGE_KEY), null);
  }
});

test("resolveCalendarHref preserves active locale when __SC_ROUTE_MANIFEST__ is absent", async () => {
  assert.equal(resolveCalendarHref("", makeFakeDom("en")), "/calendar/");
  assert.equal(resolveCalendarHref("", makeFakeDom("pl")), "/pl/calendar/");
  assert.equal(resolveCalendarHref("", makeFakeDom("de")), "/de/calendar/");
  assert.equal(resolveCalendarHref("/docs", makeFakeDom("pl")), "/docs/pl/calendar/");

  // Verify mounted dropdown menu on a Polish Overview page links to /pl/calendar/
  const doc = makeFakeDom("pl");
  const win = makeMockWindow(makeMemoryStorage());
  const host = doc.createElement("div");
  host.id = "softcloud-account-menu-root";
  doc.body.appendChild(host);
  const authClient = createAuthClient({
    enableBroadcast: false,
    win,
    fetchImpl: async () =>
      makeMockResponse(200, {
        authenticated: true,
        csrfToken: "csrf_pl",
        user: { uid: "alice", displayName: "Alice" },
      }),
  });
  const mounted = await mountAccountMenu(host, { authClient, win });
  await authClient.getSession();
  const dropdown = host.querySelector("#sc-account-dropdown");
  const calLink = dropdown?.querySelector("a");
  assert.ok(calLink);
  assert.equal(calLink.href, "/pl/calendar/");
  mounted.destroy();
});
