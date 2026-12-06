---
title: SoftCloud Design System
description: Unified Web Awesome 3.14.0 and SoftCloud Identity rc.4 design system architecture, tokens, layouts, accessibility, and downstream integration.
---

# SoftCloud Design System

:::{wa-callout} Unified foundation
:variant: brand
:appearance: outlined
The SoftCloud Design System bridges **Web Awesome `3.14.0`** (`--wa-*`, Lit SSR Declarative Shadow DOM) with the **Visual Identity System `1.0.0-rc.4`** (`--sc-id-*`, canonical marks, typography scale, and geometric grammar).
:::

## Design system layers

:::::{grid} 1 1 2 3
:::{card} [Unified Tokens](design-system/tokens.md)
CSS custom property mapping between `identity-tokens`, `typography.css`, and Web Awesome `--wa-*` variables.
:::
:::{card} [Components](design-system/component-architecture.md)
Server-rendered Lit DSD primitives (`wa-card`, `wa-callout`, `wa-button`, `wa-icon`), `BrandMark.tsx`, and `{anywidget}` islands.
:::
:::{card} [Layouts & Surfaces](design-system/layouts.md)
Handbook grids, quiet-zone pattern containers, lockup geometry, and responsive drawer/breadcrumb contracts.
:::
:::{card} [Accessibility](design-system/accessibility.md)
Matched-surface WCAG contrast (`≥3:1` marks, `≥4.5:1` text & HC), `prefers-reduced-motion`, and `forced-colors` rules.
:::
:::{card} [Project Integration](design-system/integration.md)
Consuming `/static/identity/rc.4/` across Node Linux, NSDB, RIRDB, TokenDB, Browser Gateway, and `networks.solutions`.
:::
:::{card} [Web Awesome Catalog](components/index.md)
Complete 90-page Web Awesome component reference and interactive previews.
:::
:::::
