---
slug: identity/geometry
title: Geometric Construction
description: Canonical 512-unit coordinate geometry, safe-area envelope, symmetry orders, and sector clipping rules.
---

# Geometric Construction

:::{wa-callout} Deterministic geometry source
:variant: neutral
:appearance: outlined
Every mark and derived primitive is computed from [`canonical-geometry.json`](/static/identity/rc.4/canonical-geometry.json) and [`grammar.json`](/static/identity/rc.4/grammar.json) without manual vector editing. See the executable [Geometric Construction Notebook](../notebooks/identity-geometry.ipynb) for the reproducible Python proof.
:::

## Coordinate system & bounds

| Parameter | Canonical value | Enforcement |
| --- | --- | --- |
| `viewBox` | `0 0 512 512` | Fixed integer coordinate frame |
| `origin` | `(256, 256)` | Center of rotational symmetry and sector rays |
| `safeArea` | `[36, 476]` | All base vertices and radii stay within `36..476` |
| `maxRadius` | `220` | `hypot(x - 256, y - 256) <= 220` |
| `minimumCssSize` | `16` | Minimum supported display size in CSS px |
| `channel.formula` | `Math.max(24, 1024 / size)` | Guarantees nominal transparent channel `≥ 1 CSS px` |

## Symbol geometry specification

| Family | Base shape | Symmetry order | Hover rotation | Sector axis (SVG clockwise from `+x`) | Cutter type |
| --- | --- | ---: | ---: | ---: | --- |
| `pinwheel` | 4-vertex rotated diamond | `4` | `90°` | `-62°` | `polygon` (`miter`) |
| `asterisk` | 5-vertex regular pentagon | `5` | `72°` | `90°` | `polygon` (`miter`) |
| `triskelion` | Circle (`cx=256, cy=256, r=184`) | `3` | `120°` | `-55°` | `rotational-path` (`round`, `0°/120°/240°`) |
| `path` | 6-vertex regular hexagon | `2` | `180°` | `-90°` | `polygon` (`miter`) |
| `junction` | 3-vertex equilateral triangle | `3` | `120°` | `0°` | `polygon` (`miter`) |
| `cross` | 4-vertex rotated diamond | `4` | `90°` | `-45°` | `polygon` (`miter`) |

## Interactive construction inspector

Inspect coordinates, safe-area envelope, radial bounds, and sector clipping rays for each family, or switch to the [full Interactive Specimen](specimen.md).

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "construction",
  "initialFamily": "asterisk",
  "initialTheme": "light"
}
```
