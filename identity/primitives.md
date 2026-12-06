---
slug: identity/primitives
title: Primitives & Modules
description: Source-derived Level 2 geometric primitives and Level 3 modular compositions across six SoftCloud families.
---

# Primitives & Modules

:::{wa-callout} Derived decorative artwork
:variant: warning
:appearance: outlined
Primitives (`L2`) and modules (`L3`) are **decorative extensions** introduced in `1.0.0-rc.4`. They are explicitly separate from the immutable `L1` canonical marks and must never be reassembled to imitate an alternate logo.
:::

## Asset hierarchy (`L2` and `L3`)

Each of the six families (`pinwheel`, `asterisk`, `triskelion`, `path`, `junction`, `cross`) derives four transparent primitives (`512×512`) and four opaque modules (`720×480`) across four treatments (`light`, `dark`, `mono-light`, `mono-dark`):

| Level | Asset | Derivation from `canonical-geometry.json` |
| --- | --- | --- |
| `L2` Primitive | `field` | Complete canonical base polygon or circle without a cutter |
| `L2` Primitive | `facet` | Half-plane sector intersection of the base through `(256, 256)` (`360° / symmetryOrder`) |
| `L2` Primitive | `branch` | Half-plane sector intersection of the cutter (or authored `bladePath` for `triskelion`) |
| `L2` Primitive | `contour` | Source base outline, `8` units wide, `stroke-linejoin="round"`, no fill |
| `L3` Module | `fragment` | Asymmetric cropped field, facet, and rotated branch (`720×480`) |
| `L3` Module | `sequence` | Directional progression from contour through facet to branch |
| `L3` Module | `frame` | Peripheral geometry framing a quiet central zone |
| `L3` Module | `scale` | High-contrast scale study pairing large structural planes with a branch accent |

## Asterisk family gallery (`light` treatment)

<div class="sc-id-mark-grid">
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/primitive/field.svg" alt="Asterisk field primitive" width="160" height="160">
    <figcaption><strong>Primitive · Field</strong> (<code>512×512</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/primitive/facet.svg" alt="Asterisk facet primitive" width="160" height="160">
    <figcaption><strong>Primitive · Facet</strong> (<code>512×512</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/primitive/branch.svg" alt="Asterisk branch primitive" width="160" height="160">
    <figcaption><strong>Primitive · Branch</strong> (<code>512×512</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/primitive/contour.svg" alt="Asterisk contour primitive" width="160" height="160">
    <figcaption><strong>Primitive · Contour</strong> (<code>512×512</code>)</figcaption>
  </figure>
</div>

<div class="sc-id-mark-grid">
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/module/fragment.svg" alt="Asterisk fragment module" width="240" height="160">
    <figcaption><strong>Module · Fragment</strong> (<code>720×480</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/module/sequence.svg" alt="Asterisk sequence module" width="240" height="160">
    <figcaption><strong>Module · Sequence</strong> (<code>720×480</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/module/frame.svg" alt="Asterisk frame module" width="240" height="160">
    <figcaption><strong>Module · Frame</strong> (<code>720×480</code>)</figcaption>
  </figure>
  <figure class="sc-id-mark-card">
    <img src="../assets/static/identity/rc.4/graphics/light/asterisk/module/scale.svg" alt="Asterisk scale module" width="240" height="160">
    <figcaption><strong>Module · Scale</strong> (<code>720×480</code>)</figcaption>
  </figure>
</div>

## Experimental composition sandbox

Combine primitives (`field`, `facet`, `branch`, `contour`) into larger experimental geometric structures and export the resulting SVG + parameters.

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "composition",
  "initialFamily": "path",
  "initialTheme": "dark"
}
```
