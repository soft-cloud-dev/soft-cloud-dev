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
| **Asterisk** | `#162E7A` | `#069FCA` | `#2E55D3` | `#47D4FF` |
| **Triskelion** | `#14523E` | `#42A574` | `#1F7055` | `#62D99D` |
| **Path** | `#391868` | `#9B7EFB` | `#793ECB` | `#B49EFF` |
| **Junction** | `#C14C4D` | `#E27174` | `#B83B3D` | `#FF9496` |
| **Junction HC** | `#540C10` | `#E27174` | `#A93C3E` | `#FFD5D6` |
| **Cross** | `#103F50` | `#0A9BE5` | `#24758D` | `#59C4FF` |

## High-contrast & decorative tone rules

- **Junction HC:** Standard `junction` has low internal contrast (`1.55:1` light) and is decorative between its base and cutter. When internal regions distinguish policy or routing meaning, use `junction-hc` (`4.77:1` light, `4.63:1` dark internal contrast) alongside a visible text label.
- **Monochrome (`mono-light` / `mono-dark`):** Base renders at `38%` surface/ink opacity (`#0B0F19` on white, `#FFFFFF` on dark) and cutter at `100%`. Monochrome is decorative only and must not be the sole semantic status indicator.
- **Grammar tone mixing (`toneMix`):** Decorative `quiet` (`8%`), `structure` (`19%`), and `layer` (`38%`) tones are deterministic sRGB channel mixtures between the approved surface and the family's theme base (or ink in monochrome).

## Interactive chromatic transformation

Switch between approved treatments (`light`, `dark`, `mono-light`, `mono-dark`, and `HC pair` for Junction) to inspect live contrast ratios and mixed decorative tones.

```{anywidget} ../widgets/identity-lab.mjs
{
  "mode": "palette",
  "initialFamily": "junction",
  "initialTheme": "light"
}
```

- Full measured contrast report: [`contrast-table.md`](/static/identity/rc.4/contrast-table.md)
