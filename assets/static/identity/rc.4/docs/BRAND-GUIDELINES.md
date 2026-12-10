# Brand Guidelines v1.0.0-rc.4

**Hierarchy, typography, colour, geometry and usage** · 6 December 2026  
Engineering release candidate; brand-owner sign-off pending. This extends rc.3 with a proposed decorative graphic grammar, not as approval to deploy the corporate identity. Canonical rc.3 rules below are inherited unchanged.

## 1. Brand hierarchy

| Tier | Mark | Capability semantics | Primary usage |
|---|---|---|---|
| 0 (proposed) | Pinwheel | Orchestration and engines | Corporate header, legal/press materials, publisher avatar, portfolio. Hold pending corporate-mark review. |
| 1 | Asterisk | Intelligence and discovery | AI, search, semantic discovery and synthesis. |
| 1 | Triskelion | Lifecycle and flow | Build, delivery, CI/CD, iteration, continuous operations. |
| 1 | Path | Routing and transit | Data pipelines, corpus movement, state transitions. |
| 1 | Junction | Decision and branching | Policy, rules, merge/split and routing logic. |
| 1 | Cross | Exchange and validation | Gateways, security, identity and verification. |
| 2 | None | Feature or module | Plain text or wordmark only; no new artwork. |

Capability marks are a shared classification vocabulary, not six exclusive product trademarks. An individual product retains its natural name; do not invent a seventh mark. Do not use a capability mark as the company mark. See `PRODUCT-MAPPING.md` for proposed assignments, including independent-brand and third-party exceptions.

### Lockups and clear space

- One primary mark per surface. An endorsed lockup and an equal-size portfolio grid are the only exceptions. A product surface uses the capability mark; corporate endorsement is secondary, not a second primary brand.
- Standalone mark: clear space 0.25 M on all sides. Wordmark lockup: 0.5 M; endorsed group: 0.5 M externally and 0.5 M between the capability mark and corporate mark. M denotes the artwork box height, not its painted bounding box.
- Primary lockup: natural-case product name in Inter 600, tracking −0.02em. Cap height 0.4375 M; font size 0.4375/0.727 M ≈ 0.602 M; horizontal gap 0.375 M; align cap-height centre to mark centreline. At M=64: font size 38.5px, gap 24px, clear space 32px. Minimum M=24; below that use the mark alone (minimum 16).
- Endorsed lockup: capability mark at M, corporate mark at M/2 with a 1px rule and “by Software Cloud”. For an endorsed wordmark group use M≥48 so the secondary lockup also reaches its 24px minimum. Until corporate-mark approval, use a plain text endorsement instead of the Pinwheel.
- Portfolio grid: equal sizes and spacing; original colours only. Never merge/overlay marks or use them as a compound symbol. In CSS, `.brand-lockup` implements gap, type size and padding; cap-height trimming depends on browser support and must be verified with actual Inter, not fallback fonts.

## 2. Typography

Inter for brand/interface text (400, 500, 600, 700), JetBrains Mono for code, hostnames, IPs, IDs and logs (400, 500). Self-host licensed WOFF2 assets; no font files are bundled. Use `font-display: swap`. If using variable Inter, preload its one Roman variable file once (covering both 400 and 600); if using static fonts, preload only 400 and 600. Never preload both approaches. Fallbacks and tokens are in `typography.json` and generated `typography.css`.

| Token | Size/line (px) | Weight | Tracking | Use |
|---|---:|---:|---|---|
| hero | 60/64 | 600 | −0.02em | Landing hero only |
| display | 48/56 | 600 | −0.02em | Section opener |
| h1 | 38/46 | 600 | −0.02em | Page title |
| h2 | 30/38 | 600 | −0.015em | Section |
| h3 | 24/32 | 600 | −0.01em | Subsection |
| lead | 20/30 | 400 | 0 | Introduction |
| body | 16/24 | 400 | 0 | Default |
| small | 14/20 | 400 | 0 | Secondary/table |
| caption | 12/16 | 500 | +0.02em | Captions/legal |
| label | 12/16 | 600 | +0.06em | Uppercase, ≤8 words |
| code | 14/20 | 400 | 0 | Mono |

Below 640px viewport width, hero becomes display and display becomes h1. Reserve 700 for emphasis within body copy. Left-align running text in the applicable writing direction; target 60–75 characters per line; use tabular numbers for metrics. Use primary/secondary text tokens only on their declared surfaces; all four meet 4.5:1.

| Surface | Primary | Secondary |
|---|---|---|
| White #FFFFFF | #0B0F19 | #4B5565 |
| Dark #0B0F19 | #E8ECF4 | #A3ADBF |

Example host application font declarations (supply your own licensed files):

```css
@font-face { font-family: Inter; src: url('/fonts/inter-variable.woff2') format('woff2'); font-weight: 400 700; font-style: normal; font-display: swap; }
@font-face { font-family: 'JetBrains Mono'; src: url('/fonts/jetbrains-mono-variable.woff2') format('woff2'); font-weight: 400 500; font-style: normal; font-display: swap; }
```

## 3. Colour and accessibility

| Mark | Light base | Light cutter | Dark base | Dark cutter |
|---|---|---|---|---|
| Pinwheel | #182747 | #D37F0E | #3E5FA1 | #FFB84D |
| Asterisk | #162E7A | #069FCA | #2E55D3 | #47D4FF |
| Triskelion | #14523E | #42A574 | #1F7055 | #62D99D |
| Path | #391868 | #9B7EFB | #793ECB | #B49EFF |
| Junction | #C14C4D | #E27174 | #B83B3D | #FF9496 |
| Cross | #103F50 | #0A9BE5 | #24758D | #59C4FF |
| Pinwheel HC | #182747 | #D37F0E | #3E5FA1 | #FFE0A3 |
| Asterisk HC | #10225E | #069FCA | #2E55D3 | #9EE8FF |
| Triskelion HC | #093223 | #42A574 | #1F7055 | #A3F5C8 |
| Path HC | #351563 | #9B7EFB | #793ECB | #E2D9FF |
| Junction HC | #540C10 | #E27174 | #A93C3E | #FFD5D6 |
| Cross HC | #0A2E3C | #0A9BE5 | #206B82 | #B6E8FF |

Only white `#FFFFFF` and dark `#0B0F19` are approved for colour artwork. Each base and cutter meets ≥3:1 against its **matching** theme surface, not necessarily both surfaces simultaneously. Text meets ≥4.5:1. This is an internal standard beyond the logotype exemption; status indicators and functional graphics are not automatically exempt. `contrast-table.md` records actual ratios. Do not approve grey or arbitrary dark surfaces without retuning and verification.

The transparent channel separates the two fills. Standard base/cutter pairs may have internal contrast <3:1 (e.g. Junction light 1.55:1). If internal parts convey separate meaning, use the High Contrast variant (every HC pair is at least 4.5:1 internally; see `contrast-table.md`) or another separately verified functional symbol, and accompany meaning with a text label. Do not rely on hue alone to convey product, policy or status.

Monochrome is a decorative treatment: base `currentColor` at 38% opacity, cutter at 100%; external files fix ink to #0B0F19 (light) or #FFFFFF (dark). Composited 38% opacity is not guaranteed to meet 3:1, including on white. Do not use the mono mark as the sole functional/status cue. On print/photos, check the actual local background and alpha-composited contrast; if unreadable use a solid approved backing surface or omit the mark. No tints, gradients, shadows or arbitrary recolouring.

## 4. Geometry and minimum size

Canonical viewBox 512×512, origin (256,256), safe area 36–476, radial envelope ≤220. Preserve the six supplied base and cutter geometries. Reserved `micro16` metadata is unchanged but not rendered by this release. The smallest supported mark is 16 CSS px; approximately 4.2 mm at 96dpi equivalent, not a tested print minimum. M is CSS display box size; physical device pixels depend on device pixel ratio.

React: `max(24, 1024 / size)` mask stroke in viewBox units. Channel = stroke × size / 1024. Standalone SVGs use conservative viewport steps (each interval's lower edge is covered):

| Size (CSS px) | Mask stroke |
|---|---:|
| 16–20 | 64 |
| >20–24 | 52 |
| >24–28 | 43 |
| >28–32 | 37 |
| >32–40 | 32 |
| >40–43 | 26 |
| >43 | 24 |

All nominal channels are ≥1 CSS px for size≥16. Anti-aliasing may partially cover physical pixels; nominal width is not proof of a fully transparent physical-pixel strip. Inspect native exports at 16/32px and use 24px+ for functional icons when feasible. No cropping, scaling out of aspect ratio, mirror, static rotation, stencil filling, shadows, or CSS overriding the declared size. No unsupported sizes below 16.

## 5. Motion and accessible names

Opt-in hover only, one animated mark per visible screen (host application rule). Rotate mask and cutter together by one symmetry step: Pinwheel 90°, Asterisk 72°, Triskelion 120°, Path 180°, Junction 120°, Cross 90°. Base remains fixed. Duration 520ms, cubic-bezier(0.22, 1, 0.36, 1), single iteration; endpoint is geometrically equivalent, no loop. Early hover exit cancels the animation. No movement with reduced-motion preference.

Standalone identifying marks require meaningful `<img alt="...">`; decorative marks beside their own visible name use `alt=""`. React uses `role="img"` and accessible label for identifying marks; `decorative` or `aria-hidden` suppresses title and name when adjacent to visible text. Do not use a mark alone as an unlabeled button.

## 6. Integration and release

Canonical data inputs: `canonical-geometry.json` (source geometry, colour seeds, channel) and `typography.json` (type); `tokens.json` is the generated resolved palette. Generator source/template are also versioned. Regenerate through `make build`. Verify with `make verify`; run React typecheck and integration test in the actual target app. See README for commands and platform limitations.

Use theme-specific static assets via img/object/background. Do not paste duplicate standalone SVGs inline: repeated IDs and viewport-scoped media queries are unsafe. Use the generated React component for inline artwork. A fixed-size favicon SVG is intended for 16px; choose separately generated native PNG/ICO sizes when appropriate. Keep previous versions for audit.

## 7. Governance and release gates

Corporate Pinwheel is still a proposal, not approved for public/legal/publisher use. The visual review flags a possible unintended hooked-cross association; run neutral, unprimed recognition testing and cultural/reputational review before sign-off. Cross teal-blue is a proposed hue fix; its shared diamond silhouette still requires grayscale and small-size testing. Product mapping is a proposal, not a decision on product ownership or current production branding. Keep only the two approved surfaces. Confirm print minimum and target Safari/Firefox/Chromium/mobile favicon behavior. Complete modern React integration/typecheck, font self-host and typography/lockup checks on deployed surfaces.

Version rules remain: geometry change → major after stable release; colour/surface change → minor; nonvisual tooling/docs → patch. During 1.0.0 pre-release development, rc.2 → rc.3 contains colour and channel-policy corrections without editing canonical silhouettes; this is not a stable-release versioning precedent. Release only with all engineering and governance gates satisfied.

## 8. Decorative graphic grammar (rc.4)

See [Geometric Grammar](GEOMETRIC-GRAMMAR.md) for the separate 468-asset library, source derivation, pattern placement, decorative-only tones, motion and release gates. The prohibition on tinting, cropping, rotating, recoloring or recombining canonical marks still applies. These operations are allowed only for explicitly separate, non-identifying derived artwork under the grammar rules. The two approved mark surfaces, product mapping and corporate hold remain unchanged.
