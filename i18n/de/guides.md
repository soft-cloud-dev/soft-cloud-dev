---
title: Anleitungen
description: Praktische Veröffentlichungsverfahren für das SoftCloud-Handbuch und eigenständige Jupyter-Book-2-Websites.
---

# Anleitungen

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "guides",
  "locale": "de"
}
```

Veröffentlichen Sie reproduzierbare, quellengestützte Dokumentation mit **Jupyter Book 2** und **MyST Markdown** – entweder innerhalb dieses mehrsprachigen Handbuchs oder als eigene eigenständige Website auf GitHub Pages und Cloudflare.

- **Autorenschaft im Handbuch:** kontrollierte Seiten in [`soft-cloud-dev/soft-cloud-dev`](https://github.com/soft-cloud-dev/soft-cloud-dev) hinzufügen oder aktualisieren.
- **Eigenständige Web-Veröffentlichung:** eine unabhängige Website aus einer sauberen Shell heraus erstellen und bereitstellen, nach dem Vorbild der Live-Referenz unter [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)).

## Erste Seite veröffentlichen

1. Wählen Sie den Zielbereich des Handbuchs und erstellen Sie eine englische Markdown-Quelldatei oder ein verifiziertes Notebook (Kernel `jb2-python`) gemäß dem [Leitfaden zur Komponenten-Autorenschaft](components/authoring-guide.md).
2. Registrieren Sie das Dokument genau einmal in der zentralen [`myst.yml`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/myst.yml) unter `project.toc`.
3. Installieren Sie die gesperrten Abhängigkeiten und führen Sie vor dem Öffnen eines Pull Requests die vollständige lokale Validierungs- und Build-Pipeline aus:

```sh
npm ci
node scripts/check-node-dependencies.mjs
BASE_URL="" sh tools/build.sh
```

4. Wenn Sie eine in `i18n/locales.yml` aufgeführte Pflichtseite (oder eine bereits lokalisierte Seite) bearbeiten, aktualisieren Sie die lokalisierten Entsprechungen unter `i18n/<locale>/` und synchronisieren Sie die Provenienz mit `tools/translate_sources.py`. Operative Details finden Sie im [Leitfaden für Mitwirkende](contributing.md).

## Eigene eigenständige Website veröffentlichen

Der folgende Shell-Ablauf extrahiert die einsprachige Kern-Pipeline aus [Architektur und Spezifikation](architecture.md), damit Sie eine unabhängige Website aus Markdown auf GitHub Pages und unter einer eigenen Domain veröffentlichen können.

| Architekturgarantie | Eigenständige Umsetzung |
| --- | --- |
| Kryptografisch fixierte Abhängigkeiten | `requirements.in` aufgelöst in `requirements.lock` mit SHA-256-Wheel-Prüfsummen |
| Kanonisches Zielsystem Linux x86-64 / CPython 3.12 | Plattformübergreifende Wheelhouse-Lockdatei, in CI auf `ubuntu-24.04` geprüft |
| Strikte Validierung zur Build-Zeit | `tools/build.sh` führt `jupyter book build --html --strict` aus |
| Hermetische kontinuierliche Bereitstellung | Zweistufiger GitHub-Actions-Workflow in `.github/workflows/deploy.yml` |

### Voraussetzungen und Shell-Variablen

Prüfen Sie, dass `git`, `python3.12`, Node.js 20+ und eine authentifizierte GitHub-CLI (`gh`) verfügbar sind (`docker` ist optional, da ein reiner `pip`-Fallback für plattformübergreifendes Locking enthalten ist):

```sh
git --version && git config user.email && python3.12 --version && node --version && gh auth status
```

Exportieren Sie Ihre Repository-Variablen einmal in der aktiven Shell-Sitzung:

```sh
export GH_USER="$(gh api user --jq .login)"
export SITE_NAME="my-web"
export SITE_TITLE="My Web"
```

### Schritt 1. Repository und direkte Abhängigkeiten initialisieren

Erstellen Sie das Repository, fixieren Sie direkte Python-Abhängigkeiten und schließen Sie lokale virtuelle Umgebungen, Wheelhouses und Build-Artefakte aus:

```sh
mkdir "$SITE_NAME" && cd "$SITE_NAME"
git init -b main

cat > requirements.in <<'EOF'
jupyter-book==2.2.0
ipykernel==8.1.1
PyYAML==6.0.4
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

### Schritt 2. Markdown-Inhalte und myst.yml schreiben

Legen Sie Ihre ersten Seiten an und registrieren Sie jede Quelldatei in `myst.yml`:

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
Jede veröffentlichte Seite muss unter `project.toc` in `myst.yml` aufgeführt sein. Nicht registrierte Markdown-Dateien fehlen in der kompilierten Website.
:::

### Schritt 3. Lokale Vorschau starten und striktes Build-Skript hinzufügen

Installieren Sie für das lokale Arbeiten aus `requirements.in` (da `requirements.lock` Wheel-Hashes für Linux x86-64 statt macOS oder ARM fixiert) und starten Sie den Live-Vorschau-Server:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.in
jupyter book --version
jupyter book start
```

Fügen Sie `tools/build.sh` hinzu, damit die lokale Prüfung exakt denselben `--strict`-Build wie in der CI ausführt:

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

### Schritt 4. SHA-256-Wheels für Linux x86-64 sperren

Erstellen Sie `tools/lock_from_wheels.py`. Filtern Sie gezielt nach Einträgen der obersten Ebene `n.count("/") == 1 and n.endswith(".dist-info/METADATA")`, damit Wheels mit eingebetteten `.dist-info`-Verzeichnissen (wie `bleach`) nicht mit `Ambiguous metadata` abbrechen:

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

Lösen Sie das Linux-x86-64-Wheelhouse in einem `linux/amd64`-Container auf:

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
Ohne Docker unter macOS oder ARM laden Sie die Linux-x86-64-Wheels direkt mit `pip download` herunter und entfernen anschließend die nur unter macOS benötigte Marker-Abhängigkeit `appnope`:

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

Prüfen Sie, dass jede Distribution einen SHA-256-Hash trägt (`77` Zeilen für die obigen Versionen):

```sh
wc -l < requirements.lock
grep -c -- '--hash=sha256:' requirements.lock
```

### Schritt 5. GitHub-Actions-Workflow für Pages hinzufügen

Schreiben Sie `.github/workflows/deploy.yml` mit auf Commit-SHAs fixierten Actions, `ubuntu-24.04`, Python `3.12` (`x64`), Node.js `20` und Hash-geprüfter Binärinstallation:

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

### Schritt 6. Repository erstellen, Pages aktivieren und bereitstellen

Committen Sie das Projekt, pushen Sie es zu GitHub, stellen Sie GitHub Pages auf die Build-Quelle `workflow` um und starten Sie einen neuen Lauf (der erste Push läuft vor der Aktivierung von Pages und schlägt erwartungsgemäß bei `Configure Pages` fehl):

```sh
git add -A
git commit -m "Initial site"
gh repo create "$GH_USER/$SITE_NAME" --public --source . --remote origin --push
gh api -X POST "repos/$GH_USER/$SITE_NAME/pages" -f build_type=workflow
gh workflow run deploy.yml
sleep 5
gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Überprüfen Sie die veröffentlichte URL (`https://<GH_USER>.github.io/<SITE_NAME>/`):

```sh
SITE_URL="$(gh api "repos/$GH_USER/$SITE_NAME/pages" --jq .html_url)"
curl -sI "$SITE_URL" | head -1
```

### Schritt 7. Eigene Domain und Cloudflare-Proxy anbinden

Wenn Sie eine GitHub-Pages-Website über eine eigene Domain ausliefern (und den Datenverkehr optional über Cloudflare leiten), halten Sie exakt diese Reihenfolge ein, um `525`-TLS-Handshake-Fehler und veraltete zwischengespeicherte Assets zu vermeiden:

1. **DNS-Einträge zuerst im reinen DNS-Modus anlegen:** richten Sie für Subdomains einen `CNAME`-Eintrag auf `<GH_USER>.github.io` ein (oder für Apex-Domains `A`-Einträge auf `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) bei deaktiviertem Cloudflare-Proxy (graue Wolke), damit GitHub Pages die Domainkontrolle prüfen und ein Let's-Encrypt-Zertifikat ausstellen kann.
2. **Domain verknüpfen und mit leerer `BASE_URL` neu bauen:**

```sh
export SITE_DOMAIN="unix.example.com"
printf '%s\n' "$SITE_DOMAIN" > CNAME
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -f cname="$SITE_DOMAIN"
gh workflow run deploy.yml
```

3. **HTTPS erzwingen und anschließend Proxy mit `Full (strict)` aktivieren:** sobald GitHub das Zertifikat bereitgestellt hat, aktivieren Sie `https_enforced=true`, stellen den SSL/TLS-Modus in Cloudflare auf `Full (strict)` (niemals `Flexible`) und schalten den DNS-Eintrag auf **Proxied** (orangefarbene Wolke):

```sh
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -F https_enforced=true
curl -sI "https://$SITE_DOMAIN" | head -1
```

4. **Ungehashte statische Assets hinter Cloudflare per Cache-Busting versionieren:** Cloudflare speichert ungehashte `.css`-, `.js`- und `.svg`-Dateien am Netzwerkrand vier Stunden lang zwischen (`max-age=14400`, `cf-cache-status: HIT`), selbst wenn HTML-Antworten `DYNAMIC` sind und GitHub Pages `max-age=600` sendet. Hängen Sie in einem Post-Build-Skript SHA-256-Abfrageparameter (`?v=<sha256[:10]>`) an ungehashte eigene Stylesheet-, Skript- und SVG-Verweise an, damit jedes Deployment sofort ohne manuelles Leeren des Caches wirksam wird.

## Layout, Theme und Animationen in book-theme anpassen

Wenn Sie ein maßgeschneidertes visuelles Design auf Basis von `book-theme` umsetzen – wie den unter [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)) bereitgestellten Routing Atlas –, berücksichtigen Sie den AST-Sanitizer von MyST, die Remix-Hydration und den Theme-Zustand:

- **Randloses Layout und Ausblenden der Standardelemente:** setzen Sie `hide_search: true`, `hide_title_block: true`, `hide_outline: true`, `hide_toc: true` und `hide_footer_links: true` unter `site.options` in `myst.yml`. Begrenzen Sie Regeln für volle Seitenbreite (`body:has(.custom-page) main.article-grid` und `article.article-grid`) auf Seiten mit einer eigenen Wurzelklasse in `{div}`, damit reguläre Dokumentationsseiten unverändert bleiben.
- **Regeln für MyST-Direktiven und CSS-Selektoren:**
  - Durch Doppelpunkte begrenzte `{div}`-Direktiven benötigen auf jeder Verschachtelungsebene mindestens drei Doppelpunkte (`:::::::{div}` bis `:::{div}`); `::{div}`-Blöcke werden als Klartext ausgegeben.
  - `{div}` akzeptiert kein `:id:`; platzieren Sie MyST-Zielmarken `(section-id)=` direkt über Überschriften, damit `#section-id`- und seitenübergreifende Fragment-Links unter `--strict` gültig sind.
  - `mystmd` entfernt rohe `<svg>`-, `<button>`- und Inline-`style`-Attribute, löst `<article>` auf, wandelt `<dl>`-Listen in `<ul>` um und weist leere `<figure>`-Blöcke unter `--strict` ab.
  - `book-theme` stuft Markdown-Überschriften um eine HTML-Ebene herab (`#` wird `<h2>`, `##` wird `<h3>`) und versieht jede Überschrift mit `class="relative group"`. Stylen Sie niemals einen unqualifizierten `.group`-Selektor in eigenem CSS; grenzen Sie Layoutgruppen als `div.group` oder mit einem Projektpräfix ein.
- **Hash-Anker in der Kopfzeilen-Navigation und Remix-Hydration:** `myst.yml` `site.nav[].url` lehnt Fragment-URLs wie `/#atlas` ab. Deklarieren Sie `/atlas` in `myst.yml`, schreiben Sie beim Post-Build-Staging sowohl unmaskiertes `"/atlas"` als auch JSON-maskiertes `\"/atlas\"` (innerhalb des Remix-Stream-Skripts `window.__reactRouterContext`) in `"${BASE_URL}/#atlas"` um und erzeugen Sie statische Weiterleitungsseiten (`_build/html/atlas/index.html`), damit direkte Aufrufe niemals `404` liefern.
- **Standardmäßiger Dunkelmodus, Client-Hydration und Bewegungssteuerung:**
  - `book-theme` liest `localStorage.getItem("myst:theme")` und schaltet `html.dark` sowie `html.light` um. Um neuen Besuchern standardmäßig den Dunkelmodus anzuzeigen, ohne dass Remix bei der Hydration auf den Hellmodus zurückspringt, setzen Sie `localStorage.setItem("myst:theme", "dark")` im `<head>`, sofern noch kein Wert gespeichert ist.
  - Verschieben Sie eigene DOM-Injektionen (Nachladen eingebetteter `currentColor`-SVGs, Einbinden hochauflösender `<canvas>`-Overlays mit Inline-Fallback-Stilen `position: absolute; inset: 0` sowie Verdrahten von `[data-motion]`-Schaltern) auf `window.load` plus `requestAnimationFrame`. Trennen Sie jeden `MutationObserver`, während Sie innerhalb von Synchronisationsfunktionen Attribute oder Text ändern, um Endlosschleifen des Observers zu verhindern.
  - Lassen Sie Play/Pause-Schaltflächen auch dann sichtbar, wenn auf Betriebssystemebene `prefers-reduced-motion: reduce` aktiv ist, und trennen Sie statische (`*-still.svg`) von animierten (`*.svg`) Dateien, anstatt interne `@media (prefers-reduced-motion: reduce)`-Regeln einzubetten, die eine vom Benutzer gestartete Wiedergabe blockieren.

## Fehlerbehebung

| Symptom | Ursache und Lösung |
| --- | --- |
| Build bricht bei Warnungen ab | `--strict` wertet Warnungen als Fehler; defekte Links, fehlende TOC-Einträge oder ungültige Direktivenoptionen korrigieren |
| `Ambiguous metadata: bleach-…whl` | `tools/lock_from_wheels.py` aus Schritt 4 verwenden, das mit `n.count("/") == 1` nach obersten `.dist-info/METADATA`-Dateien filtert |
| `pip install --require-hashes` schlägt in CI fehl | `requirements.lock` wurde für macOS/ARM aufgelöst oder passt nicht zu `requirements.in`; für Linux x86-64 neu erzeugen (Schritt 4) |
| Erster Workflow-Lauf scheitert bei `Configure Pages` | Der Push lief vor der Aktivierung von `build_type=workflow`; `gh workflow run deploy.yml` manuell starten (Schritt 6) |
| Assets liefern 404 unter `<user>.github.io/<repo>/` oder nach eigener Domain | `BASE_URL` hat sich geändert; `deploy.yml` nach Pages-Änderungen erneut starten, damit `configure-pages` den `base_path` neu berechnet |
| Hash-Links in der Navigation springen auf `/section` zurück und liefern 404 | Sowohl `"/section"` als auch JSON-maskiertes `\"/section\"` in HTML/JSON-Payloads umschreiben und `/section/index.html`-Weiterleitungen ausgeben |
| Cloudflare-Fehler `525` oder veraltetes CSS/JS/SVG nach Deployment | GitHub-Pages-TLS zuerst im DNS-only-Modus bereitstellen, dann `Full (strict)`-Proxy aktivieren und `?v=<sha256>` an ungehashte statische Assets anhängen |
| Unerwartete Rahmen oder Abstände über Überschriften | Eigenes `.group`-CSS trifft MySTs `<h2 class="relative group">`; Selektor auf `div.group` oder eine Klasse mit Präfix einschränken |

## Weitere Informationen

[Architektur und Spezifikation](architecture.md) · [Leitfaden für Mitwirkende](contributing.md) · [Web-Awesome-Autorenleitfaden](components/authoring-guide.md) · [Rechen-Notebooks](notebooks.md) · [UI-Bibliothek](ui-library.md) · [Projekte](projects.md).
