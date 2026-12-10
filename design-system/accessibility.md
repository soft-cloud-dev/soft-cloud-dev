---
slug: design-system/accessibility
title: Accessibility
description: Contrast gates, reduced-motion behavior, forced-colors support, accessible naming, and keyboard focus standards.
---

# Accessibility

:::{wa-callout} Non-negotiable accessibility gates
:variant: success
:appearance: outlined
Automated checks enforce `≥ 3.0:1` non-text contrast for every canonical mark on its matched surface, `≥ 4.5:1` for text tokens and all HC internal pairs, zero horizontal overflow across `320–1440px`, and `prefers-reduced-motion: reduce` compliance.
:::

## Contrast & semantic independence

1. **Matched surfaces only:** Colour marks are approved strictly on `#FFFFFF` (light) and `#0B0F19` (dark).
2. **No colour-only meaning:** Never rely on hue or monochrome opacity (`38%`) alone to convey state, policy, or routing identity. Pair marks with visible text labels; use the family-specific HC variant when internal regions carry distinct functional semantics.
3. **High-contrast forced colors:** Under `@media (forced-colors: active)`, decorative background lattices are suppressed and breadcrumbs/focus rings map to `LinkText`, `CanvasText`, and `Highlight`.

## Motion, focus & accessible names

- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables all `520ms` canonical mark hover animations and `900ms` decorative grammar sequences, immediately showing the static end state.
- **Accessible names:** Standalone identifying marks require a meaningful `alt` or `title`; decorative marks adjacent to their visible product name use `alt=""` (or `decorative` in React) to avoid duplicate screen-reader announcements.
- **Keyboard focus & modal drawers:** Interactive controls use `:focus-visible` outlines (`≥ 2px` offset); mobile/tablet drawers set `inert` on `<main>` and `.myst-top-nav` and restore focus to the menu button on Escape, backdrop click, or close button.
