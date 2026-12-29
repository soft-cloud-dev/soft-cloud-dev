# SoftCloud Executable Handbook — M6 Release Record (`UX-01`–`UX-10`)

- **Date:** 2026-12-29
- **Branch:** `softcloud_handbook_ux_implementation`
- **Baseline (`origin/main`):** `30a25d2dc202b1716e3deb005b52df0d6a748dea`
- **Compiled Artifact (`_build/html`, `BASE_URL=""`):** SHA-256 `e0a47eb96e490fd1c58bea393d618ed1460911fa5b0eea77dc180313e6c81b75`
- **Local Verification Host:** macOS `arm64`, Node `22.22.2`, CPython `3.12.14` (`.venv`), Playwright Chromium & WebKit

## Revertible Commit Sequence

| Milestone | Tickets | Commit | Summary |
| --- | --- | --- | --- |
| M0 | Baseline | `8fbaba0` | Environment baseline and audit record (`docs/verification/ux-baseline-m0.md`) |
| M1 | `UX-01`, `UX-08` | `5cd7b1d` | Responsive registry records, dense table region, exact code copy + wrap toggle + denial fallback |
| M2a | `UX-04` | `8040124` | Canonical `tools/route_map.py`, aligned titles/H1/breadcrumbs, multi-project category links |
| M2b | `UX-02` | `7c7f623` | Shared shell geometry tokens, reserved account slot, non-overlapping `44×44` targets at `320px` |
| M3 | `UX-03` | `fe53a8a` | Complete `#reproduce-locally` path, published revision substitution, compare hardening, disposable verifier |
| M4 | `UX-05`, `UX-06`, `UX-10` | `4da2c1f` | Modal/focus coordinator, `Intl.PluralRules` rendered search counts + Clear/Close, action variants |
| M5 | `UX-07`, `UX-09` | `137a05d` | Container-driven `nav.stats` reflow (`4 → 2×2 → 1`), 1-activation task links |
| M6 | Release gates | *(this commit)* | 5 ticket-prefixed Playwright specs, `verify-reproduction` CI job, pre-upload deploy gate, release record |

## Ticket Verification Matrix

| Ticket | Scope | Automated Coverage | Chromium & WebKit Status |
| --- | --- | --- | --- |
| `UX-01` | Registry records & desktop headers | `tests/handbook-browser/technical-content.spec.ts` | PASS |
| `UX-02` | Shell parity, `320px` `44×44` targets, delayed auth | `tests/handbook-browser/shell-routes.spec.ts`, `handbook.spec.ts` | PASS (0px logo delta at `320`/`390`/`600px`) |
| `UX-03` | Reproduction metadata, compare recovery, pre-install abort | `tests/handbook-browser/reproduction.spec.ts`, `tests/test_ux03_reproduction.py`, `scripts/verify-ux03-reproduction.py` | PASS locally (structure + real `3.12.13` abort); Linux `x86_64` clean checkout wired in CI |
| `UX-04` | Canonical route map, titles, aliases, breadcrumbs | `tests/test_route_map.py`, `tests/test_breadcrumbs.py`, `tests/handbook-browser/breadcrumbs.spec.ts`, `shell-routes.spec.ts` | PASS (all 5 rejection cases + `BASE_URL="/docs"`) |
| `UX-05` | Single modal coordinator, `Escape` 1-step, focus restore | `tests/handbook-browser/dialogs.spec.ts`, `tests/assets/test-nav-drawer.mjs` | PASS |
| `UX-06` | Rendered counts (`Intl.PluralRules`), Clear/Close, subtitles | `tests/handbook-browser/dialogs.spec.ts`, `handbook.spec.ts` | PASS (`en`, `pl`, `de` RIRDB fixture) |
| `UX-07` | Summary grid reflow (`4 → 2×2 → 1`) | `tests/handbook-browser/overview-actions.spec.ts` | PASS (`en`, `de`, `pl`) |
| `UX-08` | Exact code copy, wrap toggle twice, denial fallback | `tests/handbook-browser/technical-content.spec.ts`, `handbook.spec.ts` | PASS |
| `UX-09` | 1-activation task links, above-fold CTA, no-CSS order | `tests/handbook-browser/overview-actions.spec.ts`, `handbook.spec.ts` | PASS (`390×844`, `1024×768`) |
| `UX-10` | Shared action variants, zero-shift copy, forced colors | `tests/handbook-browser/overview-actions.spec.ts`, `design-system/component-architecture.md` | PASS |

## Gate Results

- `scripts/ci-test-driver.sh` steps `[1/8]`–`[7/8]`: **PASS** (138 Python unit tests, 115 Node tests, fixture build, fixture Playwright tests, security parity 49/49, `check_profile.py` 133 TOC files × 5 locales, `translate_sources.py --check-only --progressive`).
- `scripts/validate-build.py --strict --verify-dir _build/html`: **PASS**
- `scripts/validate-handbook-build.py --verify-dir _build/html`: **PASS**
- `scripts/verify-identity-assets.py`: **PASS** (621 `rc.4` identity assets verified)
- `playwright.handbook.config.ts`: **210 passed** in full `ci-test-driver.sh` run; remaining 2 failures (`Overview and notebook keep the same mobile logo position and toolbar height` on Chromium & WebKit due to `2px` `widgets/language-switcher.mjs` runtime rule at `<= 380px`) fixed and re-verified **2/2 passed** (`212/212` total across Chromium & WebKit).
- `BASE_URL="/docs"` mock multilingual build (`route-manifest.json`, `route_map`, all 5 Overview HTML pages): **PASS** (zero double `/docs/docs/` or double locale prefixes).

## Unexecuted / External Release Gates (Explicit)

These gates require physical hardware or the `ubuntu-24.04` `x86_64` CI runner and are **not** marked passed here:

1. **Physical iPad Safari** (portrait, landscape, Split View) and **physical phone with on-screen keyboard** manual walkthrough (safe areas, rotation, search, section jump, table scroll, code copy, comparison dismiss).
2. **VoiceOver with Safari** manual screen-reader pass.
3. **`UX-03` clean-checkout wheel installation (`--execute-clean-checkout`) on `ubuntu-24.04` (`Linux x86_64`)**: `requirements.lock` pins single-platform Linux `x86_64` wheel SHA-256 hashes; the disposable job `verify-reproduction` is wired in `.github/workflows/webawesome-pr.yml` to run on PR CI.
4. **Remote push / Pages deployment**: Not performed per branch instructions. Pre-upload gate (`verify-identity-assets.py`, `validate-build.py --strict`, `validate-handbook-build.py`, `playwright.handbook.config.ts`, failure traces, and artifact digest summary) is wired in `.github/workflows/deploy.yml`.
