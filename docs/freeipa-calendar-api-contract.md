# FreeIPA Auth BFF & Calendar Sync API Contract

This document defines the HTTP API contract consumed by the static `my.softcloud.dev` frontend (`widgets/auth-client.mjs`, `widgets/account-menu.mjs`, `widgets/calendar-store.mjs`, `widgets/calendar-app.mjs`).

This repository includes a ready-to-deploy **Cloudflare Worker + D1 BFF** under [`workers/ipa-calendar-api/`](../workers/ipa-calendar-api/README.md) that authenticates against `https://ipa.softcloud.dev/ipa/session/login_password` and `https://ipa.softcloud.dev/ipa/session/json`, stores hashed sessions in D1, and syncs per-user calendar events at `https://api.softcloud.dev`.

## Runtime Configuration

The frontend resolves its configuration in order of precedence:

1. `window.__SC_ACCOUNT_CONFIG__` (runtime override, highest priority)
2. `<meta name="sc-api-base" content="...">` / `<meta name="sc-auth-mode" content="...">` (injected at build time when `SOFTCLOUD_API_BASE_URL` or `SOFTCLOUD_AUTH_MODE` is set)
3. `/static/softcloud-account-config.json` (checked-in defaults)

```json
{
  "apiBaseUrl": "https://api.softcloud.dev",
  "realm": "softcloud.dev",
  "authMode": "bff-credentials",
  "freeipaPortalUrl": "https://ipa.softcloud.dev/ipa/ui",
  "syncIntervalMs": 60000
}
```

Valid `authMode` values: `"bff-credentials"`, `"oidc-redirect"`, `"both"`.

## CORS, Cookie & CSRF Requirements

- `Access-Control-Allow-Origin`: exact requesting origin (e.g. `https://my.softcloud.dev`), **never** `*`.
- `Access-Control-Allow-Credentials`: `true`.
- `Access-Control-Allow-Headers`: `Content-Type, X-CSRF-Token`.
- `Access-Control-Allow-Methods`: `GET, POST, PUT, DELETE, OPTIONS`.
- Session cookie: `HttpOnly; Secure; SameSite=Lax; Domain=.softcloud.dev; Path=/` (use `SameSite=None; Secure` only if API and site do not share the same eTLD+1).
- Every mutating endpoint (`POST`, `PUT`, `DELETE`) except `/v1/auth/login` must verify both `Origin` and `X-CSRF-Token`.

## Authentication Endpoints (`/v1/auth/*`)

### `GET /v1/auth/session`
Returns the current authenticated FreeIPA session or `{ "authenticated": false }`.

```json
{
  "authenticated": true,
  "csrfToken": "csrf_...",
  "expiresAt": "2026-12-24T01:44:00Z",
  "user": {
    "uid": "alice",
    "principal": "alice@softcloud.dev",
    "displayName": "Alice Example",
    "email": "alice@softcloud.dev",
    "groups": ["ipausers"],
    "timezone": "Europe/Warsaw"
  }
}
```

### `POST /v1/auth/login`
Request body: `{ "username": "alice", "password": "...", "otp": "123456" }` (`otp` optional).
- `200 OK`: sets `HttpOnly` session cookie and returns the same JSON shape as `GET /v1/auth/session`.
- `401 Unauthorized`: `{ "code": "INVALID_CREDENTIALS" | "OTP_REQUIRED", "message": "..." }`.
- `423 Locked`: `{ "code": "PASSWORD_EXPIRED", "message": "...", "resetUrl": "https://ipa.softcloud.dev/ipa/ui" }`.
- `429 Too Many Requests`: `{ "code": "RATE_LIMITED", "retryAfterSeconds": 60 }`.

### `POST /v1/auth/logout`
Requires session cookie + `X-CSRF-Token`. Revokes session server-side, clears cookie, and returns `{ "ok": true }`.

### `GET /v1/auth/oidc/start?return_to=<same-origin-url>`
Used when `authMode` is `"oidc-redirect"` or `"both"`. Redirects (`302`) to the FreeIPA-backed OIDC provider. Must validate `return_to` strictly against an allowlist of origins.

## Calendar Sync Endpoints (`/v1/calendar/*`)

All endpoints require a valid session cookie and scope data strictly to the session's FreeIPA `principal`.

### `GET /v1/calendar/events?since=<syncToken>`
Returns all events (when `since` is omitted) or delta changes + tombstones since `syncToken`.

```json
{
  "calendar": {
    "id": "primary",
    "name": "Alice — SoftCloud",
    "timezone": "Europe/Warsaw"
  },
  "events": [],
  "deletedIds": [],
  "syncToken": "rev_12",
  "serverTime": "2026-12-23T01:44:00Z"
}
```

### `POST /v1/calendar/sync`
Requires `X-CSRF-Token`. Atomically applies offline outbox mutations with optimistic concurrency (`baseVersion`) and returns remote deltas.

Request:
```json
{
  "syncToken": "rev_12",
  "mutations": [
    {
      "clientMutationId": "mut_...",
      "op": "upsert",
      "eventId": "evt_...",
      "baseVersion": 1,
      "event": {
        "id": "evt_...",
        "uid": "evt_...@my.softcloud.dev",
        "title": "FreeIPA Certificate Rotation",
        "description": "Rotate Dogtag CA and verify replica sync.",
        "location": "lab-dc1",
        "allDay": false,
        "start": "2026-12-23T14:00:00+01:00",
        "end": "2026-12-23T15:00:00+01:00",
        "timeZone": "Europe/Warsaw",
        "category": "ops",
        "version": 1,
        "updatedAt": "2026-12-23T01:40:00Z"
      }
    }
  ]
}
```

Response (`200 OK`):
```json
{
  "applied": [{ "clientMutationId": "mut_...", "eventId": "evt_...", "version": 2 }],
  "conflicts": [],
  "changes": [],
  "deletedIds": [],
  "syncToken": "rev_13",
  "serverTime": "2026-12-23T01:45:00Z"
}
```

When a mutation's `baseVersion` does not match the server's current version, return an entry in `conflicts`:
`{ "clientMutationId": "...", "eventId": "...", "serverEvent": { ... } }` (or `null` if deleted on server).

## Suggested Cloudflare D1 Schema

```sql
CREATE TABLE IF NOT EXISTS calendar_events (
  principal   TEXT    NOT NULL,
  event_id    TEXT    NOT NULL,
  uid         TEXT    NOT NULL,
  title       TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  location    TEXT    NOT NULL DEFAULT '',
  all_day     INTEGER NOT NULL DEFAULT 0,
  start_iso   TEXT    NOT NULL,
  end_iso     TEXT    NOT NULL,
  time_zone   TEXT    NOT NULL DEFAULT 'UTC',
  category    TEXT    NOT NULL DEFAULT 'work',
  version     INTEGER NOT NULL DEFAULT 1,
  rev         INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT    NOT NULL,
  PRIMARY KEY (principal, event_id)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_rev
  ON calendar_events (principal, rev);
```

## Local Development Mock Server

Run the zero-dependency mock BFF alongside a local static build:

```sh
PORT=4174 node scripts/serve-test-fixture.mjs _build/html
PORT=4175 ALLOWED_ORIGIN=http://127.0.0.1:4174 node scripts/mock-account-server.mjs
```

Seeded test accounts:
- `alice` / `softcloud-dev-pass` (standard user, pre-seeded calendar events)
- `bob` / `softcloud-dev-pass` + OTP `123456` (2FA challenge)
- `expired` / `softcloud-dev-pass` (returns `423 PASSWORD_EXPIRED`)
