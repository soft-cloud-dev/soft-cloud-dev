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
