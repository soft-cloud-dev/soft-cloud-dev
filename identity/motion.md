---
slug: identity/motion
title: Motion Specification
description: Canonical symmetry-step hover animation and explicit-trigger geometric grammar motion sequences.
---

# Motion Specification

:::{wa-callout} Reduced motion & single-animation constraint
:variant: brand
:appearance: outlined
All motion is suppressed under `prefers-reduced-motion: reduce`, resolving immediately to the static end state. Host applications must enforce **at most one animated mark or grammar sequence visible per screen**.
:::

## Two distinct motion layers

| Property | Canonical Mark Hover (`L1`) | Decorative Grammar Sequence (`L6`) |
| --- | --- | --- |
| **Trigger** | Opt-in `:hover` on `.brand-mark--animated` | Explicit activation (`#play` target / Play control) |
| **Duration** | `520ms` | `900ms` |
| **Easing** | `cubic-bezier(0.22, 1, 0.36, 1)` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Iterations** | `1` (cancels on mouseleave) | `1` (no autoplay, no loop) |
| **Target elements** | Cutter + luminance mask rotate by `hoverRotationDeg`; base stays fixed | Derived `facet` (`.part-a`) and `branch` (`.part-b`) settle into static end state |

## Family motion table

| Family | Symmetry hover angle | Grammar sequence name | Static asset |
| --- | ---: | --- | --- |
| `pinwheel` | `90°` | `quarter-turn` | [`quarter-turn.svg`](/static/identity/rc.4/graphics/dark/pinwheel/motion/quarter-turn.svg) |
| `asterisk` | `72°` | `radial-release` | [`radial-release.svg`](/static/identity/rc.4/graphics/dark/asterisk/motion/radial-release.svg) |
| `triskelion` | `120°` | `arc-sweep` | [`arc-sweep.svg`](/static/identity/rc.4/graphics/dark/triskelion/motion/arc-sweep.svg) |
| `path` | `180°` | `transit` | [`transit.svg`](/static/identity/rc.4/graphics/dark/path/motion/transit.svg) |
| `junction` | `120°` | `branch-out` | [`branch-out.svg`](/static/identity/rc.4/graphics/dark/junction/motion/branch-out.svg) |
| `cross` | `90°` | `convergence` | [`convergence.svg`](/static/identity/rc.4/graphics/dark/cross/motion/convergence.svg) |

## Interactive motion inspector

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "motion",
  "initialFamily": "triskelion",
  "initialTheme": "dark"
}
```
