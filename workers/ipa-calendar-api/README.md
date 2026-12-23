# SoftCloud FreeIPA Calendar Sync API (Cloudflare Worker + D1)

This Worker implements the `/v1/auth/*` and `/v1/calendar/*` contract consumed by `my.softcloud.dev`:

- Authenticates users directly against **`https://ipa.softcloud.dev/ipa/session/login_password`** (sending `Referer: https://ipa.softcloud.dev/ipa`; appends OTP token when supplied).
- Hydrates FreeIPA user profile (`uid`, `principal`, `displayName`, `email`, `groups`) via **`POST https://ipa.softcloud.dev/ipa/session/json`** (`user_show/1`).
- Stores only SHA-256 hashes of `sc_session` cookies in Cloudflare D1 (`sessions` table) and validates `X-CSRF-Token` with constant-time comparison.
- Stores per-principal calendar events, revision numbers, and delete tombstones in Cloudflare D1 (`calendar_meta` & `calendar_events`).
- Emits exact-origin CORS headers (`https://my.softcloud.dev`) with credentials and rejects mutating requests from disallowed origins.

## Deploy

`softcloud.dev` DNS is hosted on `ipa.softcloud.dev` (not Cloudflare), so the Worker deploys to `*.workers.dev` and `https://api.softcloud.dev` reverse-proxies `/v1/*` to it. This preserves same-site `HttpOnly; Secure; SameSite=Lax; Domain=.softcloud.dev` cookies.

### 1. Apply the D1 migration & deploy the Worker

```sh
cd /Users/user/.gemini/antigravity/worktrees/soft-cloud-dev/freeipa_calendar_sync_login/workers/ipa-calendar-api
npx wrangler d1 migrations apply softcloud-ipa-calendar --remote
npx wrangler deploy
```

Note the deployed URL: `https://softcloud-ipa-calendar-api.softclouddev.workers.dev`.

### 2. Add the FreeIPA DNS record (on `ipa.softcloud.dev`)

```sh
kinit admin
ipa dnsrecord-add softcloud.dev api --a-rec=51.210.181.54
```

### 3. Reverse-proxy `/v1/*` on `ipa.softcloud.dev`

**Apache** (`/etc/httpd/conf.d/api-softcloud-dev.conf`, then `systemctl reload httpd`; issue a TLS cert for `api.softcloud.dev` via certbot or FreeIPA/ACME):

```apache
<VirtualHost *:443>
    ServerName api.softcloud.dev

    SSLEngine on
    SSLCertificateFile    /etc/letsencrypt/live/api.softcloud.dev/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/api.softcloud.dev/privkey.pem

    SSLProxyEngine on
    SSLProxyCheckPeerName on
    ProxyRequests off
    ProxyPreserveHost off

    <Location /v1/>
        ProxyPass        https://softcloud-ipa-calendar-api.softclouddev.workers.dev/v1/
        ProxyPassReverse https://softcloud-ipa-calendar-api.softclouddev.workers.dev/v1/
        RequestHeader set X-Forwarded-Proto "https"
    </Location>
</VirtualHost>
```

**Caddy** (`/etc/caddy/Caddyfile`, alternative):

```caddy
api.softcloud.dev {
    handle /v1/* {
        reverse_proxy https://softcloud-ipa-calendar-api.softclouddev.workers.dev {
            header_up Host softcloud-ipa-calendar-api.softclouddev.workers.dev
        }
    }
    respond 404
}
```

### 4. Verify

```sh
curl -sS https://api.softcloud.dev/v1/health
```

## Notice: Worker client IP behind a reverse proxy

In `src/index.mjs`, rate limiting uses `CF-Connecting-IP` (falling back to `"local"`). Because Cloudflare sits in front of `*.workers.dev`, requests proxied from `ipa.softcloud.dev` share `ipa.softcloud.dev`'s egress IP — so each user still gets their own `ip:uid` rate-limit bucket, preventing one user from locking out another.

## Local Development

```sh
cd workers/ipa-calendar-api
npx wrangler d1 migrations apply softcloud-ipa-calendar --local
npx wrangler dev
```

## Configuration (`wrangler.jsonc` `vars`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `IPA_BASE_URL` | `https://ipa.softcloud.dev` | FreeIPA origin (no trailing slash) |
| `IPA_REALM` | `softcloud.dev` | FreeIPA realm appended to bare `uid`s |
| `IPA_PORTAL_URL` | `https://ipa.softcloud.dev/ipa/ui` | Self-service password reset / portal URL |
| `ALLOWED_ORIGINS` | `https://my.softcloud.dev` | Comma-separated CORS / Origin allowlist |
| `COOKIE_DOMAIN` | `.softcloud.dev` | Domain attribute for HTTPS `sc_session` cookies |
| `SESSION_TTL_SECONDS` | `86400` | Session lifetime in seconds |

## Observability

Workers Logs (`head_sampling_rate: 1`) and Traces (`head_sampling_rate: 0.1`) are enabled in `wrangler.jsonc`. Logs emit structured JSON and never record passwords, OTP codes, or raw session cookies.
