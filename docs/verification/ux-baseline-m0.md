# M0 Baseline Record — SoftCloud Executable Handbook (UX-01–UX-10)

- **Captured date**: 2026-12-29
- **Baseline commit SHA**: `30a25d2dc202b1716e3deb005b52df0d6a748dea` (`origin/main` fast-forward)
- **Branch**: `softcloud_handbook_ux_implementation`
- **Target host**: macOS `arm64`, Node `22.22.2`, CPython `3.12.14` (`.venv` installed with exact pinned versions from `requirements.lock`; CI hash-verified Linux `x86_64` lockfile remains unchanged)
- **Playwright browsers cached**: Chromium (`chromium-1255`), WebKit (`webkit-2395`)

## Unchanged Identity & Narration Boundaries

- `assets/static/identity/rc.4/` — frozen, byte-identical. Verified at M0 baseline:
  `[OK] Verified 621 rc.4 identity assets (36 canonical marks, 468 grammar SVGs, deterministic math & WCAG contrast)`.
- Active offline narration manifests (SHA-256 locked, sources untouched):
  - `audio/introduction/manifest.json` + `audio/{pl,de,es,fr}/introduction/manifest.json`
  - `audio/projects-linux/manifest.json`
  - `audio/projects-freeipa/manifest.json`
  - `audio/readme/manifest.json` (README.md not modified; Overview shell rendered by `tools/render_overview_pages.py`)
- `projects.md` already has a superseded manifest handled progressively by `is_page_narration_current` in `tools/build_locales.py`.
- `notebooks/experiment.ipynb`, `projects/registries.md`, and `design-system/component-architecture.md` have no audio manifests.

## Baseline Pre-Build Gate Output

- `node scripts/check-node-dependencies.mjs`: PASS (`7` dependencies verified on Node `22.22.2`)
- `BASE_URL="" .venv/bin/python tools/check_profile.py`: PASS (`133` TOC files across `5` locales)
- `node scripts/check-security-parity.mjs`: PASS (`49` corpus cases)
- `.venv/bin/python scripts/verify-identity-assets.py`: PASS (`621` `rc.4` assets)

## Route Inventory (5 Locales)

Enabled locales: `en` (`""`), `pl` (`"/pl"`), `de` (`"/de"`), `es` (`"/es"`), `fr` (`"/fr"`).

| Route | Source | Current H1 / Nav Title | Target Canonical Title (UX-04) |
| --- | --- | --- | --- |
| `/` (`/<loc>/`) | `tools/render_overview_pages.py` | Executable Handbook | Executable Handbook |
| `/guides/` | `guides.md` | Guides | Guides |
| `/notebooks/` | `notebooks.md` | Computational Notebooks | Computational Notebooks |
| `/experiment/` | `notebooks/experiment.ipynb` | Computational Verification / Python verification | Verify your Python environment |
| `/projects/` | `projects.md` | Systems & Laboratories | Projects |
| `/projects/registries/` | `projects/registries.md` | Internet Registries (NSDB & RIRDB) / Internet Registries | Internet Registries (NSDB & RIRDB) |
| `/projects/linux/` (alias `/linux/`) | `projects/linux.md` | SoftCloud Node Linux | SoftCloud Node Linux |
| `/projects/freeipa/` (alias `/freeipa/`) | `projects/freeipa.md` | FreeIPA Identity & Directory | FreeIPA Identity & Directory |
| `/projects/freebsd-lab/` | `projects/freebsd-lab.md` | FreeBSD Laboratory | FreeBSD Laboratory |
| `/projects/tokendb/` | `projects/tokendb.md` | Lexical Intelligence (TokenDB & Lexical Market) | Lexical Intelligence (TokenDB & Lexical Market) |
| `/projects/browser-gateway/` | `projects/browser-gateway.md` | Browser Gateway & Network Access | Browser Gateway & Network Access |
| `/calendar/` | `calendar.md` | Calendar | Calendar (entry point retained) |

## Baseline Audit Status (UX-01–UX-10)

| Ticket | Status at M0 (`30a25d2`) | Notes |
| --- | --- | --- |
| UX-01 | Reproduced | `projects/registries.md` uses a bare 4-column pipe table without container-driven stacked records or named keyboard-scrollable dense table region. |
| UX-02 | Reproduced | Overview `header.toolbar` (`#langButton` icon-only, asymmetric margins) and MyST `.myst-top-nav-bar` (`.sc-lang-current` visible >= 380px, different utility gaps) diverge in slot alignment; account slot is not SSR-reserved on Overview; 320px toolbar buttons rely on negative `::after` insets that can crowd neighbors. |
| UX-03 | Reproduced | `notebooks/experiment.ipynb` lacks pre-execution revision/host/interpreter/output metadata, standalone vs full-repo distinction, clone/checkout + hashed `requirements.lock` + `jb2-python` setup + `nbconvert --execute` comparison + troubleshooting; `openCompareModal` treats malformed non-version input like a generic mismatch without clear malformed guidance. |
| UX-04 | Reproduced | No single `tools/route_map.py` with cycle/duplicate/fragment/double-prefix build checks; `/experiment/` H1 says `Computational Verification` vs `Python verification` vs `Verify your Python environment`; `/projects/` title says `Systems & Laboratories`; `/projects/registries/` sidebar says `Internet Registries` vs H1 `Internet Registries (NSDB & RIRDB)`; multi-project cards link category heading to a single child project. |
| UX-05 | Reproduced | No unified modal coordinator suppressing `Ctrl/Cmd+K` while `#detail` or another modal owns focus; `input[type="search"]` can consume first `Escape` to clear text instead of dismissing; no explicit Search action inside mobile drawer header; no explicit `Tab`/`Shift+Tab` trap guard in `#finder`/`#detail`. |
| UX-06 | Reproduced | `rankSearchResults` sums unsliced `scored.length` rather than rendered entries; no locale-aware `Intl.PluralRules` zero/one/few/many/other forms; section subtitles expose raw `#fragment` strings; `#finder` lacks separated labeled Clear button and hides no native search cancel button; section links lack `scroll-margin-top` clearance below sticky bar. |
| UX-07 | Reproduced | `nav.stats` switches via viewport media query (`@media (max-width: 760px)`) instead of container query on available inline space, allows `overflow-wrap: anywhere` mid-word breaks, and does not switch cleanly to `2×2` at `1024×768` or `1` column at high zoom. |
| UX-08 | Reproduced | Both Overview `.notebook pre` and MyST `@media (max-width: 640px) .myst-code-body` force `white-space: pre-wrap` by default instead of exact whitespace with local horizontal scroll; no `Wrap lines` toggle; Copy sits overlaid inside scrolling region and reads `.innerText.trim()` with `execCommand` fallback masking clipboard denial. |
| UX-09 | Reproduced | `nav.stats a[data-group]` intercepts clicks to open `#detail` instead of 1-activation navigation to Guides, Notebooks, Projects, and Components; verify `Open notebook` above-the-fold at `390×844` and `1024×768`. |
| UX-10 | Reproduced | `Download notebook` uses primary red `#be0015` instead of secondary action style; `Compare version` differs visually between Overview (`#compare` bare text link) and MyST (`.sc-nb-compare` bordered button); forced-colors states need explicit selected/pressed borders; shared variants undocumented in `design-system/component-architecture.md`. |
