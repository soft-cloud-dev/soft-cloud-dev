/**
 * SoftCloud Per-Account Calendar Store & Delta Sync Engine
 *
 * Persists events, offline mutation outbox, and sync metadata strictly partitioned
 * by the authenticated FreeIPA principal (`uid@softcloud.dev`) in IndexedDB, with
 * an automatic in-memory fallback for environments without IndexedDB.
 */

import { getLocalTimeZone } from "./calendar-time.mjs";

const IDB_NAME = "softcloud-calendar-v1";
const IDB_VERSION = 1;
const STORE_ACCOUNTS = "accounts";
const BROADCAST_NAME = "softcloud-calendar-sync";

function randomId(prefix = "id") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function defaultAccountBucket() {
  return {
    events: {},
    outbox: [],
    conflicts: {},
    syncToken: null,
    lastSyncedAt: null,
    calendarName: "My SoftCloud Calendar",
    calendarTimezone: getLocalTimeZone(),
    icsFeedUrl: null,
  };
}

/**
 * Create an IndexedDB persistence adapter (falls back cleanly to memory).
 */
export function createStorageAdapter({ indexedDBImpl } = {}) {
  const idb = indexedDBImpl ?? (typeof indexedDB !== "undefined" ? indexedDB : null);
  const memoryBuckets = new Map();
  let dbPromise = null;

  function openDb() {
    if (!idb) return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        try {
          const req = idb.open(IDB_NAME, IDB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_ACCOUNTS)) {
              db.createObjectStore(STORE_ACCOUNTS);
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return dbPromise;
  }

  async function read(principal) {
    const db = await openDb();
    if (!db) {
      const mem = memoryBuckets.get(principal);
      return mem ? structuredClone(mem) : defaultAccountBucket();
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ACCOUNTS, "readonly");
        const req = tx.objectStore(STORE_ACCOUNTS).get(principal);
        req.onsuccess = () => {
          resolve(req.result ? { ...defaultAccountBucket(), ...req.result } : defaultAccountBucket());
        };
        req.onerror = () => resolve(defaultAccountBucket());
      } catch {
        resolve(defaultAccountBucket());
      }
    });
  }

  async function write(principal, bucket) {
    const clone = structuredClone(bucket);
    const db = await openDb();
    if (!db) {
      memoryBuckets.set(principal, clone);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ACCOUNTS, "readwrite");
        tx.objectStore(STORE_ACCOUNTS).put(clone, principal);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        memoryBuckets.set(principal, clone);
        resolve();
      }
    });
  }

  async function remove(principal) {
    memoryBuckets.delete(principal);
    const db = await openDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ACCOUNTS, "readwrite");
        tx.objectStore(STORE_ACCOUNTS).delete(principal);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async function clearAll() {
    memoryBuckets.clear();
    const db = await openDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ACCOUNTS, "readwrite");
        tx.objectStore(STORE_ACCOUNTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return { read, write, remove, clearAll };
}

/**
 * Normalize an event draft into the canonical CalendarEvent schema.
 * @param {object} draft
 * @param {object} [existing]
 */
export function normalizeEventDraft(draft, existing = null) {
  const nowIso = new Date().toISOString();
  const id = String(draft.id || existing?.id || randomId("evt")).trim();
  const uid = String(draft.uid || existing?.uid || `${id}@my.softcloud.dev`).trim();
  const title = String(draft.title || "").trim().slice(0, 200);
  const description = String(draft.description ?? existing?.description ?? "").slice(0, 4000);
  const location = String(draft.location ?? existing?.location ?? "").slice(0, 400);
  const allDay = Boolean(draft.allDay);
  const timeZone = String(draft.timeZone || existing?.timeZone || getLocalTimeZone()).trim();
  const validCategories = new Set(["work", "ops", "meeting", "personal"]);
  const rawCategory = String(draft.category || existing?.category || "work").toLowerCase();
  const category = validCategories.has(rawCategory) ? rawCategory : "work";

  return {
    id,
    uid,
    title,
    description,
    location,
    allDay,
    start: String(draft.start || existing?.start || nowIso),
    end: String(draft.end || existing?.end || draft.start || nowIso),
    timeZone,
    category,
    version: typeof draft.version === "number" ? draft.version : (existing?.version ?? 0),
    updatedAt: nowIso,
  };
}

/**
 * Create a per-account offline-first Calendar Store bound to an auth client.
 * @param {object} options
 * @param {object} options.authClient
 * @param {object} [options.storage]
 * @param {boolean} [options.enableBroadcast]
 */
export function createCalendarStore({
  authClient,
  storage = createStorageAdapter(),
  enableBroadcast = true,
  win = typeof window !== "undefined" ? window : null,
} = {}) {
  let principal = null;
  let principalSeq = 0;
  let bucket = defaultAccountBucket();
  let syncStatus = "idle"; // "idle" | "syncing" | "synced" | "offline" | "error"
  let syncError = null;
  let inflightSync = null;
  let pendingFollowUpSync = false;
  const listeners = new Set();

  let channel = null;
  if (enableBroadcast && typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(BROADCAST_NAME);
      channel.addEventListener("message", async (e) => {
        if (e?.data?.type === "calendar:updated" && e.data.principal === principal) {
          bucket = await storage.read(principal);
          emit();
        }
      });
    } catch {
      channel = null;
    }
  }

  function broadcastUpdate() {
    if (!enableBroadcast || !principal) return;
    try {
      channel?.postMessage({ type: "calendar:updated", principal, ts: Date.now() });
    } catch {
      // Ignore
    }
  }

  function getSnapshot() {
    const events = Object.values(bucket.events).sort((a, b) =>
      String(a.start).localeCompare(String(b.start))
    );
    const conflicts = Object.values(bucket.conflicts);
    return {
      principal,
      events,
      conflicts,
      pendingCount: bucket.outbox.length,
      syncToken: bucket.syncToken,
      lastSyncedAt: bucket.lastSyncedAt,
      calendarName: bucket.calendarName,
      calendarTimezone: bucket.calendarTimezone,
      icsFeedUrl: bucket.icsFeedUrl,
      syncStatus,
      syncError,
    };
  }

  function emit() {
    const snap = getSnapshot();
    for (const listener of listeners) {
      try {
        listener(snap);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function persist() {
    if (!principal) return;
    await storage.write(principal, bucket);
    broadcastUpdate();
  }

  async function setActivePrincipal(nextPrincipal, profileTimezone = null) {
    const cleanNext = nextPrincipal ? String(nextPrincipal).trim() : null;
    if (cleanNext === principal) return getSnapshot();
    const seq = ++principalSeq;
    principal = cleanNext;
    syncError = null;
    pendingFollowUpSync = false;
    if (!principal) {
      bucket = defaultAccountBucket();
      syncStatus = "idle";
      emit();
      return getSnapshot();
    }
    const loaded = await storage.read(cleanNext);
    if (principal !== cleanNext || principalSeq !== seq) {
      return getSnapshot();
    }
    bucket = loaded;
    if (profileTimezone && !bucket.syncToken) {
      bucket.calendarTimezone = profileTimezone;
    }
    syncStatus = bucket.outbox.length > 0 ? "offline" : (bucket.lastSyncedAt ? "synced" : "idle");
    emit();
    return getSnapshot();
  }

  async function clearAccountData(targetPrincipal = principal) {
    if (targetPrincipal) {
      await storage.remove(targetPrincipal);
    }
    if (!targetPrincipal || targetPrincipal === principal) {
      principalSeq += 1;
      principal = null;
      bucket = defaultAccountBucket();
      syncStatus = "idle";
      syncError = null;
      pendingFollowUpSync = false;
      emit();
    }
  }

  function countConflicts() {
    return Object.keys(bucket.conflicts).length;
  }

  function isAuthVerified() {
    if (!authClient || typeof authClient.getState !== "function") return true;
    const st = authClient.getState();
    return Boolean(st?.authenticated);
  }

  function compactOutbox(newMutation) {
    // Collapse multiple pending mutations for the same eventId while preserving baseVersion.
    const idx = bucket.outbox.findIndex((m) => m.eventId === newMutation.eventId);
    if (idx === -1) {
      bucket.outbox.push(newMutation);
      return;
    }
    const prev = bucket.outbox[idx];
    if (newMutation.op === "delete" && prev.op === "upsert" && prev.baseVersion === 0) {
      // Created and deleted locally before ever syncing — drop entirely.
      bucket.outbox.splice(idx, 1);
      return;
    }
    bucket.outbox[idx] = {
      ...newMutation,
      baseVersion: prev.baseVersion,
    };
  }

  async function upsertEvent(draft, { autoSync = true } = {}) {
    if (!principal || !isAuthVerified()) {
      throw new Error("Sign in with your FreeIPA account to modify calendar events.");
    }
    const existing = draft.id ? bucket.events[draft.id] : null;
    const baseVersion = existing?.version ?? 0;
    const event = normalizeEventDraft(draft, existing);
    bucket.events[event.id] = event;
    delete bucket.conflicts[event.id];
    compactOutbox({
      clientMutationId: randomId("mut"),
      op: "upsert",
      eventId: event.id,
      baseVersion,
      event,
      queuedAt: new Date().toISOString(),
    });
    if (inflightSync && autoSync && win?.navigator?.onLine !== false) {
      pendingFollowUpSync = true;
    }
    await persist();
    if (syncStatus !== "syncing") {
      syncStatus = win?.navigator?.onLine === false ? "offline" : "idle";
    }
    emit();
    if (autoSync && win?.navigator?.onLine !== false) {
      void syncNow();
    }
    return event;
  }

  async function deleteEvent(eventId, { autoSync = true } = {}) {
    if (!principal || !isAuthVerified()) {
      throw new Error("Sign in with your FreeIPA account to delete calendar events.");
    }
    const existing = bucket.events[eventId];
    const baseVersion = existing?.version ?? 0;
    delete bucket.events[eventId];
    delete bucket.conflicts[eventId];
    compactOutbox({
      clientMutationId: randomId("mut"),
      op: "delete",
      eventId,
      baseVersion,
      queuedAt: new Date().toISOString(),
    });
    if (inflightSync && autoSync && win?.navigator?.onLine !== false) {
      pendingFollowUpSync = true;
    }
    await persist();
    if (syncStatus !== "syncing") {
      syncStatus = win?.navigator?.onLine === false ? "offline" : "idle";
    }
    emit();
    if (autoSync && win?.navigator?.onLine !== false) {
      void syncNow();
    }
  }

  async function importEvents(drafts, { autoSync = true } = {}) {
    if (!principal || !isAuthVerified()) {
      throw new Error("Sign in with your FreeIPA account to import events.");
    }
    const imported = [];
    for (const draft of drafts || []) {
      const normalized = normalizeEventDraft(draft, null);
      bucket.events[normalized.id] = normalized;
      compactOutbox({
        clientMutationId: randomId("mut"),
        op: "upsert",
        eventId: normalized.id,
        baseVersion: 0,
        event: normalized,
        queuedAt: new Date().toISOString(),
      });
      imported.push(normalized);
    }
    if (imported.length > 0 && inflightSync && autoSync && win?.navigator?.onLine !== false) {
      pendingFollowUpSync = true;
    }
    await persist();
    if (imported.length > 0 && syncStatus !== "syncing") {
      syncStatus = win?.navigator?.onLine === false ? "offline" : "idle";
    }
    emit();
    if (autoSync && imported.length > 0 && win?.navigator?.onLine !== false) {
      void syncNow();
    }
    return imported;
  }

  async function resolveConflict(eventId, strategy) {
    if (!principal || !isAuthVerified()) {
      throw new Error("Sign in with your FreeIPA account to resolve calendar conflicts.");
    }
    const conflict = bucket.conflicts[eventId];
    if (!conflict) return;
    if (strategy === "accept-server") {
      if (conflict.serverEvent) {
        bucket.events[eventId] = conflict.serverEvent;
      } else {
        delete bucket.events[eventId];
      }
      bucket.outbox = bucket.outbox.filter((m) => m.eventId !== eventId);
      delete bucket.conflicts[eventId];
      if (syncStatus !== "syncing") {
        if (win?.navigator?.onLine === false || bucket.outbox.length > 0) {
          syncStatus = win?.navigator?.onLine === false ? "offline" : "idle";
        } else if (countConflicts() === 0) {
          syncStatus = bucket.lastSyncedAt ? "synced" : "idle";
        } else {
          syncStatus = "idle";
        }
      }
      await persist();
      emit();
      return;
    }
    if (strategy === "keep-local") {
      const serverVersion = conflict.serverEvent?.version ?? 0;
      const localEvent = bucket.events[eventId];
      if (localEvent) {
        localEvent.version = serverVersion;
        compactOutbox({
          clientMutationId: randomId("mut"),
          op: "upsert",
          eventId,
          baseVersion: serverVersion,
          event: localEvent,
          queuedAt: new Date().toISOString(),
        });
      } else {
        compactOutbox({
          clientMutationId: randomId("mut"),
          op: "delete",
          eventId,
          baseVersion: serverVersion,
          queuedAt: new Date().toISOString(),
        });
      }
      delete bucket.conflicts[eventId];
      await persist();
      if (win?.navigator?.onLine === false) {
        syncStatus = "offline";
        emit();
        return;
      }
      if (syncStatus !== "syncing") {
        syncStatus = "idle";
      }
      emit();
      await syncNow();
    }
  }

  function applyRemoteChanges(changes = [], deletedIds = []) {
    for (const delId of deletedIds) {
      const hasPending = bucket.outbox.some((m) => m.eventId === delId);
      if (!hasPending && !bucket.conflicts[delId]) {
        delete bucket.events[delId];
      }
    }
    for (const remoteEvt of changes) {
      if (!remoteEvt || !remoteEvt.id) continue;
      const hasPending = bucket.outbox.some((m) => m.eventId === remoteEvt.id);
      if (!hasPending && !bucket.conflicts[remoteEvt.id]) {
        bucket.events[remoteEvt.id] = remoteEvt;
      }
    }
  }

  async function syncNow() {
    if (!principal || !authClient || !isAuthVerified()) return getSnapshot();
    if (inflightSync) {
      pendingFollowUpSync = true;
      await inflightSync;
      if (inflightSync) return inflightSync;
      if (pendingFollowUpSync && principal && isAuthVerified() && win?.navigator?.onLine !== false) {
        return syncNow();
      }
      return getSnapshot();
    }
    if (win?.navigator?.onLine === false) {
      syncStatus = "offline";
      syncError = null;
      emit();
      return getSnapshot();
    }

    pendingFollowUpSync = false;
    const activePrincipal = principal;
    const activeSeq = principalSeq;
    inflightSync = (async () => {
      syncStatus = "syncing";
      syncError = null;
      emit();

      try {
        const mutationsToSend = bucket.outbox.map((m) => ({
          clientMutationId: m.clientMutationId,
          op: m.op,
          eventId: m.eventId,
          baseVersion: m.baseVersion,
          ...(m.event ? { event: m.event } : {}),
        }));

        if (mutationsToSend.length > 0) {
          const { resp, data } = await authClient.requestJson("/v1/calendar/sync", {
            method: "POST",
            csrf: true,
            body: {
              syncToken: bucket.syncToken,
              mutations: mutationsToSend,
            },
          });

          if (principal !== activePrincipal || principalSeq !== activeSeq) return getSnapshot();
          if (resp.status === 401) {
            authClient.notifySessionExpired();
            return getSnapshot();
          }
          if (!resp.ok || !data) {
            syncStatus = "error";
            syncError = data?.message || `Sync failed (HTTP ${resp.status}).`;
            emit();
            return getSnapshot();
          }

          const appliedIds = new Set();
          for (const app of data.applied || []) {
            appliedIds.add(app.clientMutationId);
            const queuedNewer = bucket.outbox.find(
              (m) => m.eventId === app.eventId && m.clientMutationId !== app.clientMutationId
            );
            if (queuedNewer && typeof app.version === "number") {
              queuedNewer.baseVersion = app.version;
              if (queuedNewer.event) {
                queuedNewer.event = { ...queuedNewer.event, version: app.version };
              }
            } else if (bucket.events[app.eventId] && typeof app.version === "number") {
              bucket.events[app.eventId] = {
                ...bucket.events[app.eventId],
                version: app.version,
              };
            }
          }

          const conflictIds = new Set();
          for (const conf of data.conflicts || []) {
            conflictIds.add(conf.clientMutationId);
            bucket.conflicts[conf.eventId] = {
              eventId: conf.eventId,
              clientMutationId: conf.clientMutationId,
              localEvent: bucket.events[conf.eventId] || null,
              serverEvent: conf.serverEvent || null,
            };
          }

          bucket.outbox = bucket.outbox.filter(
            (m) => !appliedIds.has(m.clientMutationId) && !conflictIds.has(m.clientMutationId)
          );
          applyRemoteChanges(data.changes || [], data.deletedIds || []);
          if (data.syncToken) bucket.syncToken = String(data.syncToken);
          bucket.lastSyncedAt = String(data.serverTime || new Date().toISOString());
          if (data.calendar?.name) bucket.calendarName = String(data.calendar.name);
          if (data.calendar?.timezone) bucket.calendarTimezone = String(data.calendar.timezone);
          if (data.calendar?.icsFeedUrl) bucket.icsFeedUrl = String(data.calendar.icsFeedUrl);
          if (bucket.outbox.length === 0 && countConflicts() === 0 && !pendingFollowUpSync) {
            syncStatus = "synced";
          } else if (win?.navigator?.onLine === false) {
            syncStatus = "offline";
          } else if (pendingFollowUpSync) {
            syncStatus = "syncing";
          } else {
            syncStatus = "idle";
          }
          syncError = null;
          await persist();
          emit();
          return getSnapshot();
        }

        // Pull-only delta sync
        const query = new URLSearchParams();
        if (bucket.syncToken) query.set("since", bucket.syncToken);
        const path = `/v1/calendar/events${query.toString() ? `?${query.toString()}` : ""}`;
        const { resp, data } = await authClient.requestJson(path, { method: "GET" });

        if (principal !== activePrincipal || principalSeq !== activeSeq) return getSnapshot();
        if (resp.status === 401) {
          authClient.notifySessionExpired();
          return getSnapshot();
        }
        if (!resp.ok || !data) {
          syncStatus = "error";
          syncError = data?.message || `Sync failed (HTTP ${resp.status}).`;
          emit();
          return getSnapshot();
        }

        applyRemoteChanges(data.events || [], data.deletedIds || []);
        if (data.syncToken) bucket.syncToken = String(data.syncToken);
        bucket.lastSyncedAt = String(data.serverTime || new Date().toISOString());
        if (data.calendar?.name) bucket.calendarName = String(data.calendar.name);
        if (data.calendar?.timezone) bucket.calendarTimezone = String(data.calendar.timezone);
        if (data.calendar?.icsFeedUrl) bucket.icsFeedUrl = String(data.calendar.icsFeedUrl);
        if (bucket.outbox.length === 0 && countConflicts() === 0 && !pendingFollowUpSync) {
          syncStatus = "synced";
        } else if (win?.navigator?.onLine === false) {
          syncStatus = "offline";
        } else if (pendingFollowUpSync) {
          syncStatus = "syncing";
        } else {
          syncStatus = "idle";
        }
        syncError = null;
        await persist();
        emit();
        return getSnapshot();
      } catch (err) {
        if (principal !== activePrincipal || principalSeq !== activeSeq) return getSnapshot();
        syncStatus = win?.navigator?.onLine === false ? "offline" : "error";
        syncError = err?.message || "Unable to reach calendar sync server.";
        emit();
        return getSnapshot();
      } finally {
        inflightSync = null;
      }
    })();

    return inflightSync;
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
  }

  return {
    getSnapshot,
    subscribe,
    setActivePrincipal,
    clearAccountData,
    upsertEvent,
    deleteEvent,
    importEvents,
    resolveConflict,
    syncNow,
    destroy,
  };
}
