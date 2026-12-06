---
slug: design-system/integration
title: Project Integration
description: Consuming versioned rc.4 identity assets across SoftCloud repositories with SHA-256 verification and visual conformance testing.
---

# Project Integration

:::{wa-callout} Reproducible asset consumption
:variant: brand
:appearance: outlined
Downstream projects pin a specific version path (`/static/identity/rc.4/`) and verify downloaded or vendored files against [`manifest.json`](/static/identity/rc.4/manifest.json) and [`checksums.sha256`](/static/identity/rc.4/checksums.sha256).
:::

## Downstream project assignments

| Project | Assigned capability mark | Integration pattern |
| --- | --- | --- |
| **SoftCloud Node Linux** | `triskelion` | Static SVG + `identity-system.css` + `lattice` doc backdrop |
| **NSDB / RIRDB** | `path` | Static SVG + `lattice` documentation surfaces |
| **TokenDB** | `asterisk` | React `BrandMark` + `typography.css` + `rhythm` covers |
| **Browser Gateway** | `cross` | Static SVG (`cross.svg` / `cross-dark.svg`) + `architecture` access frame |
| **networks.solutions** | `junction` (conditional) | `junction-hc` for routing/policy state + `architecture` dark access panel |

## Verification commands

Run the pure-stdlib integrity verifier inside `soft-cloud-dev` to validate all 428 staged files, deterministic grammar output, safe-area bounds, channel formulas, and WCAG contrast:

```sh
python scripts/verify-identity-assets.py
```

Run the Playwright visual conformance suite across `/identity/*`, `/design-system/*`, and the interactive Geometric Identity Laboratory:

```sh
npx playwright test tests/handbook-browser/identity-conformance.spec.ts
```
