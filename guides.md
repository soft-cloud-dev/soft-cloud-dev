---
title: Guides
description: Practical publishing procedures for the SoftCloud handbook and standalone Jupyter Book 2 websites.
---

# Guides

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "guides"
}
```

Publish reproducible, source-backed documentation with **Jupyter Book 2** and **MyST Markdown**—either inside this multilingual handbook or as your own standalone website on GitHub Pages and Cloudflare.

- **Handbook authoring:** add or update governed pages in [`soft-cloud-dev/soft-cloud-dev`](https://github.com/soft-cloud-dev/soft-cloud-dev).
- **Standalone web publication:** build and ship an independent site from a clean shell, modeled on the live reference deployment at [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)).

## Publish your first page

1. Choose the target handbook section and author an English Markdown source or verified notebook (`jb2-python` kernel) following the [component authoring guide](components/authoring-guide.md).
2. Register the document once in the root [`myst.yml`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/myst.yml) under `project.toc`.
3. Install locked dependencies and run the full local validation and build pipeline before opening a pull request:

```sh
npm ci
node scripts/check-node-dependencies.mjs
BASE_URL="" sh tools/build.sh
```

4. When editing a mandatory page listed in `i18n/locales.yml` (or an already-localized page), update localized counterparts under `i18n/<locale>/` and synchronize provenance with `tools/translate_sources.py`. See the [Contributor Guide](contributing.md) for operational details.

## Publish your own standalone web

The shell workflow below extracts the core single-language pipeline from [Architecture & Specification](architecture.md) so you can publish an independent website from Markdown to GitHub Pages and a custom domain.

| Architecture guarantee | Standalone implementation |
| --- | --- |
| Cryptographically pinned dependencies | `requirements.in` resolved into `requirements.lock` with SHA-256 wheel digests |
| Canonical Linux x86-64 / CPython 3.12 target | Cross-platform wheelhouse lockfile verified in CI on `ubuntu-24.04` |
| Strict build-time validation | `tools/build.sh` running `jupyter book build --html --strict` |
| Hermetic continuous delivery | Two-stage GitHub Actions workflow in `.github/workflows/deploy.yml` |

### Prerequisites and shell variables

Verify that `git`, `python3.12`, Node.js 20+, and an authenticated GitHub CLI (`gh`) are available (`docker` is optional because a pure-`pip` cross-platform lock fallback is included):

```sh
git --version && git config user.email && python3.12 --version && node --version && gh auth status
```

Export your repository variables once in the active shell session:

```sh
export GH_USER="$(gh api user --jq .login)"
export SITE_NAME="my-web"
export SITE_TITLE="My Web"
```

### Step 1. Initialize repository and direct dependencies

Create the repository, pin direct Python dependencies, and ignore local virtual environments, wheelhouses, and build outputs:

```sh
mkdir "$SITE_NAME" && cd "$SITE_NAME"
git init -b main

cat > requirements.in <<'EOF'
jupyter-book==2.1.7
ipykernel==7.3.0
PyYAML==6.0.3
EOF

cat > .gitignore <<'EOF'
.venv/
.lock-venv/
.wheelhouse/
_build/
__pycache__/
.ipynb_checkpoints/
EOF
```

### Step 2. Write Markdown content and myst.yml

Create your initial pages and register each source file in `myst.yml`:

```sh
cat > index.md <<'EOF'
# Hello, world

This is my own web, published from a shell.
EOF

cat > about.md <<'EOF'
# About

Who I am and what this site is about.
EOF

cat > myst.yml <<EOF
version: 1
project:
  title: ${SITE_TITLE}
  description: My own web, published with Jupyter Book 2.
  github: https://github.com/${GH_USER}/${SITE_NAME}
  toc:
    - file: index.md
    - file: about.md
site:
  template: book-theme
EOF
```

:::{important}
Every published page must be listed under `project.toc` in `myst.yml`. Unregistered Markdown files are omitted from the compiled site.
:::

### Step 3. Preview locally and add the strict build script

Install from `requirements.in` for local authoring (because `requirements.lock` pins Linux x86-64 wheel hashes rather than macOS or ARM wheels) and start the live preview server:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.in
jupyter book --version
jupyter book start
```

Add `tools/build.sh` so local verification runs the exact `--strict` build used in CI:

```sh
mkdir -p tools
cat > tools/build.sh <<'EOF'
#!/bin/sh
set -eu
export JB_ALLOW_NODEENV=0
export BASE_URL="${BASE_URL:-}"
command -v node
command -v npm
node --version
npm --version
python --version
python -m pip --version
jupyter book --version
jupyter book clean --all -y
jupyter book build --html --strict
test -s _build/html/index.html
echo "Build OK: _build/html"
EOF
chmod +x tools/build.sh
sh tools/build.sh
```

### Step 4. Lock SHA-256 wheels for Linux x86-64

Create `tools/lock_from_wheels.py`. Filter specifically for top-level `n.count("/") == 1 and n.endswith(".dist-info/METADATA")` entries so wheels that vendor nested `.dist-info` directories (such as `bleach`) do not abort with `Ambiguous metadata`:

```sh
cat > tools/lock_from_wheels.py <<'EOF'
import email
import hashlib
import re
import sys
import zipfile
from pathlib import Path

wheelhouse, output = map(Path, sys.argv[1:])
if output.exists():
    raise SystemExit(f"Refusing to overwrite {output}; review a new candidate")
wheels = sorted(wheelhouse.glob("*.whl"))
if not wheels:
    raise SystemExit("No wheels found")
if any(p.suffix != ".whl" for p in wheelhouse.iterdir()):
    raise SystemExit("Wheel directory contains unexpected entries")
records = {}
for wheel in wheels:
    with zipfile.ZipFile(wheel) as archive:
        names = [
            n for n in archive.namelist()
            if n.count("/") == 1 and n.endswith(".dist-info/METADATA")
        ]
        if len(names) != 1:
            raise SystemExit(f"Ambiguous metadata: {wheel.name}")
        metadata = email.message_from_bytes(archive.read(names[0]))
    name = re.sub(r"[-_.]+", "-", metadata["Name"]).lower()
    version = metadata["Version"]
    if name in records:
        raise SystemExit(f"Duplicate distribution: {name}")
    with wheel.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    records[name] = f"{name}=={version} --hash=sha256:{digest}"
with output.open("x", encoding="utf-8") as stream:
    stream.write("\n".join(records[n] for n in sorted(records)) + "\n")
print(f"Wrote {len(records)} pinned wheel requirements to {output}")
EOF
```

Resolve the Linux x86-64 wheelhouse in a `linux/amd64` container:

```sh
docker run --rm --platform linux/amd64 -v "$PWD":/work -w /work python:3.12-slim sh -ec '
  python -m venv /tmp/lock-venv
  mkdir /tmp/wheelhouse
  /tmp/lock-venv/bin/python -m pip download \
      --only-binary=:all: --dest /tmp/wheelhouse -r requirements.in
  /tmp/lock-venv/bin/python tools/lock_from_wheels.py /tmp/wheelhouse requirements.lock
'
```

:::{tip}
Without Docker on macOS or ARM, fetch Linux x86-64 wheels directly with `pip download` and strip the macOS-only `appnope` marker dependency afterward:

```sh
. .venv/bin/activate
rm -rf .wheelhouse
python -m pip download --only-binary=:all: \
    --platform manylinux_2_28_x86_64 --platform manylinux_2_17_x86_64 \
    --platform manylinux2014_x86_64 --platform linux_x86_64 \
    --implementation cp --python-version 3.12 --abi cp312 --abi abi3 --abi none \
    --dest .wheelhouse -r requirements.in
python tools/lock_from_wheels.py .wheelhouse requirements.lock
sed -i.bak '/^appnope==/d' requirements.lock && rm requirements.lock.bak
rm -rf .wheelhouse
```
:::

Confirm that every distribution carries a SHA-256 digest (`77` lines for the pins above):

```sh
wc -l < requirements.lock
grep -c -- '--hash=sha256:' requirements.lock
```

### Step 5. Add the GitHub Actions Pages workflow

Write `.github/workflows/deploy.yml` with commit-pinned actions, `ubuntu-24.04`, Python `3.12` (`x64`), Node.js `20`, and hash-enforced binary installation:

```sh
mkdir -p .github/workflows
cat > .github/workflows/deploy.yml <<'EOF'
name: Jupyter Book Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      pages: read
    timeout-minutes: 30
    defaults:
      run:
        shell: bash
    steps:
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false

      - name: Configure Pages
        id: pages
        uses: actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d

      - name: Configure Python
        uses: actions/setup-python@5fda3b95a4ea91299a34e894583c3862153e4b97
        with:
          python-version: '3.12'
          architecture: x64

      - name: Configure Node.js
        uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020
        with:
          node-version: '20'

      - name: Install locked environment
        run: |
          python -m venv .venv
          .venv/bin/python -m pip install \
            --require-hashes \
            --only-binary=:all: \
            -r requirements.lock
          .venv/bin/python -m pip check

      - name: Build publication artifact
        env:
          BASE_URL: ${{ steps.pages.outputs.base_path }}
          JB_ALLOW_NODEENV: '0'
        run: |
          . .venv/bin/activate
          sh tools/build.sh

      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9
        with:
          path: ./_build/html

  deploy:
    needs: build
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy accepted artifact
        id: deployment
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346
EOF
```

### Step 6. Create the repository, enable Pages, and deploy

Commit the project, push to GitHub, switch GitHub Pages to the `workflow` build source, and trigger a fresh run (the initial push runs before Pages is enabled and is expected to fail at `Configure Pages`):

```sh
git add -A
git commit -m "Initial site"
gh repo create "$GH_USER/$SITE_NAME" --public --source . --remote origin --push
gh api -X POST "repos/$GH_USER/$SITE_NAME/pages" -f build_type=workflow
gh workflow run deploy.yml
sleep 5
gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Verify the published URL (`https://<GH_USER>.github.io/<SITE_NAME>/`):

```sh
SITE_URL="$(gh api "repos/$GH_USER/$SITE_NAME/pages" --jq .html_url)"
curl -sI "$SITE_URL" | head -1
```

### Step 7. Attach a custom domain and Cloudflare proxy

When serving a GitHub Pages site through a custom domain (and optionally proxying traffic through Cloudflare), follow this exact provisioning order to prevent `525` TLS handshake errors and stale cached assets:

1. **Create DNS records in DNS-only mode first:** point a subdomain `CNAME` to `<GH_USER>.github.io` (or apex `A` records to `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) with Cloudflare proxy disabled (grey cloud) so GitHub Pages can verify domain control and issue a Let's Encrypt certificate.
2. **Bind the domain and rebuild with an empty `BASE_URL`:**

```sh
export SITE_DOMAIN="unix.example.com"
printf '%s\n' "$SITE_DOMAIN" > CNAME
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -f cname="$SITE_DOMAIN"
gh workflow run deploy.yml
```

3. **Enforce HTTPS, then enable `Full (strict)` proxy:** once GitHub finishes certificate provisioning, enable `https_enforced=true`, set Cloudflare SSL/TLS encryption mode to `Full (strict)` (never `Flexible`), and switch the DNS record to **Proxied** (orange cloud):

```sh
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -F https_enforced=true
curl -sI "https://$SITE_DOMAIN" | head -1
```

4. **Cache-bust unhashed static assets behind Cloudflare:** Cloudflare caches unhashed `.css`, `.js`, and `.svg` files at the edge for four hours (`max-age=14400`, `cf-cache-status: HIT`) even when HTML responses are `DYNAMIC` and GitHub Pages sends `max-age=600`. In a post-build staging script, append SHA-256 query parameters (`?v=<sha256[:10]>`) to unhashed custom stylesheet, script, and SVG references so every deployment takes effect immediately without manual cache purges.

## Customize layout, theme, and motion in book-theme

When recreating a bespoke visual design on top of `book-theme`—such as the Routing Atlas deployed at [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web))—account for MyST's AST sanitizer, Remix hydration, and theme state:

- **Full-bleed shell and chrome suppression:** set `hide_search: true`, `hide_title_block: true`, `hide_outline: true`, `hide_toc: true`, and `hide_footer_links: true` under `site.options` in `myst.yml`. Scope full-width layout overrides (`body:has(.custom-page) main.article-grid` and `article.article-grid`) to pages carrying a dedicated root `{div}` class so standard documentation pages remain unaffected.
- **MyST directive and selector rules:**
  - Colon-fenced `{div}` directives require at least three colons at every nesting level (`:::::::{div}` down to `:::{div}`); `::{div}` fences render as literal text.
  - `{div}` does not accept `:id:`; place MyST target labels `(section-id)=` directly above headings so `#section-id` and cross-page fragment links validate under `--strict`.
  - `mystmd` strips raw `<svg>`, `<button>`, and inline `style` attributes, unwraps `<article>`, converts `<dl>` lists into `<ul>`, and rejects empty `<figure>` blocks under `--strict`.
  - `book-theme` shifts Markdown headings down one HTML level (`#` becomes `<h2>`, `##` becomes `<h3>`) and adds `class="relative group"` to every heading. Never style an unscoped `.group` selector in custom CSS; scope layout groups as `div.group` or use a project prefix.
- **Top-navigation hash anchors and Remix hydration:** `myst.yml` `site.nav[].url` rejects fragment URLs such as `/#atlas`. Declare `/atlas` in `myst.yml`, rewrite both unescaped `"/atlas"` and JSON-escaped `\"/atlas\"` (inside Remix's `window.__reactRouterContext` stream script) to `"${BASE_URL}/#atlas"` during post-build staging, and emit static fallback redirects (`_build/html/atlas/index.html`) so direct visits never return `404`.
- **Default dark mode, client hydration, and motion controls:**
  - `book-theme` reads `localStorage.getItem("myst:theme")` and toggles `html.dark` and `html.light`. To default first-time visitors to dark mode without Remix reverting to light on hydration, seed `localStorage.setItem("myst:theme", "dark")` in `<head>` when unset.
  - Defer custom DOM injection (fetching inline `currentColor` SVGs, mounting high-DPR `<canvas>` overlays with inline `position: absolute; inset: 0` fallback styles, and wiring `[data-motion]` toggles) until `window.load` plus `requestAnimationFrame`. Disconnect any `MutationObserver` while updating attributes or text inside sync callbacks to avoid infinite observer loops.
  - Keep Play/Pause motion buttons visible even when `prefers-reduced-motion: reduce` is active at the operating-system level, and separate static (`*-still.svg`) and animated (`*.svg`) files rather than embedding internal `@media (prefers-reduced-motion: reduce)` rules that block user-initiated playback.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Build fails on warnings | `--strict` promotes warnings to errors; fix broken links, missing TOC entries, or invalid directive options |
| `Ambiguous metadata: bleach-…whl` | Use Step 4's `tools/lock_from_wheels.py` filtering `n.count("/") == 1` for top-level `.dist-info/METADATA` |
| `pip install --require-hashes` fails in CI | `requirements.lock` was resolved for macOS/ARM or is out of sync with `requirements.in`; regenerate for Linux x86-64 (Step 4) |
| First workflow run fails at `Configure Pages` | Push ran before `build_type=workflow` was enabled; trigger `gh workflow run deploy.yml` (Step 6) |
| Assets 404 on `<user>.github.io/<repo>/` or after adding a custom domain | `BASE_URL` changed; rerun `deploy.yml` after updating Pages settings so `configure-pages` recomputes `base_path` |
| Top-nav hash links revert to `/section` and 404 | Rewrite both `"/section"` and JSON-escaped `\"/section\"` in HTML/JSON payloads and emit `/section/index.html` redirects |
| Cloudflare `525` error or stale CSS/JS/SVG after deploy | Provision GitHub Pages TLS in DNS-only mode before enabling `Full (strict)` proxy, and append `?v=<sha256>` hashes to unhashed static assets |
| Unexpected borders or spacing above headings | Custom `.group` CSS matched MyST's `<h2 class="relative group">`; scope selector to `div.group` or a prefixed class |

## Further reading

[Architecture & Specification](architecture.md) · [Contributor Guide](contributing.md) · [Web Awesome Authoring Guide](components/authoring-guide.md) · [Computational Notebooks](notebooks.md) · [UI Library](ui-library.md) · [Projects](projects.md).
