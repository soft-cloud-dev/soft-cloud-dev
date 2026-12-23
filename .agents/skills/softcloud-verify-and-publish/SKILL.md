---
name: softcloud-verify-and-publish
description: >-
  Build, verify, and publish changes to the soft-cloud-dev (my.softcloud.dev)
  multilingual handbook and Overview shell. Use when running repository validation
  gates, diagnosing Playwright handbook test failures, or publishing commits to main.
---

# Verify and Publish `soft-cloud-dev` (`my.softcloud.dev`)

Run all commands from the repository/worktree root with `.venv/bin` available.

## 1. Fast Pre-Build Checks

If you modified any localized `.md` or `.ipynb` files (both root English and `i18n/<locale>/` counterparts), synchronize provenance hashes first so `translate_sources.py --check-only` passes:

```bash
.venv/bin/python tools/translate_sources.py --doc <rel-path> --sync-provenance --accept-reviewed && \
.venv/bin/python tools/translate_sources.py --check-only --progressive
```

Then run the fast pre-build suite:

```bash
node scripts/check-node-dependencies.mjs && \
BASE_URL="" .venv/bin/python tools/check_profile.py && \
.venv/bin/python tools/translate_sources.py --check-only --progressive && \
node scripts/check-security-parity.mjs && \
PYTHONPATH=assets/python .venv/bin/python -m unittest discover -s tests && \
PYTHONPATH=assets/python .venv/bin/python -m unittest discover -s tests/python && \
npm test
```

## 2. Full 5-Locale Production Build & Strict Validators

```bash
BASE_URL="" SOFTCLOUD_AUDIO_OFFLINE=1 bash tools/build.sh && \
.venv/bin/python scripts/validate-build.py --verify-dir _build/html --strict && \
.venv/bin/python scripts/validate-handbook-build.py --verify-dir _build/html && \
.venv/bin/python scripts/verify-identity-assets.py
```

## 3. Browser Verification Notes

- Core component/SSR suite: `npx playwright test` (`tests/browser/`).
- Full CI driver: `bash scripts/ci-test-driver.sh`.
- Built handbook suite: `npx playwright test --config playwright.handbook.config.ts`.
  - **Hydration checks**: Specs like `breadcrumbs.spec.ts` and `identity-conformance.spec.ts` assert zero `console.error` / React `#418` hydration warnings. Ensure MyST subpage widgets wait for `window.__SC_MYST_HYDRATED__` (`sc:myst-hydrated`) and nothing mutates `<head>` child nodes before Remix hydration.
  - **Local Auth API / CORS**: Static `_build/html` defaults `softcloud-account-config.json` `apiBaseUrl` to `https://api.softcloud.dev`, which triggers CORS `console.error`/`pageerror` at `http://127.0.0.1:4174` unless built/served against `node scripts/mock-account-server.mjs` via `SOFTCLOUD_API_BASE_URL="http://127.0.0.1:<port>"` (reset back to `BASE_URL=""` without `SOFTCLOUD_API_BASE_URL` for final production artifacts).

## 4. Publishing to `my.softcloud.dev`

Pushing to `main` triggers `.github/workflows/deploy.yml` (`Jupyter Book Pages` -> `my.softcloud.dev`). Because multiple worktrees land commits on `origin/main`:

1. Stage and commit intended files on the active worktree branch (verify `git status -s` excludes `test-results/` and unintended build artifacts).
2. Fetch and rebase onto the latest `origin/main`:
   ```bash
   git fetch origin main && git rebase origin/main
   ```
3. If any files overlapped, re-run targeted unit tests + `node scripts/check-security-parity.mjs` after resolving conflicts.
4. Push cleanly to `main`:
   ```bash
   git push origin HEAD:main
   ```
