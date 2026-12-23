import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAuthClient } from "../../widgets/auth-client.mjs";
import { createCalendarStore, createStorageAdapter } from "../../widgets/calendar-store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

function makeJsonResp(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

test("calendar-store queues offline edits, syncs delta, detects conflicts, and purges on logout", async () => {
  let serverEvents = {
    evt_1: {
      id: "evt_1",
      uid: "evt_1@my.softcloud.dev",
      title: "Initial",
      description: "",
      location: "",
      allDay: false,
      start: "2026-12-23T10:00:00Z",
      end: "2026-12-23T11:00:00Z",
      timeZone: "UTC",
      category: "work",
      version: 1,
      updatedAt: "2026-12-23T00:00:00Z",
    },
  };
  let online = true;
  let forceConflict = false;
  let rev = 1;

  const mockWin = { navigator: { get onLine() { return online; } } };
  const authClient = createAuthClient({
    enableBroadcast: false,
    config: { apiBaseUrl: "https://api.softcloud.dev" },
    fetchImpl: async (url, init) => {
      if (url.endsWith("/v1/auth/login")) {
        return makeJsonResp(200, {
          authenticated: true,
          csrfToken: "csrf_1",
          user: { uid: "alice", principal: "alice@softcloud.dev", displayName: "Alice" },
        });
      }
      if (url.includes("/v1/calendar/events")) {
        return makeJsonResp(200, {
          events: Object.values(serverEvents),
          deletedIds: [],
          syncToken: `rev_${rev}`,
          serverTime: "2026-12-23T01:00:00Z",
        });
      }
      if (url.endsWith("/v1/calendar/sync")) {
        const body = JSON.parse(init.body);
        const applied = [];
        const conflicts = [];
        for (const m of body.mutations) {
          if (forceConflict) {
            conflicts.push({
              clientMutationId: m.clientMutationId,
              eventId: m.eventId,
              serverEvent: { ...serverEvents[m.eventId], title: "Server Edit", version: 2 },
            });
            serverEvents[m.eventId] = { ...serverEvents[m.eventId], title: "Server Edit", version: 2 };
            continue;
          }
          rev += 1;
          if (m.op === "delete") {
            delete serverEvents[m.eventId];
            applied.push({ clientMutationId: m.clientMutationId, eventId: m.eventId, version: m.baseVersion + 1 });
          } else {
            const nextVer = (serverEvents[m.eventId]?.version || 0) + 1;
            serverEvents[m.eventId] = { ...m.event, version: nextVer };
            applied.push({ clientMutationId: m.clientMutationId, eventId: m.eventId, version: nextVer });
          }
        }
        return makeJsonResp(200, {
          applied,
          conflicts,
          changes: [],
          deletedIds: [],
          syncToken: `rev_${rev}`,
          serverTime: "2026-12-23T01:05:00Z",
        });
      }
      return makeJsonResp(200, { ok: true });
    },
  });

  await authClient.login({ username: "alice", password: "pw" });
  const storage = createStorageAdapter({ indexedDBImpl: null });
  const store = createCalendarStore({ authClient, storage, enableBroadcast: false, win: mockWin });

  await store.setActivePrincipal("alice@softcloud.dev");
  await store.syncNow();
  assert.equal(store.getSnapshot().events.length, 1);
  assert.equal(store.getSnapshot().syncStatus, "synced");

  // Offline create
  online = false;
  await store.upsertEvent({
    id: "evt_offline",
    title: "Offline Note",
    start: "2026-12-24T09:00:00Z",
    end: "2026-12-24T10:00:00Z",
    timeZone: "UTC",
    category: "ops",
  });
  assert.equal(store.getSnapshot().pendingCount, 1);
  assert.equal(store.getSnapshot().syncStatus, "offline");

  // Reconnect & sync
  online = true;
  await store.syncNow();
  assert.equal(store.getSnapshot().pendingCount, 0);
  assert.equal(store.getSnapshot().events.length, 2);
  assert.equal(serverEvents.evt_offline.title, "Offline Note");

  // Conflict detection & resolution (accept server)
  forceConflict = true;
  await store.upsertEvent(
    { id: "evt_1", title: "Local Edit", start: "2026-12-23T10:00:00Z", end: "2026-12-23T11:00:00Z", timeZone: "UTC" },
    { autoSync: false }
  );
  await store.syncNow();
  assert.equal(store.getSnapshot().conflicts.length, 1);
  await store.resolveConflict("evt_1", "accept-server");
  assert.equal(store.getSnapshot().conflicts.length, 0);
  assert.equal(store.getSnapshot().events.find((e) => e.id === "evt_1").title, "Server Edit");

  // Purge on account logout
  await store.clearAccountData("alice@softcloud.dev");
  assert.equal(store.getSnapshot().events.length, 0);
  assert.equal(store.getSnapshot().principal, null);
  const reloaded = await storage.read("alice@softcloud.dev");
  assert.equal(Object.keys(reloaded.events).length, 0);
});

test("calendar-store loads cached principal events while auth is unresolved, gates mutations, and preserves events on sync error", async () => {
  const storage = createStorageAdapter({ indexedDBImpl: null });
  await storage.write("alice@softcloud.dev", {
    events: {
      evt_cached: {
        id: "evt_cached",
        uid: "evt_cached@my.softcloud.dev",
        title: "Cached Standup",
        description: "",
        location: "Room 1",
        allDay: false,
        start: "2026-12-23T09:00:00Z",
        end: "2026-12-23T09:30:00Z",
        timeZone: "UTC",
        category: "meeting",
        version: 3,
        updatedAt: "2026-12-23T08:00:00Z",
      },
    },
    outbox: [],
    conflicts: {},
    syncToken: "rev_3",
    lastSyncedAt: "2026-12-23T08:05:00Z",
    calendarName: "My SoftCloud Calendar",
    calendarTimezone: "UTC",
    icsFeedUrl: null,
  });

  let syncCalls = 0;
  let shouldFailSync = false;
  const authClient = createAuthClient({
    enableBroadcast: false,
    config: { apiBaseUrl: "https://api.softcloud.dev" },
    fetchImpl: async (url) => {
      if (url.endsWith("/v1/auth/session")) {
        return makeJsonResp(200, {
          authenticated: true,
          csrfToken: "csrf_verified",
          user: { uid: "alice", principal: "alice@softcloud.dev", displayName: "Alice" },
        });
      }
      if (url.includes("/v1/calendar/events")) {
        syncCalls += 1;
        if (shouldFailSync) {
          return makeJsonResp(503, { message: "Temporary maintenance" });
        }
        return makeJsonResp(200, {
          events: [],
          deletedIds: [],
          syncToken: "rev_4",
          serverTime: "2026-12-23T08:10:00Z",
        });
      }
      return makeJsonResp(200, { ok: true });
    },
  });

  const store = createCalendarStore({
    authClient,
    storage,
    enableBroadcast: false,
    win: { navigator: { onLine: true } },
  });

  // While auth is unresolved (checked === false), cached events can be loaded via principal hint
  assert.equal(authClient.getState().checked, false);
  const initialSnap = await store.setActivePrincipal("alice@softcloud.dev");
  assert.equal(initialSnap.events.length, 1);
  assert.equal(initialSnap.events[0].title, "Cached Standup");

  // Mutations and network sync remain gated until server session verification succeeds
  await store.syncNow();
  assert.equal(syncCalls, 0);
  await assert.rejects(() =>
    store.upsertEvent({
      title: "Should be blocked",
      start: "2026-12-23T11:00:00Z",
      end: "2026-12-23T12:00:00Z",
      timeZone: "UTC",
    })
  );
  await assert.rejects(() => store.deleteEvent("evt_cached"));
  assert.equal(store.getSnapshot().events.length, 1);

  // Verify session completes -> sync proceeds and cached snapshot remains intact
  await authClient.getSession();
  assert.equal(authClient.getState().authenticated, true);
  await store.setActivePrincipal("alice@softcloud.dev"); // idempotent re-call
  assert.equal(store.getSnapshot().events.length, 1);

  // Background sync failure preserves previously loaded events and lastSyncedAt
  shouldFailSync = true;
  const errSnap = await store.syncNow();
  assert.equal(syncCalls, 1);
  assert.equal(errSnap.syncStatus, "error");
  assert.equal(errSnap.events.length, 1);
  assert.equal(errSnap.events[0].title, "Cached Standup");
  assert.equal(errSnap.lastSyncedAt, "2026-12-23T08:05:00Z");
});

test("calendar-app and calendar.css preserve security, container-query, zero-reflow, and editor invariants", () => {
  const appSrc = fs.readFileSync(path.join(repoRoot, "widgets/calendar-app.mjs"), "utf8");
  const cssSrc = fs.readFileSync(path.join(repoRoot, "assets/static/calendar.css"), "utf8");

  assert.equal(appSrc.includes("innerHTML"), false);
  assert.equal(appSrc.includes("data:"), false);
  assert.equal(cssSrc.includes("data:"), false);

  assert.match(cssSrc, /container-type:\s*inline-size/);
  assert.match(cssSrc, /container-name:\s*calendar/);
  assert.match(cssSrc, /@container\s+calendar\s+\(min-width:\s*900px\)/);
  assert.match(cssSrc, /\.sc-cal-status-bar\s*\{[^}]*display:\s*flex;/s);
  assert.match(cssSrc, /\.sc-cal-diagnostics/);
  assert.match(cssSrc, /\.sc-cal-dialog\[open\]\s*\{[^}]*display:\s*flex;/s);
  assert.match(appSrc, /sc-auth-ui-hint-v1/);
  assert.match(appSrc, /sc-cal-diagnostics/);
  assert.match(appSrc, /visualViewport/);
  assert.match(appSrc, /marginTop/);
  assert.match(appSrc, /editorDialog\?\.open/);
  assert.match(appSrc, /Number\.isFinite\(raw\.cachedAt\)\s*\|\|\s*raw\.cachedAt\s*<=\s*0/);
});
