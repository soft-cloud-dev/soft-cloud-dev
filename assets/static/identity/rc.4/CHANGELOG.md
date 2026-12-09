# Changelog

## Unreleased pattern revision — 2026-12-09

- Revised architecture, rhythm and lattice across the six families and four themes. Rhythm uses family-specific spacing on a staggered grid. Lattice uses the same mesh coordinates across families.
- Added rendered checks for base and accent exclusion in the architecture quiet zone, accent density and multiple visible tones. Updated the offline specimen and review PNGs.

## 1.0.0-rc.4 — 2026-12-06

- Added a separate, source-derived geometric grammar with 24 primitives, 24 modules, 18 patterns and 6 motion sequences, each in four treatments (288 SVGs).
- Added offline responsive specimen, application studies, optical size review, decorative motion playback and generated review previews.
- Added deterministic source/asset manifest, generation and browser verification scripts, and updated build targets.
- Preserved canonical rc.3 geometry, resolved colors, mark assets, React component, typography and product mapping byte-for-byte. Archived the rc.3 release metadata and original checksums.
- All 405 inherited checks and 335 additional grammar checks passed in Chromium 144. Existing governance, platform and React release gates remain open.

## 1.0.0-rc.3 — 2026-12-06

- Preserved every canonical base, cutter, rotation, viewBox, safe-area and reserved micro16 geometry from rc.2. No seventh mark or shape redesign.
- Proposed Cross teal-blue base: light `#103F50`, dark `#24758D`; retain original approved blue cutters. This is a pre-release colour-token change pending brand-owner approval.
- Replaced Junction's single HC palette with separate light/dark pairs, each meeting 3:1 against its matched surface and 4.5:1 internally.
- Closed the gap between the nominal 1px channel rule and the former 0.9px tolerance; conservative standalone interval widths now guarantee at least 1 CSS px for sizes >=16, with a continuous React formula.
- Fixed default theme inheritance, explicit light overrides, nested theme reset, inherited monochrome, HC CSS fallback, decorative accessible names, and size guard. Motion is now a one-shot hover animation; reduced motion suppresses it.
- Generated standalone light/dark/mono/HC SVGs, fixed 16px favicon SVGs, native PNGs and multi-resolution ICOs. Removed file-URL dependence and probe-file writes from verification.
- Added deterministic regeneration comparisons, real-pixel render tests, stronger contrast/HC gates, native favicon checks, and optional React browser integration tests.
- Added revised guidelines, product map, audit, specimen, and previous release archive. Corporate-mark approval remains blocked by recognition/reputation review; no product assignments are treated as approved.

## 1.0.0-rc.2 — supplied baseline

Six geometry definitions, corrected default palette, CSS/React and typography, 222 reported tests. Previous assets retained in `archive/v1.0.0-rc.2/`.
