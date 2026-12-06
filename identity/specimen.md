---
slug: identity/specimen
title: Interactive Specimen & Geometric Laboratory
description: Full interactive geometric identity laboratory for construction inspection, primitive composition, pattern generation, chromatic switching, motion playback, optical sizing, and deterministic SVG export.
---

# Interactive Specimen & Geometric Identity Laboratory

:::{wa-callout} Canonical vs. experimental boundary
:variant: warning
:appearance: outlined
The laboratory distinguishes **Canonical Immutable Assets** (Construction, Palette, and Optical Sizing modes) from **Experimental Derivatives** (Composition and Pattern modes). Experimental outputs are explicitly tagged and must not replace canonical marks in product headers or legal surfaces.
:::

Use the interactive laboratory below to inspect `1.0.0-rc.4` geometry, combine primitives, tune pattern generation, test chromatic treatments, trigger motion sequences, compare optical sizes (`16–256px`), and export SVG markup alongside its generation parameters.

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "full",
  "initialFamily": "asterisk",
  "initialTheme": "light"
}
```

## Standalone & raster review artifacts

- [Self-contained offline rc.4 grammar specimen HTML](/static/identity/rc.4/docs/grammar-specimen.html)
- [Dark specimen preview PNG](/static/identity/rc.4/docs/grammar-specimen-dark.png) · [Light specimen preview PNG](/static/identity/rc.4/docs/grammar-specimen-light.png)
- [Application studies preview PNG](/static/identity/rc.4/docs/grammar-applications.png) · [Canonical rc.3 native specimen PNG](/static/identity/rc.4/docs/specimen.png)
