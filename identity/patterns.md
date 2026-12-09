---
slug: identity/patterns
title: Patterns & Quiet Zones
description: Level 4 decorative patterns (architecture, rhythm, lattice), quiet-zone rules, and interactive pattern generation.
---

# Patterns & Quiet Zones

:::{wa-callout} Quiet-zone & surface contrast contract
:variant: brand
:appearance: outlined
`architecture` patterns (`1440×810`) reserve a central quiet zone (`x = 440–1000`, `y = 180–630`) with zero full-strength accent or base pixels in native renders. Always place interactive controls or running prose inside an opaque `#FFFFFF` or `#0B0F19` container rather than directly over pattern artwork.
:::

## Pattern grammar (`1440×810`)

| Pattern | Construction | Intended usage |
| --- | --- | --- |
| `architecture` | Large cropped asymmetric fields, facets, and peripheral accent branches | Access panels, hero surfaces, title covers |
| `rhythm` | Staggered repetition of fields, rotated facets, and periodic accents | Section banners, editorial covers, research briefings |
| `lattice` | Low-contrast repeated base contours (`8%`/`19%` mix) with sparse accents | Documentation surfaces, quiet diagrams, handbook backdrops |

## Approved pattern examples

<div class="sc-id-mark-grid">
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/dark/junction/pattern/architecture.svg" alt="Junction dark architecture pattern" width="320" height="180">
    <figcaption><strong>Junction · Architecture (Dark)</strong> — peripheral crimson/coral accents with central quiet zone</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/pattern/rhythm.svg" alt="Asterisk light rhythm pattern" width="320" height="180">
    <figcaption><strong>Asterisk · Rhythm (Light)</strong> — staggered pentagonal facets</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/path/pattern/lattice.svg" alt="Path light lattice pattern" width="320" height="180">
    <figcaption><strong>Path · Lattice (Light)</strong> — quiet hexagonal contour field</figcaption>
  </figure>
</div>

## Interactive pattern generator

Control family, pattern preset, scale, density, rotation, and arrangement, and export the generated SVG parameters.

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "pattern",
  "initialFamily": "cross",
  "initialTheme": "light"
}
```
