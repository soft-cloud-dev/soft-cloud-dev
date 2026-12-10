---
slug: identity/palettes
title: Palettes & Contrast
description: Approved light, dark, monochrome, and high-contrast palettes with WCAG contrast verification and deterministic tone mixing.
---

# Palettes & Contrast

:::{wa-callout} Matched-surface contrast rule
:variant: success
:appearance: outlined
Only `#FFFFFF` (light) and `#0B0F19` (dark) are approved colour mark surfaces. Every canonical base and cutter fill in [`tokens.json`](/static/identity/rc.4/tokens.json) meets `≥ 3.0:1` against its matched surface; text tokens meet `≥ 4.5:1`.
:::

## Canonical palette specification

| Mark | Light base | Light cutter | Dark base | Dark cutter |
| --- | --- | --- | --- | --- |
| **Pinwheel** | `#182747` | `#D37F0E` | `#3E5FA1` | `#FFB84D` |
| **Pinwheel HC** | `#182747` | `#D37F0E` | `#3E5FA1` | `#FFE0A3` |
| **Asterisk** | `#162E7A` | `#069FCA` | `#2E55D3` | `#47D4FF` |
| **Asterisk HC** | `#10225E` | `#069FCA` | `#2E55D3` | `#9EE8FF` |
| **Triskelion** | `#14523E` | `#42A574` | `#1F7055` | `#62D99D` |
| **Triskelion HC** | `#093223` | `#42A574` | `#1F7055` | `#A3F5C8` |
| **Path** | `#391868` | `#9B7EFB` | `#793ECB` | `#B49EFF` |
| **Path HC** | `#351563` | `#9B7EFB` | `#793ECB` | `#E2D9FF` |
| **Junction** | `#C14C4D` | `#E27174` | `#B83B3D` | `#FF9496` |
| **Junction HC** | `#540C10` | `#E27174` | `#A93C3E` | `#FFD5D6` |
| **Cross** | `#103F50` | `#0A9BE5` | `#24758D` | `#59C4FF` |
| **Cross HC** | `#0A2E3C` | `#0A9BE5` | `#206B82` | `#B6E8FF` |

## High-contrast & decorative tone rules

- **High Contrast:** Every capability family has `hc.light` and `hc.dark` pairs for use when internal region contrast is semantically important. All base/cutter pairs measure at least `4.5:1` internally and every foreground color meets at least `3:1` on its matched surface.
- **Monochrome (`mono-light` / `mono-dark`):** Base renders at `38%` surface/ink opacity (`#0B0F19` on white, `#FFFFFF` on dark) and cutter at `100%`. Monochrome is decorative only and must not be the sole semantic status indicator.
- **Grammar tone mixing (`toneMix`):** Decorative `quiet` (`8%`), `structure` (`19%`), and `layer` (`38%`) tones are deterministic sRGB channel mixtures between the approved surface and the family's theme base (or ink in monochrome).

## Interactive chromatic transformation

Switch between approved treatments (`light`, `dark`, `mono-light`, `mono-dark`, and HC pairs for every mark) to inspect live contrast ratios and mixed decorative tones.

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "palette",
  "initialFamily": "junction",
  "initialTheme": "light"
}
```

- Full measured contrast report: [`contrast-table.md`](/static/identity/rc.4/contrast-table.md)
