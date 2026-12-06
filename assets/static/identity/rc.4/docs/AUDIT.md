# Technical audit and visual identity review

**Scope:** supplied identity-system ZIP and nine-page Brand Guidelines v1.0.0-rc.2, dated 6 December 2026. Comparison against actual source, browser-rendered SVGs, native PNGs and generated component/CSS. No changes were made to the original archive. The rc.2 report claims 222 checks; a rerun in Chromium 144, using data URLs instead of blocked local file URLs, independently returned 222 passes. This was insufficient coverage for several normative requirements.

## Findings and disposition

| ID | Severity | rc.2 finding | rc.3 disposition |
|---|---|---|---|
| A01 | High | Pinwheel/Cross share near-identical light navy bases and identical dark navy. Guideline p.2 flags 16px collision. | Cross base becomes teal-blue; remains conditional on human recognition testing. |
| A02 | High | React default `theme='color'` did not implement clear inherited/explicit-light semantics; monochrome ancestor did not consistently apply opacity to React. | `inherit` default, explicit light/dark/mono and complete variable reset; verified browser CSS. |
| A03 | High | Single HC pair did not meet 3:1 against both matched surfaces: old cutter 2.27:1 on white; base 1.84:1 on dark. Old verifier tested internal pair only. | Theme-specific HC; 4.77:1 / 4.63:1 pairwise, each constituent ≥3:1 on its matching surface. |
| A04 | High | Guideline pp.6–7 calls for ≥1px but standalone steps could reach 0.91px; verifier accepted nominal ≥0.9. | Conservative standalone steps, continuous React formula, size guard and ≥1 CSS px nominal gate. Actual physical AA caveat documented. |
| A05 | Medium | No dark standalone variants, empty dist directory, no native favicon PNGs or ICO. | 26 standalone SVGs, 84 native mark PNGs, 2 fixed favicon SVGs, 6 favicon PNGs, 2 ICOs. |
| A06 | Medium | SVG mask IDs repeat when inlined; original docs suggested pasting directly. `useId` uniqueness across multiple React roots not addressed. | Static SVGs external only, React for inline; document unique identifierPrefix for independent roots. Modern runtime test pending. |
| A07 | Medium | `aria-hidden` could coexist with `aria-label`/title; decorative marks had no explicit prop. | Decorative prop and hidden-label handling; tested markup. |
| A08 | Medium | CSS claimed arbitrary dark surfaces ≤#121826, while guideline pp.5,9 permits exactly white and #0B0F19; wording implied every theme token passes on both. | Matched-surface rule only; no extra surfaces. |
| A09 | Medium | Monochrome 38% opacity can fail non-text contrast; photo use cannot be inferred from ink colour alone. | Decorative-only limitation, composited contrast requirement and text alternative; preserve visual mono recipe. |
| A10 | Medium | Verification compared cutter strings, not full byte reproducibility; wrote probes into source and depended on file URLs; legacy typography scale breakpoint included 640px. | Regenerate and byte-compare generated assets; no probe files; actual contrast, channel and native raster tests; breakpoint <640. |
| A11 | Medium | Lockup ratios documented but not applied in CSS; typography font assets unavailable. | Lockup/metrics/prose CSS and font-hosting instructions. Cap-height and Inter visual verification pending. |
| A12 | Medium | Motion was hover transition with a reverse movement on mouseleave; reduced motion existed but no actual DOM test. | Single-step hover animation, matched mask/cutter, reduced-motion browser test. One-mark-at-a-time enforced by host integration, not global JS. |
| A13 | High | Four hooked arms of Pinwheel's cutter can evoke a historically sensitive hooked-cross/swastika association, especially monochrome or small. Corporate mark had never been approved. | Flag as corporate approval blocker; no geometry changed. Neutral unprimed recognition and cultural review required before corporate release. |
| A14 | Medium | 16px/4.2mm print and browser favicon behavior not tested by original suite. | Native 16px Chromium export inspected; 16px base antialiased (peak alpha 244), not fully opaque; print and browser UI remain target tests. |

## Visual review

The six-mark specimen is generated from actual native assets, not an illustration. The two-layer stencil language is coherent: flat colours, consistent channel, shared 512-unit construction and rotational symmetry. Asterisk, Triskelion, Path and Junction have clearly different geometrical silhouettes and semantic roles. Junction preserves the crimson/coral networking identity. Cross's teal-blue base improves colour separation from the corporate navy; the two remain diamond-based, so colour alone is not proof of distinctiveness under grayscale, colour-vision deficiency or actual favicon context.

Pinwheel is structurally appropriate for orchestration, but the hooked-arm visual association is material. Keep it a corporate candidate, not an approved sign. Recommend a blinded association test at 16/32/128px in light, dark and monochrome, plus review of cross-cultural and trademark considerations. Do not silently substitute Asterisk or change the artwork; either decision is a separate brand-owner decision. If approval fails, explore non-hooked orchestration geometry as a separate versioned concept. No consumer perception, trademark clearance, or actual print testing was performed.

At 16px the channel and internal details are visually compressed even with correct nominal width. Use larger sizes for meaningful functional graphics. The PNG specimen's typography uses local system-font labels; it is not a canonical Inter/JetBrains Mono lockup test.

## Verification boundaries

See `verify-report.txt` for the final exact shipped-package asset test run and `integration-report.txt` for separate browser CSS/JSX smoke evidence. The verifier measures rendered light SVGs at 21 sizes with supersampling, native 1x variants, all default native PNGs and native ICO frames; checks generated bytes, resolved tokens and text contrast. It uses a 2 supersampled-pixel anti-aliasing tolerance, not an assertion of a full clear physical pixel at every location. It does not certify screen-reader behavior, WCAG compliance of the entire host app, every DPR, print reproduction, cross-browser favicon chrome or human mark recognition.

React source was transpiled and exercised through locally available React 16.0 with a mocked `useId`; npm registry DNS was unavailable. The 19 browser integration checks passed for computed fills, theme scope, markup accessibility, nominal sizing and motion, but modern React 18+ typecheck, actual `useId`, SSR/hydration and multiple root integration remain gates. The package includes commands to reproduce with React 18.3. No public deployment or approval was performed.

## Release decision

Accept as an engineering release candidate only. Before stable v1.0.0: confirm corporate symbol, approve Cross palette and proposed product map, verify actual deployed React/fonts/lockups and target-browser favicons, confirm print minimum, then rerun the exact build and verification. Retain the original geometry and archive for traceability.
