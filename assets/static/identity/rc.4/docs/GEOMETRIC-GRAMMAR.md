# Geometric Grammar — v1.0.0-rc.4

**Status: proposed decorative extension.** Canonical rc.3 artwork, mask channels, colors, product assignments and approval gates are inherited without modification. This specification adds a separate graphic vocabulary, not new trademarks.

## 1. Asset hierarchy

| Level | Role | Asset |
|---|---|---|
| L0 | Construction | Canonical 512-unit source, origin (256,256), symmetry and approved palette |
| L1 | Identifier | Existing canonical mark in `svg/`; unchanged rules apply |
| L2 | Primitive / fragment | `field`, `facet`, `branch`, `contour` |
| L3 | Module | `fragment`, `sequence`, `frame`, `scale` |
| L4 | Pattern | `architecture`, `rhythm`, `lattice` |
| L5 | Composition | Specimen application studies: access, documentation, publication |
| L6 | Motion | One explicitly activated decorative sequence per family |

## 2. Source-derived geometry

All coordinates come from `canonical-geometry.json` rc.3. The four primitive assets retain its 512×512 frame. They are **not alternative mark files**.

- **Field:** complete canonical base polygon or circle, without a cutter.
- **Facet:** intersection of the source base and an angular sector through (256,256) whose angle is 360° divided by the symmetry order. Circle facets retain the exact source radius.
- **Branch:** the same sector intersected with the canonical polygon cutter; Triskelion instead uses its exact authored blade path. Clipping is performed against the two sector half-planes, with deterministic six-decimal coordinate serialization.
- **Contour:** the source base outline, 8 units wide, no fill. Round outline joins are decorative; they do not alter canonical geometry.

The sector axis is an authoring choice in `grammar.json`, not an alteration to the canonical mark. All layout transformations use uniform scaling, translation, rotation and viewport cropping. Source facets and branches may be enlarged or cropped in compositions. Do not combine them to imitate an alternate logo. Avoid reassembling complete cutters or grouping fragments in a way that suggests a second primary mark.

| Family | Sector axis (SVG clockwise from +x) | Symmetry step | Spatial cue | Motion |
|---|---:|---:|---|---|
| Pinwheel | −62° | 90° | Rotated planes, angular fragments | Quarter turn |
| Asterisk | 90° | 72° | Pentagonal contours, radial branches | Radial release |
| Triskelion | −55° | 120° | Circular fields, swept blades | Arc sweep |
| Path | −90° | 180° | Hexagonal facets, segmented channels | Transit |
| Junction | 0° | 120° | Triangular fields, three-way channels | Branch out |
| Cross | −45° | 90° | Diamond fields, diagonal exchange | Convergence |

Pinwheel geometry and every proposed use remain subject to the existing cultural and recognition review. Cross and Pinwheel share a diamond field; distinguish their derived branch geometry and never rely on shape or color alone for functional classification.

## 3. Composition grammar

**Modules (720×480):** `fragment` emphasizes cropped geometry, `sequence` arranges separate elements directionally, `frame` reserves a content area between peripheral elements, and `scale` contrasts large planes with a smaller fragment. These are starting points, not content containers; place text on a separate approved surface if contrast is uncertain.

**Patterns (1440×810):**

| Pattern | Construction | Intended use |
|---|---|---|
| Architecture | Asymmetric, large cropped fields, facets and branches; peripheral full-strength accents | Access screens, title surfaces, hero backgrounds |
| Rhythm | Staggered repetition of source fields and rotated fragments | Editorial covers, section banners, community or research graphics |
| Lattice | Low-contrast repeated base contours with occasional fragments | Documentation, diagrams and quiet backgrounds |

The architecture pattern reserves x=440–1000, y=180–630 in its native canvas. This rectangle contains no full-strength accent or base pixels in the tested renders; quiet structural tones may cross it. This is a geometric rule, **not** an assurance of text contrast, readability after responsive cropping, or all-pixel exclusion under arbitrary resampling. Use an opaque content surface (white or #0B0F19), never transparent fields or controls directly over the pattern. If background-size: cover crops the canvas, reposition and inspect the actual viewport. The full-strength accent coverage varies by family (approximately 10–23% in the tested native architecture renders); the verifier also requires 1–25% accent coverage for rhythm and 0.2–6% for lattice (exclusive bounds).

## 4. Chromatic treatments

Four variants are exported: `light`, `dark`, `mono-light`, `mono-dark`. Use the resolved rc.3 base and cutter colors, not the original unadjusted seeds. The decorative accent uses the cutter color. The canonical mark may not be recolored. The red authentication reference is interpreted via Junction's existing red/coral palette; Pinwheel remains navy/brass. No custom red Pinwheel variant is approved or generated.

Decorative structural tones are deterministic sRGB channel mixtures of the approved surface and the theme base (8%, 19%, 38% source pigment). In monochrome, the base is a 38% surface/ink mixture and the accent is full ink. These derived tones are expressly **decorative**, not additional canonical mark colors, text colors, state indicators or functional diagram colors. They need not meet 3:1. Keep the existing rules for approved logo colors and accessible functional content. Do not infer the meaning of an element from hue alone.

Primitives have transparent backgrounds; modules, patterns and motion assets are opaque on their declared theme surface. Use the matching theme for transparent primitives.

## 5. Motion and integration

The six sequences animate separate derived pieces, not canonical identifiers. Duration 900 ms, easing `cubic-bezier(.22,1,.36,1)`, one iteration. The static end state is the default. Do not autoplay or loop. Respect `prefers-reduced-motion` and allow only one active sequence per view. The standalone motion SVG has a `#play` target; the offline specimen uses scoped inline SVG and an explicit Play button because image-document fragment animation behavior varies across embedding modes. If integrating inline, namespace IDs and keyframes per instance (including across multiple copies of the same family); remove the previous active state before playing another. Do not use a motion asset for a loading or progress indicator without independent state semantics.

The existing 520 ms canonical mark hover remains unchanged. It is separate from the decorative motion library. The single-animation-per-screen constraint applies across both libraries.

```html
<!-- Non-interactive decorative artwork; keep identifying text outside the image. -->
<section class="access-panel" data-theme="dark">
  <img src="graphics/dark/junction/pattern/architecture.svg" alt="">
  <div class="brand-surface">Network access</div>
</section>
```

```css
.access-panel { position: relative; isolation: isolate; overflow: hidden; min-height: 28rem; display: grid; place-items: center; }
.access-panel > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -1; }
.access-panel > .brand-surface { background: #0B0F19; color: #E8ECF4; padding: 2rem; }
```

## 6. Source and regeneration

`grammar.json` defines roles, families, treatments, output sizes, tone ratios and motion rules. `scripts/gen_grammar.py` derives the artwork using only the Python standard library. `graphics/manifest.json` records path, family, role, theme, dimensions and SHA-256 per asset plus source geometry and resolved palette digests. `scripts/gen_specimen.py` creates the self-contained HTML specimen. No remote resources or font files are required; the fallback type rendering is a review aid rather than typography certification.

```sh
make grammar           # SVGs, manifest, offline HTML
make verify-grammar    # integrity, browser and responsive checks
make previews          # same checks plus regenerated review PNGs
```

`docs/grammar-specimen.html` is the full offline specimen (four treatments, six families, construction diagrams, application examples, motion, optical sizes and typography/lockups). `docs/grammar-specimen-dark.png`, `docs/grammar-specimen-light.png`, and `docs/grammar-applications.png` are review previews. `docs/specimen.png` remains the inherited native-size rc.3 mark review. No new fonts are distributed.

## 7. Release gates

- Preserve canonical files byte-for-byte; see `archive/v1.0.0-rc.3/SHA256SUMS` and the rc.4 verification reports.
- No new corporate or capability marks, no new product assignments and no production deployment authorized by this release.
- Pinwheel corporate approval, target React 18 validation/typecheck, real Inter integration, print tests, cultural recognition, and Safari/Firefox/device validation remain open from rc.3.
- New decorative art requires owner visual approval and real-product responsive/contrast testing. Chromium verification demonstrates the supplied specimen only. Direct file/standalone data navigation was blocked in the test environment; motion selectors were tested using isolated inline SVG and actual specimen playback. Standalone embedding behavior outside that context is not certified.
