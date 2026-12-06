---
title: Visual Identity System
description: Executable visual identity specification, canonical marks, geometric grammar, typography, and versioned rc.4 asset distribution.
---

# SoftCloud Visual Identity System (`1.0.0-rc.4`)

:::{wa-callout} Engineering release candidate
:variant: warning
:appearance: outlined
**Status:** `1.0.0-rc.4` engineering release candidate — not yet an approved corporate trademark release. Canonical `rc.3` mark geometry, resolved colour pairs, channel widths, and product mappings are preserved byte-for-byte; `rc.4` adds the separate 288-asset decorative geometric grammar. **Pinwheel** corporate use remains on hold pending recognition and cultural review.
:::

Software Cloud treats visual identity as an **executable specification**. Every mark, primitive, pattern, colour pair, and motion sequence is derived from deterministic JSON specifications and verified by automated geometry, checksum, and browser contrast gates.

## Executable specification mapping

| Engineering specification | Visual equivalent | Source artifact |
| --- | --- | --- |
| Architecture memorandum | Identity guidelines & grammar spec | [Brand Guidelines](/static/identity/rc.4/docs/BRAND-GUIDELINES.md) · [Geometric Grammar](/static/identity/rc.4/docs/GEOMETRIC-GRAMMAR.md) |
| Dependency lockfile | Asset distribution manifest | [`manifest.json`](/static/identity/rc.4/manifest.json) |
| Computational notebook | Geometric construction notebook | [Geometric Construction Notebook](notebooks/identity-geometry.ipynb) |
| Reference implementation | Interactive specimen & lab | [Interactive Specimen](identity/specimen.md) · [Offline Specimen](/static/identity/rc.4/docs/grammar-specimen.html) |
| Unit tests | Geometry, channel & WCAG validation | [`verify-identity-assets.py`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/scripts/verify-identity-assets.py) |
| Integration tests | Component & browser conformance | [Design System Integration](design-system/integration.md) |
| Build artifact | Versioned visual asset package | [`/static/identity/rc.4/`](/static/identity/rc.4/manifest.json) |
| Release checksum | Asset integrity verification | [`checksums.sha256`](/static/identity/rc.4/checksums.sha256) |

## Brand hierarchy and capability semantics

Capability marks form a shared classification vocabulary rather than exclusive product trademarks. Each product keeps its natural name, uses at most one primary capability mark, and reserves Tier 2 features for text-only treatment.

| Tier | Mark | Capability semantics | Primary usage | Governance status |
| --- | --- | --- | --- | --- |
| 0 (proposed) | **Pinwheel** | Orchestration and engines | Corporate header, publisher avatar, portfolio | Hold: recognition & cultural review |
| 1 | **Asterisk** | Intelligence and discovery | Search, semantic discovery, TokenDB | Proposed |
| 1 | **Triskelion** | Lifecycle and flow | Build, delivery, Node Linux, FreeBSD Lab | Proposed / conditional |
| 1 | **Path** | Routing and transit | Data pipelines, NSDB, RIRDB, corpus movement | Proposed |
| 1 | **Junction** | Decision and branching | Policy, rules, `networks.solutions` | Conditional (HC variant available) |
| 1 | **Cross** | Exchange and validation | Gateways, security, Browser Gateway | Proposed teal-blue base |
| 2 | None | Feature or module | Plain text or wordmark only | Active rule |

## Identity sections

:::::{grid} 1 1 2 3
:::{card} [Canonical Marks](identity/marks.md)
All six `512×512` canonical marks, light/dark/mono/HC variants, clear space, and native raster exports.
:::
:::{card} [Geometric Construction](identity/geometry.md)
Formal `512`-unit coordinate system, safe area `36–476`, radial envelope `≤220`, and half-plane sector clipping.
:::
:::{card} [Primitives & Modules](identity/primitives.md)
Four source-derived primitives (`field`, `facet`, `branch`, `contour`) and four modules per family.
:::
:::{card} [Patterns & Quiet Zones](identity/patterns.md)
`architecture`, `rhythm`, and `lattice` patterns (`1440×810`) and the reserved quiet-zone content contract.
:::
:::{card} [Typography](identity/typography.md)
`Inter` and `JetBrains Mono` type scale, lockup cap-height ratios, and light/dark text surface pairs.
:::
:::{card} [Palettes & Contrast](identity/palettes.md)
Resolved `tokens.json` hex pairs, WCAG `≥3:1` / `≥4.5:1` ratios, Junction HC, and deterministic tone mixing.
:::
:::{card} [Motion Specification](identity/motion.md)
Canonical `520ms` symmetry-step hover and `900ms` explicit-play decorative grammar sequences.
:::
:::{card} [Interactive Specimen & Lab](identity/specimen.md)
Live Geometric Identity Laboratory for construction, composition, pattern generation, optical sizing, and SVG export.
:::
:::{card} [Applications & Governance](identity/applications.md)
L5 surface compositions, cross-project relationship map, `R1–R6` roadmap, and open release gates.
:::
:::::
