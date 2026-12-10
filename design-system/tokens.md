---
slug: design-system/tokens
title: Unified Tokens
description: Token unification layer connecting Visual Identity rc.4 CSS variables with Web Awesome 3.16.0 design tokens.
---

# Unified Tokens

:::{wa-callout} Live token synchronization
:variant: success
:appearance: outlined
Both `softcloud.css` and `handbook.css` synchronize theme state (`wa-light` / `wa-dark` / `data-theme`) before first paint via `softcloud-theme-init.js`.
:::

## Identity-to-Web-Awesome token map

| Layer | Identity rc.4 token | Web Awesome / Handbook counterpart | Light value | Dark value |
| --- | --- | --- | --- | --- |
| Surface | `--sc-id-surface` | `--wa-color-surface-default` | `#FFFFFF` | `#0B0F19` |
| Elevated / panel | `--sc-id-panel` | `--wa-color-surface-lowered` | `#F3F5F8` | `#101725` |
| Primary text | `--sc-id-text-primary` | `--wa-color-text-normal` | `#0B0F19` | `#E8ECF4` |
| Secondary text | `--sc-id-text-secondary` | `--wa-color-text-quiet` | `#4B5565` | `#A3ADBF` |
| Border | `--sc-id-border` | `--wa-color-surface-border` | `#D9DFE7` | `#303C50` |
| Display / body font | `--sc-id-font-sans` | `--wa-font-family-body` | `Inter` + system sans | `Inter` + system sans |
| Code font | `--sc-id-font-mono` | `--wa-font-family-code` | `JetBrains Mono` | `JetBrains Mono` |
| Motion easing | `--sc-id-ease-settle` | CSS transition / keyframe curve | `cubic-bezier(0.22, 1, 0.36, 1)` | `cubic-bezier(0.22, 1, 0.36, 1)` |

## Capability mark tokens

Each capability family exposes `--<family>-base` and `--<family>-cutter` variables in [`identity-system.css`](/static/identity/rc.4/identity-system.css) and `assets/static/softcloud.css`:

- `--pinwheel-base` / `--pinwheel-cutter` (`--pinwheel-hc-base` / `--pinwheel-hc-cutter`)
- `--asterisk-base` / `--asterisk-cutter` (`--asterisk-hc-base` / `--asterisk-hc-cutter`)
- `--triskelion-base` / `--triskelion-cutter` (`--triskelion-hc-base` / `--triskelion-hc-cutter`)
- `--path-base` / `--path-cutter` (`--path-hc-base` / `--path-hc-cutter`)
- `--junction-base` / `--junction-cutter` (`--junction-hc-base` / `--junction-hc-cutter`)
- `--cross-base` / `--cross-cutter` (`--cross-hc-base` / `--cross-hc-cutter`)

## Related Web Awesome references

- [Web Awesome Design Tokens](../components/design-tokens.md)
- [Design Tokens & Style Preview](../components/design-tokens-preview.md)
- [Palettes & Contrast](../identity/palettes.md)
