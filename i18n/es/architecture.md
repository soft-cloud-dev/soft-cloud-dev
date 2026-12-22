# Arquitectura y referencia del memorando

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "architecture",
  "locale": "es"
}
```

Especificaciones de la canalización computacional, la estructura base del repositorio y el entorno de compilación de Software Cloud.

---

## 1. Descripción general y principios de diseño

La **Plataforma de Referencia Software Cloud** ([my.softcloud.dev](https://my.softcloud.dev/)) está diseñada en torno a un estricto determinismo computacional, reproducibilidad y seguridad. Construida sobre **Jupyter Book 2 (JB2)**, **MyST Markdown**, **Web Awesome 3.16.0 (Lit SSR DSD)** y el **Sistema de Identidad Visual (`1.0.0-rc.4`)**, cada artefacto se verifica antes del despliegue.

Consolida cuatro pilares activos de ingeniería bajo un contrato unificado de especificación:
1. **Sistemas y laboratorios (`Triskelion`)**: [SoftCloud Node Linux](projects/linux.md) y [Laboratorio FreeBSD](projects/freebsd-lab.md).
2. **Registros de Internet (`Path`)**: [NSDB y RIRDB](projects/registries.md) con delegaciones DNS diarias y recursos de los 5 RIR.
3. **Inteligencia léxica (`Asterisk`)**: [TokenDB y Lexical Market](projects/tokendb.md) para léxicos CAS de segmentación y decodificadores Viterbi.
4. **Seguridad, acceso y enrutamiento (`Cross` / `Junction`)**: [Browser Gateway](projects/browser-gateway.md), [FreeIPA](projects/freeipa.md) y `networks.solutions`.

### Principios arquitectónicos fundamentales

1. **Bloqueo determinista de dependencias**: Todas las distribuciones de Python en tiempo de ejecución y sus dependencias transitivas están fijadas con versiones exactas y resúmenes criptográficos SHA-256 (`--require-hashes`, `--only-binary=:all:`).
2. **Entorno de ejecución canónico**: Las compilaciones y ejecuciones de cuadernos apuntan a **CPython 3.12.14 en Linux x86-64**, aislando el estado de ejecución y evitando la deriva arquitectónica.
3. **Validación explícita de perfil y recursos**: Validadores independientes (`tools/check_profile.py`, `scripts/verify-identity-assets.py`, `scripts/validate-build.py`) verifican integridad del esquema, geometría determinista, contraste WCAG, hidratación Lit SSR DSD y completitud de la tabla de contenidos.
4. **Entrega continua reproducible**: GitHub Actions ejecuta la canalización multilingüe en un ejecutor aislado, compila en modo `--strict` y despliega en [my.softcloud.dev](https://my.softcloud.dev/).

---

## 2. Diseño y topología del repositorio

El repositorio organiza capas de documentación, laboratorios ejecutables, tokens de diseño, fuentes traducidas y herramientas de verificación en una topología auditable:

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

## 3. Especificaciones de la estructura del memorando

Las siguientes secciones documentan los archivos base literales y las especificaciones definidas en el memorando del repositorio.

### 3.1. `LICENSE`

El repositorio se distribuye bajo la licencia de código abierto **BSD 2-Clause License**:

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

Las reglas estrictas de exclusión mantienen los artefactos de caché locales, los directorios wheelhouse y los entornos virtuales fuera del control de versiones:

```text
.venv/
.lock-venv/
.wheelhouse/
_build/
__pycache__/
.ipynb_checkpoints/
```

### 3.3. `requirements.in`

Requisitos directos de nivel superior que definen las herramientas del entorno de ejecución computacional:

```text
jupyter-book==2.2.0
ipykernel==8.1.1
PyYAML==6.0.4
```

### 3.4. `myst.yml`

El archivo de configuración que rige la estructura del libro, los metadatos, la identidad visual y la tabla de contenidos:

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

*(Nota: El memorando fundacional definía originalmente el título como `Research Book` y el repositorio como `https://github.com/OWNER/REPOSITORY`; esto se actualizó para coincidir con el despliegue activo de Software Cloud y su dominio personalizado).*

### 3.5. Cuaderno computacional: `notebooks/experiment.ipynb`

Un cuaderno de verificación ejecutable que Jupyter Book ejecuta durante el proceso de compilación para garantizar la salud del entorno de ejecución:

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

## 4. Cadena de herramientas de compilación y mantenimiento

### 4.1. Generador de archivo de bloqueo: `tools/lock_from_wheels.py`

Esta utilidad de mantenimiento analiza los archivos wheel en `.wheelhouse/`, extrae sus metadatos de distribución normalizados, calcula sus sumas de verificación SHA-256 y produce un archivo `requirements.lock` estrictamente fijado:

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

### 4.2. Validador previo de perfil: `tools/check_profile.py`

El motor de validación garantiza la pureza del perfil y el cumplimiento estricto del contrato de publicación:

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

### 4.3. Ejecutor de compilación hermética: `tools/build.sh`

El script de shell que orquesta la validación previa, la purga de caché y la compilación estricta:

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

## 5. Despliegue continuo: `.github/workflows/deploy.yml`

La canalización CI/CD despliega la publicación en GitHub Pages en cada envío a la rama `main`:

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

## 6. Resolución determinista de dependencias

Para garantizar la compatibilidad binaria con el ejecutor de Ubuntu CI, `requirements.lock` se generó dentro de un contenedor Linux/x86-64 con CPython 3.12.14:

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

El archivo de bloqueo resultante fija las 77 distribuciones binarias con resúmenes SHA-256, asegurando que cada paso de compilación esté completamente aislado y sea reproducible.
