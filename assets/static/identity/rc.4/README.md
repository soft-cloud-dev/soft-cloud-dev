# Software Cloud identity system — 1.0.0-rc.4

**Status: engineering release candidate, not an approved corporate identity.**

Six marks, generated light/dark/mono SVGs, React component, typography CSS, native raster exports, and proposed product/capability registry. Read [Brand guidelines](docs/BRAND-GUIDELINES.md), [technical and visual audit](docs/AUDIT.md), [product mapping](docs/PRODUCT-MAPPING.md) and [changelog](CHANGELOG.md). View [the native-size specimen](docs/specimen.png).

## New in rc.4 — Geometric Grammar

Six source-derived families, each with four primitives, four modules, four patterns (including a constant-flow carrier) and one motion sequence. All 78 designs are available in six theme treatments (468 SVGs). Canonical rc.3 geometry, default colours, default marks and typography are retained; High Contrast palettes are added for all six marks. The existing corporate and product governance remains in force.

- [Full offline grammar specimen](docs/grammar-specimen.html) — theme selection, construction, applications, motion, optical sizing and typography.
- [Dark specimen](docs/grammar-specimen-dark.png) · [Light specimen](docs/grammar-specimen-light.png) · [Application studies](docs/grammar-applications.png).
- [Geometric Grammar specification](docs/GEOMETRIC-GRAMMAR.md) · [asset manifest](graphics/manifest.json) · [configuration](grammar.json).
- [Canonical verification rerun](docs/verify-canonical-rc4.txt) · [grammar verification](docs/verify-grammar-rc4.txt).

Use `make grammar` to regenerate the graphics and portable specimen, `make verify-grammar` to check them, and `make previews` to regenerate the review PNGs. Graphics are decorative only. Their tones, crops and motions do not change the rules for the canonical marks. The rc.3 native-size specimen and original verification reports are retained.

## Build and verify

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python -m playwright install chromium
make build
make verify
```

If using an installed Chromium, set `CHROMIUM_EXECUTABLE=/path/to/chromium`. Tested using Python 3.13, the pinned Python dependencies, and Chromium 144. Raster PNG comparisons are exact in the test browser; a different Chromium/OS may require regenerating and re-verifying the outputs. No network or file URL is needed by the browser raster tests.

Canonical inputs: `canonical-geometry.json` (geometry, source colour seeds, stencil policy), `typography.json` (type), `scripts/BrandMark.tsx.in` (component template), `scripts/gen.py` and `scripts/tokens.py`. `tokens.json`, `contrast-table.md`, `svg/`, `BrandMark.tsx`, `identity-system.css`, `typography.css` and `dist/` are generated. Do not edit generated files by hand. `archive/v1.0.0-rc.2/` contains the preceding source geometry, tokens, SVGs and the original and rerun verification reports.

## React usage (React 18+)

```tsx
import { BrandMark } from './BrandMark';
import './identity-system.css';
import './typography.css';

<section data-theme="dark" className="brand-surface">
  <BrandMark name="cross" size={48} title="Gateway" />
  <BrandMark name="junction" size={32} variant="hc" />
  <span className="brand-lockup" style={{'--mark-size': '48px'} as React.CSSProperties}>
    <BrandMark name="pinwheel" size={48} decorative />
    <span className="brand-wordmark">Software Cloud</span>
  </span>
</section>
```

The default theme is inherited; `light` (or legacy `color`), `dark`, and `mono` explicitly override it. CSS is required for inherited themes, motion and typography. `variant="hc"` is available for all six marks. Use `decorative` for a mark next to its name. `size` is the actual CSS-pixel square and must be at least 16; do not override it with CSS scaling. Multiple React roots must use distinct React `identifierPrefix` values, including SSR hydration. The one-animation-per-screen rule is an integration constraint; set `animated` on at most one mark in a visible view.

Full React 18 validation on a target machine:

```sh
npm install
npm run typecheck
NODE_PATH="$PWD/node_modules" \
REACT_UMD="$PWD/node_modules/react/umd/react.production.min.js" \
REACT_DOM_UMD="$PWD/node_modules/react-dom/umd/react-dom.production.min.js" \
python scripts/verify_integration.py .
```

This environment could not resolve the npm registry; the actual integration checks used a local React 16 renderer with a mocked `useId` solely to exercise rendered markup and CSS. No full typecheck, React 18 hook lifecycle, SSR/hydration, or multi-root ID certification is claimed. A modern React run remains a release gate.

## Static use

`svg/name.svg` (light), `svg/name-dark.svg` (dark), `svg/name-mono.svg` (dark ink), `svg/name-mono-dark.svg` (white ink). High Contrast ships as `name-hc.svg` and `name-hc-dark.svg`. Load via `<img>`, `<object>` or CSS background; choose the theme explicitly. Do not inline repeated copies of the standalone assets: their definition IDs are not unique and their viewport breakpoints are not element-scoped inline. Use React for inline artwork. The 16px fixed favicon SVGs and native 16/32/48px PNG/ICO files are in `dist/`; `dist/png/` has native PNGs for all marks in both colour themes. Favicon deployment is conditional on corporate-mark approval and target-browser testing.

Font files are not included. Self-host appropriately licensed Inter and JetBrains Mono at your own origin; see [font integration](docs/BRAND-GUIDELINES.md). The specimen is a raster review aid with system-font labels, not a normative typography render.
