---
slug: identity/applications
title: Applications, Project Map & Governance
description: Surface composition studies, SoftCloud cross-project identity inheritance, implementation roadmap R1-R6, and release gates.
---

# Applications, Project Map & Governance

:::{wa-callout} Governance & approval boundary
:variant: warning
:appearance: outlined
This documentation publishes the `1.0.0-rc.4` engineering specification. **Pinwheel** corporate use, **Cross** grayscale/small-size validation, product ownership mapping, self-hosted **Inter** typography verification, and modern React 18 integration tests remain explicit release gates documented in [`AUDIT.md`](/static/identity/rc.4/docs/AUDIT.md).
:::

## Application surface studies (`L5`)

Quiet-zone pattern artwork sits strictly behind an opaque `#FFFFFF` or `#0B0F19` content card (`isolation: isolate; z-index: -1`), guaranteeing readable contrast for forms and navigation.

<div class="sc-id-access-panel sc-id-access-panel--dark" data-theme="dark">
  <img src="../assets/static/identity/rc.4/graphics/dark/junction/pattern/architecture.svg" alt="">
  <div class="sc-id-surface">
    <span class="sc-id-badge sc-id-badge--experimental">Study B · Conditional</span>
    <h3>networks.solutions</h3>
    <p>Controlled workspace access panel combining the Junction architectural pattern with an opaque <code>#0B0F19</code> surface.</p>
  </div>
</div>

<div class="sc-id-access-panel sc-id-access-panel--light" data-theme="light">
  <img src="../assets/static/identity/rc.4/graphics/light/path/pattern/lattice.svg" alt="">
  <div class="sc-id-surface">
    <span class="sc-id-badge sc-id-badge--canonical">Study C · Documentation</span>
    <h3>Delegation data (NSDB / RIRDB)</h3>
    <p>Low-density Path lattice framing reproducible pipeline evidence on an opaque <code>#FFFFFF</code> surface.</p>
  </div>
</div>

## Cross-project relationship architecture

Each SoftCloud project inherits the shared visual language and `/static/identity/rc.4/` distribution while retaining its functional requirements and capability semantics.

```{mermaid}
flowchart LR
  SC[Software Cloud] --> EH[Engineering Handbook]
  SC --> IS[Identity System rc.4]
  IS --> GG[Geometric Grammar]
  GG --> DT[Design Tokens]
  GG --> GA[Graphic Assets]
  DT --> UI[UI Components]
  GA --> UI
  EH --> RP[Reference Platform my.softcloud.dev]
  UI --> RP
  RP --> NL[Node Linux · Triskelion]
  RP --> NSDB[NSDB / RIRDB · Path]
  RP --> TDB[TokenDB · Asterisk]
  RP --> BG[Browser Gateway · Cross]
  RP --> NWS[networks.solutions · Junction]
```

## Proposed capability registry (`brand-map.json`)

| Product / domain | Primary mark | Tier | Status |
| --- | --- | --- | --- |
| Software Cloud / `softcloud.dev` | `pinwheel` | `corporate` | `hold` |
| Software Cloud Foundation | `null` (text-only) | `organization` | `proposed` |
| Search / Index Realms | `asterisk` | `capability` | `proposed` |
| TokenDB | `asterisk` | `capability` | `proposed` |
| SoftCloud Node Linux | `triskelion` | `capability` | `proposed` |
| FreeBSD Laboratory | `triskelion` | `capability` | `conditional` |
| NSDB | `path` | `capability` | `proposed` |
| RIRDB | `path` | `capability` | `proposed` |
| Common Crawl pipeline | `path` | `capability` | `conditional` |
| `networks.solutions` | `junction` | `capability` | `conditional` |
| Network classification engine | `junction` | `capability` | `conditional` |
| SoftCloud Browser Gateway | `cross` | `capability` | `proposed` |
| SoftCloud identity / attestation gateway | `cross` | `capability` | `conditional` |
| EmojiQuery | `null` (independent brand) | `independent` | `retain-existing` |

## Platform implementation roadmap (`R1–R6`)

| Release | Objective | Reference platform deliverable |
| --- | --- | --- |
| **R1** | Publish `rc.4` identity assets and native documentation | [`/static/identity/rc.4/`](/static/identity/rc.4/manifest.json) and `/identity/*` |
| **R2** | Integrate geometric grammar into the handbook homepage | Subtle theme-aware `lattice.svg` hero layer in `handbook.css` |
| **R3** | Unify identity tokens with Web Awesome design system | Unified `--sc-id-*` / `--wa-*` bridge in `softcloud.css` and `/design-system/*` |
| **R4** | Build the interactive geometric laboratory | `widgets/identity-lab.mjs` on `/identity/specimen` |
| **R5** | Distribute versioned identity assets across SoftCloud projects | [Project Integration](../design-system/integration.md) & `checksums.sha256` |
| **R6** | Introduce automated visual conformance testing | `verify-identity-assets.py`, unit tests, and Playwright conformance suite |
