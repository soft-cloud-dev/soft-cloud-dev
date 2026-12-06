---
slug: identity/typography
title: Typography
description: Inter and JetBrains Mono type scale, responsive clamps, wordmark lockup ratios, and self-hosted font rules.
---

# Typography

:::{wa-callout} Self-hosted font policy
:variant: neutral
:appearance: outlined
No third-party font files are bundled inside `/static/identity/rc.4/`. Consuming applications must self-host licensed **Inter** (`400–700`) and **JetBrains Mono** (`400–500`) WOFF2 assets with `font-display: swap`. Tokens are published in [`typography.json`](/static/identity/rc.4/typography.json) and [`typography.css`](/static/identity/rc.4/typography.css).
:::

## Type scale tokens

| Token | Size / Line (px) | Weight | Tracking | Intended use |
| --- | ---: | ---: | ---: | --- |
| `hero` | `60 / 64` | `600` | `-0.02em` | Landing hero (`display` below `640px`) |
| `display` | `48 / 56` | `600` | `-0.02em` | Section opener (`h1` below `640px`) |
| `h1` | `38 / 46` | `600` | `-0.02em` | Page title |
| `h2` | `30 / 38` | `600` | `-0.015em` | Section heading |
| `h3` | `24 / 32` | `600` | `-0.01em` | Subsection heading |
| `lead` | `20 / 30` | `400` | `0` | Introductory paragraph |
| `body` | `16 / 24` | `400` | `0` | Default prose (`60–75` chars/line) |
| `small` | `14 / 20` | `400` | `0` | Secondary copy & dense tables |
| `caption` | `12 / 16` | `500` | `+0.02em` | Captions & legal notices |
| `label` | `12 / 16` | `600` | `+0.06em` | Uppercase metadata (`≤8` words) |
| `code` | `14 / 20` | `400` | `0` | `JetBrains Mono` hostnames, logs, IPs |

## Wordmark lockup proportions

For a mark height `M ≥ 24px` (use standalone mark alone below `24px`):

- **Cap height:** `0.4375 × M`
- **Wordmark font size:** `(0.4375 / 0.727) × M ≈ 0.601788 × M` (`38.5px` at `M = 64px`, `28.9px` at `M = 48px`)
- **Horizontal gap:** `0.375 × M`
- **External clear space:** `0.5 × M`
- **Font weight & tracking:** `600`, `-0.02em`, `text-box-trim: trim-both; text-box-edge: cap alphabetic`

## Paired text surfaces (`≥ 4.5:1` WCAG AA)

| Surface | Primary text | Secondary text |
| --- | --- | --- |
| Light `#FFFFFF` | `#0B0F19` | `#4B5565` |
| Dark `#0B0F19` | `#E8ECF4` | `#A3ADBF` |

```css
@font-face {
  font-family: 'Inter';
  src: url('/fonts/inter-variable.woff2') format('woff2');
  font-weight: 400 700;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'JetBrains Mono';
  src: url('/fonts/jetbrains-mono-variable.woff2') format('woff2');
  font-weight: 400 500;
  font-style: normal;
  font-display: swap;
}
```
