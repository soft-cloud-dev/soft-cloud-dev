---
slug: design-system/components
title: Design System Components
description: Lit SSR Declarative Shadow DOM Web Awesome components, React BrandMark integration, and anywidget interactive islands.
---

# Components

:::{wa-callout} Genuine Lit SSR + DSD
:variant: brand
:appearance: outlined
Core documentation components (`wa-card`, `wa-callout`, `wa-button`, `wa-icon`) render with genuine `@lit-labs/ssr` Declarative Shadow DOM during build post-processing (`scripts/lit-ssr-transform.mjs`).
:::

## Component tiers

| Tier | Runtime mechanism | Examples | Where used |
| --- | --- | --- | --- |
| **Typed SSR Core** | MyST plugin + Lit SSR (`did-ssr`) | `wa-card`, `wa-callout`, `wa-button`, `wa-icon` | Handbook, guides, identity callouts |
| **Catalog Interactive** | Self-hosted `{anywidget}` (`webawesome-demo.mjs`) | 87 Web Awesome Core components | `/components/*` catalog |
| **Identity Interactive** | Self-hosted `{anywidget}` (`identity-lab.mjs`) | Geometric Identity Laboratory | `/identity/specimen`, `/identity/*` |
| **React Inline Marks** | TypeScript component (`BrandMark.tsx`) | `<BrandMark name="cross" size={48} />` | React 18+ SoftCloud web apps |

## React `BrandMark` contract

Standalone SVGs in `/static/identity/rc.4/svg/` should be loaded via `<img>`, `<object>`, or CSS `url(...)` — never pasted inline multiple times because their `<mask id>` values are not root-scoped. For inline React artwork, use [`BrandMark.tsx`](/static/identity/rc.4/BrandMark.tsx):

```tsx
import { BrandMark } from '@softcloud/identity/BrandMark';
import '@softcloud/identity/identity-system.css';
import '@softcloud/identity/typography.css';

<section data-theme="dark" className="brand-surface">
  <BrandMark name="cross" size={48} title="Browser Gateway" />
  <BrandMark name="junction" size={32} variant="hc" />
</section>
```

- [Complete Web Awesome Component Catalog](../components/index.md)
- [Web Awesome Authoring Guide](../components/authoring-guide.md)
