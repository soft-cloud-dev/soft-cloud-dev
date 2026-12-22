# Architektura i referencja memorandum

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "architecture",
  "locale": "pl"
}
```

Specyfikacje potoku obliczeniowego Software Cloud, szkieletu repozytorium oraz środowiska budowania.

---

## 1. Przegląd i zasady projektowe

Platforma referencyjna **Software Cloud** ([my.softcloud.dev](https://my.softcloud.dev/)) została zaprojektowana wokół ścisłego determinizmu obliczeniowego, powtarzalności i bezpieczeństwa. Oparta na **Jupyter Book 2 (JB2)**, **MyST Markdown**, **Web Awesome 3.16.0 (Lit SSR DSD)** oraz **Systemie identyfikacji wizualnej (`1.0.0-rc.4`)**, weryfikuje każdy artefakt przed wdrożeniem.

Łączy cztery aktywne filary inżynierskie SoftCloud pod jednym kontraktem specyfikacji:
1. **Systemy i laboratoria (`Triskelion`)**: [SoftCloud Node Linux](projects/linux.md) i [Laboratorium FreeBSD](projects/freebsd-lab.md).
2. **Rejestry internetowe (`Path`)**: [NSDB i RIRDB](projects/registries.md) — dzienne delegacje DNS oraz połączone zasoby 5 RIR.
3. **Inteligencja leksykalna (`Asterisk`)**: [TokenDB i Lexical Market](projects/tokendb.md) — leksykony segmentacji CAS i dekodery Viterbiego.
4. **Bezpieczeństwo, dostęp i trasowanie (`Cross` / `Junction`)**: [Browser Gateway](projects/browser-gateway.md), [FreeIPA](projects/freeipa.md) oraz `networks.solutions`.

### Główne założenia architektoniczne

1. **Deterministyczne blokowanie zależności**: Wszystkie uruchomieniowe dystrybucje języka Python i ich zależności przechodnie są przypięte dokładnymi wersjami oraz kryptograficznymi skrótami SHA-256 (`--require-hashes`, `--only-binary=:all:`).
2. **Kanoniczne środowisko wykonawcze**: Kompilacje oraz wykonania notatników są ukierunkowane na **CPython 3.12.14 na platformie Linux x86-64**, izolując stan wykonania i zapobiegając dryfowi architektury.
3. **Jawna walidacja profilu i zasobów**: Samodzielne walidatory (`tools/check_profile.py`, `scripts/verify-identity-assets.py`, `scripts/validate-build.py`) wymuszają integralność schematu, deterministyczną geometrię, kontrast WCAG, hydrację Lit SSR DSD i kompletność spisu treści.
4. **Powtarzalne ciągłe dostarczanie**: GitHub Actions uruchamia zweryfikowany wielojęzyczny potok w izolowanym runnerze, buduje artefakty w trybie `--strict` i wdraża je pod adresem [my.softcloud.dev](https://my.softcloud.dev/).

---

## 2. Układ i topologia repozytorium

Repozytorium porządkuje warstwy dokumentacji, laboratoria wykonywalne, tokeny projektowe, źródła wielojęzyczne i narzędzia weryfikacji w przejrzystą topologię katalogów:

```text
soft-cloud-dev/
├── .github/workflows/deploy.yml  # Automated CI/CD build & Pages deployment
├── assets/
│   ├── plugins/                  # MyST plugins (Web Awesome SSR bridge)
│   ├── python/                   # softcloud_ui & URL/attribute policy helpers
│   └── static/identity/rc.4/     # Versioned rc.4 SVG, CSS, JSON & motion assets
├── components/                   # Web Awesome 3.16.0 catalog & design tokens
├── design-system/                # Unified tokens, layouts, WCAG & integration docs
├── i18n/                         # Glossary & localized docs (pl, de, es, fr)
├── identity/                     # Canonical marks, grammar & interactive specimen
├── notebooks/                    # experiment.ipynb, webawesome-docs.ipynb, identity-geometry.ipynb
├── projects/                     # Linux, FreeBSD Lab, Registries, TokenDB, Browser Gateway, FreeIPA
├── scripts/                      # Lit SSR transform, staging & build/asset validators
├── tests/                        # Python, Node.js, and Playwright conformance suites
├── tools/                        # build_locales.py, check_profile.py, translate_sources.py, generate_audio.py
├── widgets/                      # identity-lab.mjs, identity-showcase.mjs, voice-player.mjs, language-switcher.mjs
├── architecture.md               # Architecture reference & memorandum specifications
├── CNAME                         # Custom domain mapping (my.softcloud.dev)
├── myst.yml                      # Jupyter Book 2 project configuration
├── requirements.in               # Top-level Python dependencies
└── requirements.lock             # Cryptographically pinned wheel lockfile
```

---

## 3. Specyfikacje szkieletu memorandum

Poniższe sekcje dokumentują dosłowne pliki szkieletowe i specyfikacje zdefiniowane w memorandum repozytorium.

### 3.1. `LICENSE`

Repozytorium jest rozpowszechniane na otwartej licencji **BSD 2-Clause License**:

```text
Copyright (c) 2026, Project Contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### 3.2. `.gitignore`

Ścisłe reguły wykluczeń utrzymują lokalne artefakty pamięci podręcznej, katalogi pakietów wheel oraz środowiska wirtualne poza kontrolą wersji:

```text
.venv/
.lock-venv/
.wheelhouse/
_build/
__pycache__/
.ipynb_checkpoints/
```

### 3.3. `requirements.in`

Bezpośrednie wymagania najwyższego poziomu definiujące narzędzia obliczeniowego środowiska uruchomieniowego:

```text
jupyter-book==2.2.0
ipykernel==8.1.1
PyYAML==6.0.4
```

### 3.4. `myst.yml`

Plik konfiguracyjny określający strukturę książki, metadane, identyfikację wizualną oraz spis treści:

```yaml
version: 1
project:
  title: Software Cloud
  description: Computational publication and research platform for Software Cloud.
  github: https://github.com/soft-cloud-dev/soft-cloud-dev
  toc:
    - file: README.md
    - file: introduction.md
    - file: architecture.md
    - title: Computational Notebooks
      children:
        - file: notebooks/experiment.ipynb
site:
  template: book-theme
  options:
    logo: images/logo.svg
    logo_dark: images/logo-dark.svg
    favicon: images/favicon.ico
```

*(Uwaga: Pierwotne memorandum szkieletowe definiowało tytuł jako `Research Book` oraz repozytorium jako `https://github.com/OWNER/REPOSITORY`; wartości te zaktualizowano, aby odpowiadały aktywnemu wdrożeniu Software Cloud i domenie niestandardowej.)*

### 3.5. Notatnik obliczeniowy: `notebooks/experiment.ipynb`

Wykonywalny notatnik weryfikacyjny uruchamiany przez Jupyter Book podczas procesu kompilacji w celu zagwarantowania prawidłowego stanu środowiska uruchomieniowego:

```json
{
 "cells": [
  {
   "cell_type": "markdown",
   "metadata": {},
   "source": [
    "# Computational Verification\n",
    "Environment runtime validation notebook."
   ]
  },
  {
   "cell_type": "code",
   "execution_count": null,
   "metadata": {},
   "outputs": [],
   "source": [
    "import sys\n",
    "print(\"Executable:\", sys.executable)\n",
    "print(\"Version:\", sys.version)\n",
    "assert sys.version_info[:3] == (3, 12, 14)"
   ]
  }
 ],
 "metadata": {
  "kernelspec": {
   "display_name": "Python (JB2)",
   "language": "python",
   "name": "jb2-python"
  },
  "language_info": {
   "name": "python",
   "version": "3.12.14"
  }
 },
 "nbformat": 4,
 "nbformat_minor": 5
}
```

---

## 4. Łańcuch narzędzi budowania i utrzymania

### 4.1. Generator pliku blokady: `tools/lock_from_wheels.py`

To narzędzie utrzymaniowe analizuje archiwa pakietów wheel w katalogu `.wheelhouse/`, wyodrębnia ich znormalizowane metadane dystrybucyjne, oblicza sumy kontrolne SHA-256 i generuje ściśle przypięty plik `requirements.lock`:

```python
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
        names = [n for n in archive.namelist() if n.endswith(".dist-info/METADATA")]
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
```

### 4.2. Walidator wstępny profilu: `tools/check_profile.py`

Silnik walidacji gwarantuje czystość profilu oraz ścisłe przestrzeganie kontraktu publikacyjnego:

```python
import json
import os
import re
import sys
from importlib.metadata import version
from pathlib import Path

import yaml
from jupyter_client.kernelspec import KernelSpecManager

def require(condition, message):
    if not condition:
        raise SystemExit(message)

root = Path.cwd().resolve()
require(sys.implementation.name == "cpython", "CPython required")
require(sys.version_info[:3] == (3, 12, 14), "Python 3.12.14 required")
require(sys.prefix != sys.base_prefix, "Activate the project virtualenv")
for package, expected in {
    "jupyter-book": "2.2.0", "ipykernel": "8.1.1", "PyYAML": "6.0.4"
}.items():
    require(version(package) == expected, f"Wrong version: {package}")
require(version("jupyter-server"), "Jupyter Server required")
for name in ("JUPYTER_BASE_URL", "JUPYTER_TOKEN", "READTHEDOCS_CANONICAL_URL"):
    require(not os.environ.get(name), f"Unexpected environment override: {name}")
require("BASE_URL" in os.environ, "Set BASE_URL explicitly; empty is valid")
base = os.environ["BASE_URL"]
require(base == "" or (base.startswith("/") and not base.startswith("//")
        and not base.endswith("/") and not any(c in base for c in "?#\n\r")),
        "BASE_URL must be empty or a path prefix such as /docs")

kernel_dir = Path(sys.prefix) / "share/jupyter/kernels/jb2-python"
spec = json.loads((kernel_dir / "kernel.json").read_text())
require(Path(spec["argv"][0]).absolute() == Path(sys.executable).absolute(),
        "Kernel does not launch this environment's Python")
resolved = KernelSpecManager().get_kernel_spec("jb2-python")
require(Path(resolved.resource_dir).resolve() == kernel_dir.resolve(),
        "Another kernelspec overrides the project kernel")

def local_file(value):
    require(isinstance(value, str), "Source path must be a string")
    path = root / value
    require(not Path(value).is_absolute(), f"Absolute source path: {value}")
    require(path.resolve().is_relative_to(root), f"External path: {value}")
    require(path.is_file(), f"Missing source or asset: {value}")
    return path

config = yaml.safe_load(Path("myst.yml").read_text())
require(isinstance(config, dict) and config.get("version") == 1,
        "Expected myst.yml version: 1")
require("extends" not in config, "Configuration inheritance needs a profile extension")
project = config.get("project", {})
require(not project.get("plugins"), "Custom plugins need a profile extension")
require(not project.get("exclude"), "Project exclusions are not accepted")
toc = project.get("toc")
require(isinstance(toc, list) and toc, "Explicit nonempty project.toc required")
site = config.get("site", {})
require(site.get("template") == "book-theme", "Expected book-theme selector")
local_file(site.get("options", {}).get("logo"))
files = []

def walk(entries):
    require(isinstance(entries, list), "TOC children must be a list")
    for entry in entries:
        require(isinstance(entry, dict), "TOC entry must be a mapping")
        require(set(entry) <= {"file", "title", "children"},
                "Unsupported TOC entry; use file/title/children")
        require("file" in entry or entry.get("children"), "Empty TOC entry")
        if "file" in entry:
            files.append(local_file(entry["file"]))
        if "children" in entry:
            walk(entry["children"])

walk(toc)
require(len({p.resolve() for p in files}) == len(files), "Duplicate TOC file")
for path in Path("notebooks").rglob("*.ipynb"):
    if ".ipynb_checkpoints" not in path.parts:
        require(path.resolve() in {p.resolve() for p in files},
                f"Notebook absent from TOC: {path}")

banned = {"skip-execution", "raises-exception"}

def check_controls(value, label):
    if isinstance(value, dict):
        execute = value.get("execute")
        if isinstance(execute, dict):
            require(execute.get("skip") in (None, False), f"Execution skipped: {label}")
        tags = value.get("tags", [])
        if isinstance(tags, (list, str)):
            require(not any(tag in tags for tag in banned), f"Forbidden tag: {label}")
        for child in value.values():
            check_controls(child, label)
    elif isinstance(value, list):
        for child in value:
            check_controls(child, label)

def check_kernel(metadata, label):
    expected = {"name": "jb2-python", "display_name": "Python (JB2)", "language": "python"}
    actual = metadata.get("kernelspec", {})
    require(all(actual.get(k) == v for k, v in expected.items()),
            f"Wrong or absent kernelspec: {label}")

check_controls(config, "myst.yml")
for path in files:
    if path.suffix == ".ipynb":
        notebook = json.loads(path.read_text())
        check_controls(notebook.get("metadata", {}), path)
        cells = notebook.get("cells", [])
        for cell in cells:
            check_controls(cell.get("metadata", {}), path)
        computational = any(c.get("cell_type") == "code" for c in cells)
        computational = computational or any(
            "{ev" "al}" in "".join(c.get("source", []))
            or "{code-" "cell}" in "".join(c.get("source", []))
            for c in cells if c.get("cell_type") == "markdown")
        if computational:
            check_kernel(notebook.get("metadata", {}), path)
    elif path.suffix == ".md":
        text = path.read_text()
        front = re.match(r"\A---\r?\n(.*?)\r?\n---(?:\r?\n|\Z)", text, re.S)
        metadata = yaml.safe_load(front.group(1)) or {} if front else {}
        require(isinstance(metadata, dict), f"Invalid frontmatter: {path}")
        check_controls(metadata, path)
        if "{code-" "cell}" in text or "{ev" "al}" in text:
            check_kernel(metadata, path)
            require(not any(tag in text for tag in banned),
                    f"Review executable Markdown execution controls: {path}")
require(not Path("_config.yml").exists() and not Path("_toc.yml").exists(),
        "Remove legacy configuration from this profile")
print(f"Preflight passed for {len(files)} TOC files")
```

### 4.3. Hermetyczny skrypt budowania: `tools/build.sh`

Skrypt powłoki koordynujący walidację wstępną, czyszczenie pamięci podręcznej oraz ścisłą kompilację:

```sh
#!/bin/sh
set -eu
export JB_ALLOW_NODEENV=0
command -v node
command -v npm
node --version
npm --version
python --version
python -m pip --version
python tools/check_profile.py
jupyter book --version
jupyter book clean --all --execute -y
jupyter book build --html --strict --execute
test -s _build/html/index.html
```

---

## 5. Ciągłe wdrażanie: `.github/workflows/deploy.yml`

Potok CI/CD wdraża publikację w usłudze GitHub Pages przy każdym wypchnięciu zmian do gałęzi `main`:

```yaml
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
          python-version: '3.12.14'
          architecture: x64

      - name: Install locked environment
        run: |
          python -c 'import sys; assert sys.implementation.name == "cpython" and sys.version_info[:3] == (3, 12, 14), sys.version'
          python -m venv .venv
          .venv/bin/python -m pip --version
          .venv/bin/python -m pip install \
            --require-hashes \
            --only-binary=:all: \
            -r requirements.lock
          .venv/bin/python -m pip check
          .venv/bin/python -m ipykernel install \
            --sys-prefix \
            --name jb2-python \
            --display-name 'Python (JB2)'

      - name: Validate and build publication artifact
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
```

---

## 6. Deterministyczne rozwiązywanie zależności

Aby zagwarantować zgodność binarną z maszyną wykonawczą Ubuntu CI, plik `requirements.lock` został wygenerowany wewnątrz kontenera Linux/x86-64 z interpreterem CPython 3.12.14:

```sh
python3.12 -m venv .lock-venv
mkdir .wheelhouse
.lock-venv/bin/python -m pip download \
    --only-binary=:all: \
    --dest .wheelhouse \
    -r requirements.in
.lock-venv/bin/python tools/lock_from_wheels.py .wheelhouse requirements.lock
rm -rf .lock-venv .wheelhouse
```

Wynikowy plik blokady przypina wszystkie 77 dystrybucji binarnych za pomocą skrótów SHA-256, zapewniając pełną izolację i powtarzalność każdego kroku budowania.
