---
slug: design-system/layouts
title: Layouts & Surfaces
description: Page grid contracts, quiet-zone pattern containers, lockup geometry, and responsive navigation breakpoints.
---

# Layouts & Surfaces

:::{wa-callout} Surface isolation
:variant: neutral
:appearance: outlined
Never place interactive forms, buttons, or running text directly over decorative pattern geometry. Wrap foreground content in an opaque `.sc-id-surface` (`#FFFFFF` or `#0B0F19`) inside a `.sc-id-access-panel`.
:::

## Surface & pattern container pattern

```html
<section class="sc-id-access-panel" data-theme="dark">
  <img src="/static/identity/rc.4/graphics/dark/junction/pattern/architecture.svg" alt="">
  <div class="sc-id-surface">
    <h3>Network access</h3>
    <p>Opaque content surface over quiet-zone pattern framing.</p>
  </div>
</section>
```

## Layout breakpoints & navigation contracts

| Breakpoint | Rule | Target |
| --- | --- | --- |
| `< 640px` | `hero` steps down to `display`, `display` steps down to `h1`; compact mobile top bar (`106px` logo) | Typography & mobile header |
| `<= 800px` | `.sc-handbook__hero` and `.sc-handbook__projects` collapse to single-column grid | Tablet & mobile handbook |
| `< 1280px` | Primary sidebar opens as modal `role="dialog"` drawer with `inert` background | Mobile & tablet drawer |
| `>= 1280px` | Persistent three-column book layout with TOC sidebar and outline | Desktop documentation |

## Clear space & lockup geometry

- **Standalone mark:** `0.25 × M` clear space on all sides (`M ≥ 16px`).
- **Wordmark lockup:** `0.5 × M` external clear space, `0.375 × M` gap (`M ≥ 24px`).
- **Endorsed lockup:** Capability mark at `M`, corporate endorsement at `M / 2` separated by a `1px` rule (plain-text endorsement until Pinwheel approval).
