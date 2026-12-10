# Changelog

## Unreleased High Contrast extension — 2026-12-10

- Added `hc.light` / `hc.dark` palettes for pinwheel, asterisk, triskelion, path and cross (Junction already had them). Every HC colour is at least 3:1 on its surface and every HC pair at least 4.5:1. Pending brand-owner approval.
- `variant="hc"` now works for all six marks; added `svg/name-hc.svg` and `svg/name-hc-dark.svg`.
- Grammar gains `hc-light` and `hc-dark` treatments: 468 decorative SVGs in six treatments.
- Geometry and default light/dark colours are unchanged from rc.3; the verifier checks this.

## Unreleased pattern revision — 2026-12-09

- Added the reusable constant-flow pattern (`flow`) as a fourth pattern per family: 24 patterns, 312 decorative SVGs in four treatments. 12 s linear loop, explicit activation only (`#play` fragment or specimen toggle), one active animation per view, static under `prefers-reduced-motion`.
- Flow loops seamlessly by construction: the drift vector is an integer combination of the staggered lattice basis (240,0)/(120,135) and the rotation phase derives from the translation-invariant `vi*j - vj*i`. Peripheral rotors turn by exactly one symmetry step. Flow keeps full-strength accent and base out of the quiet zone, in mono themes too (no `layer` tone in the carrier).
- Verifier: the loop-seam check applies the end state statically and compares it with the start frame (an infinite animation set to `currentTime = duration` wraps to progress 0, so that comparison proves nothing); it also asserts the keyframe end matrices equal the declared vector and step. Restored the three-tone check for rhythm and lattice.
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
