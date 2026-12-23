import test from "node:test";
import assert from "node:assert/strict";
import { createAuthClient } from "../../widgets/auth-client.mjs";
import { createCalendarStore, createStorageAdapter } from "../../widgets/calendar-store.mjs";

function makeJsonResp(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

test("regression: setActivePrincipal must discard stale async storage reads after principal changes to null", async () => {
  const backing = new Map();
  backing.set("alice@softcloud.dev", {
    events: {
      evt_cached: {
        id: "evt_cached",
        uid: "evt_cached@my.softcloud.dev",
        title: "Cached Private Event",
        description: "",
        location: "",
        allDay: false,
        start: "2026-12-23T09:00:00Z",
        end: "2026-12-23T10:00:00Z",
        timeZone: "UTC",
        category: "work",
        version: 1,
        updatedAt: "2026-12-23T08:00:00Z",
      },
    },
    outbox: [],
    conflicts: {},
    syncToken: "rev_1",
    lastSyncedAt: "2026-12-23T08:00:00Z",
    calendarName: "My SoftCloud Calendar",
    calendarTimezone: "UTC",
    icsFeedUrl: null,
  });

  const asyncStorage = {
    async read(principal) {
      await delay(30);
      return backing.has(principal)
        ? structuredClone(backing.get(principal))
        : {
            events: {},
            outbox: [],
            conflicts: {},
            syncToken: null,
            lastSyncedAt: null,
            calendarName: "My SoftCloud Calendar",
            calendarTimezone: "UTC",
            icsFeedUrl: null,
          };
    },
    async write(principal, bucket) {
      backing.set(principal, structuredClone(bucket));
    },
    async remove(principal) {
      backing.delete(principal);
    },
    async clearAll() {
      backing.clear();
    },
  };

  const authClient = createAuthClient({
    enableBroadcast: false,
    config: { apiBaseUrl: "https://api.softcloud.dev" },
    fetchImpl: async () => makeJsonResp(401, { authenticated: false }),
  });

  const store = createCalendarStore({
    authClient,
    storage: asyncStorage,
    enableBroadcast: false,
    win: { navigator: { onLine: true } },
  });

  const pendingLoad = store.setActivePrincipal("alice@softcloud.dev");
  await delay(5);
  await store.setActivePrincipal(null);
  await pendingLoad;

  const snap = store.getSnapshot();
  assert.equal(snap.principal, null);
  assert.equal(snap.events.length, 0);
});

test("regression: saving an event while syncNow is in flight must not report synced with pending outbox mutations", async () => {
  let releasePull;
  let pushedCount = 0;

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
        await new Promise((r) => {
          releasePull = r;
        });
        return makeJsonResp(200, {
          events: [],
          deletedIds: [],
          syncToken: "rev_2",
          serverTime: "2026-12-23T12:00:00Z",
        });
      }
      if (url.endsWith("/v1/calendar/sync")) {
        const body = JSON.parse(init.body);
        pushedCount += body.mutations.length;
        return makeJsonResp(200, {
          applied: body.mutations.map((m) => ({
            clientMutationId: m.clientMutationId,
            eventId: m.eventId,
            version: 1,
          })),
          conflicts: [],
          changes: [],
          deletedIds: [],
          syncToken: "rev_3",
          serverTime: "2026-12-23T12:01:00Z",
        });
      }
      return makeJsonResp(200, { ok: true });
    },
  });

  await authClient.login({ username: "alice", password: "pw" });
  const storage = createStorageAdapter({ indexedDBImpl: null });
  const store = createCalendarStore({
    authClient,
    storage,
    enableBroadcast: false,
    win: { navigator: { onLine: true } },
  });
  await store.setActivePrincipal("alice@softcloud.dev");

  const inflight = store.syncNow();
  await store.upsertEvent({
    id: "evt_concurrent",
    title: "Saved during sync",
    start: "2026-12-23T14:00:00Z",
    end: "2026-12-23T15:00:00Z",
    timeZone: "UTC",
  });

  releasePull();
  await inflight;
  await delay(20);

  const snap = store.getSnapshot();
  assert.ok(
    snap.pendingCount === 0 && snap.syncStatus === "synced" && pushedCount === 1,
    `Expected queued mutation to sync cleanly (pendingCount=${snap.pendingCount}, syncStatus=${snap.syncStatus}, pushedCount=${pushedCount})`
  );
});

test("regression: resolveConflict keep-local while offline must not leave syncStatus as synced", async () => {
  let online = true;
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
      if (url.endsWith("/v1/calendar/sync")) {
        const body = JSON.parse(init.body);
        return makeJsonResp(200, {
          applied: [],
          conflicts: body.mutations.map((m) => ({
            clientMutationId: m.clientMutationId,
            eventId: m.eventId,
            serverEvent: {
              id: m.eventId,
              title: "Server Version",
              start: "2026-12-23T10:00:00Z",
              end: "2026-12-23T11:00:00Z",
              timeZone: "UTC",
              version: 2,
            },
          })),
          changes: [],
          deletedIds: [],
          syncToken: "rev_2",
          serverTime: "2026-12-23T12:00:00Z",
        });
      }
      return makeJsonResp(200, { ok: true });
    },
  });

  await authClient.login({ username: "alice", password: "pw" });
  const storage = createStorageAdapter({ indexedDBImpl: null });
  const store = createCalendarStore({
    authClient,
    storage,
    enableBroadcast: false,
    win: {
      navigator: {
        get onLine() {
          return online;
        },
      },
    },
  });
  await store.setActivePrincipal("alice@softcloud.dev");

  await store.upsertEvent(
    {
      id: "evt_conf",
      title: "Local Edit",
      start: "2026-12-23T10:00:00Z",
      end: "2026-12-23T11:00:00Z",
      timeZone: "UTC",
    },
    { autoSync: false }
  );
  await store.syncNow();
  assert.equal(store.getSnapshot().conflicts.length, 1);

  online = false;
  await store.resolveConflict("evt_conf", "keep-local");
  const snap = store.getSnapshot();
  assert.equal(snap.conflicts.length, 0);
  assert.equal(snap.pendingCount, 1);
  assert.equal(snap.syncStatus, "offline");
});
