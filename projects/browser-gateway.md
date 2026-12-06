---
slug: projects/browser-gateway
title: Browser Gateway & Network Access
description: Hardened isolated browser automation gateway (MCP + hostguard + Ed25519 audit chain) paired with identity and routing boundaries.
---

# Browser Gateway & Network Access

The **Security, Access & Routing** pillar enforces explicit isolation, cryptographic auditability, and identity boundaries across automated browser sessions, enterprise directories, and network classification services.

## Projects in this pillar

| Project | Domain | Security & Isolation Model | Status |
| --- | --- | --- | --- |
| **SoftCloud Browser Gateway** | Hardened remote Firefox ESR automation over OpenAI Secure MCP Tunnel | Isolated Lima/QEMU guest profiles (`browser-profile-runner`, `viewd`, `browserd`), macOS `hostguard` clock continuity, Ed25519 hash-chained audit logs | Proposed (`Cross`) |
| [**FreeIPA Laboratory**](freeipa.md) | Identity, directory services, Kerberos & HBAC policy | Independent FreeIPA publication (`freeipa.softcloud.dev`) | Active Lab (`Cross` wrapper) |
| **`networks.solutions`** | Network classification & routing analysis | Controlled dark workspace surface with high-contrast HC variant support | Conditional (`Junction`) |

## Operational principles

- **Privilege isolation**: Browser profiles execute unprivileged without clipboard sharing inside per-session VNC/X11 sandboxes, while operator monitoring runs separately through a loopback web console (`browser-panel`).
- **Tamper-evident auditability**: Every session lease, policy approval, and action appends to a guest hash chain signed and verified against macOS host checkpoints (`audit-verifier`).

```{anywidget} ../widgets/identity-showcase.mjs
{
  "mode": "project-browser-gateway"
}
```
