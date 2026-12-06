---
title: Guías
description: Procedimientos prácticos de publicación para el manual de SoftCloud y sitios web independientes con Jupyter Book 2.
---

# Guías

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "guides",
  "locale": "es"
}
```

Publica documentación reproducible y vinculada a sus fuentes con **Jupyter Book 2** y **MyST Markdown**, ya sea dentro de este manual multilingüe o como tu propio sitio web independiente en GitHub Pages y Cloudflare.

- **Autoría en el manual:** añade o actualiza páginas gobernadas en [`soft-cloud-dev/soft-cloud-dev`](https://github.com/soft-cloud-dev/soft-cloud-dev).
- **Publicación web independiente:** compila y despliega un sitio autónomo desde una terminal limpia, siguiendo el despliegue de referencia en vivo en [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)).

## Publica tu primera página

1. Elige la sección de destino del manual y redacta una fuente Markdown en inglés o un cuaderno verificado (núcleo `jb2-python`) siguiendo la [guía de autoría de componentes](components/authoring-guide.md).
2. Registra el documento una sola vez en el archivo raíz [`myst.yml`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/myst.yml) dentro de `project.toc`.
3. Instala las dependencias bloqueadas y ejecuta el flujo completo de validación y compilación local antes de abrir una solicitud de cambios:

```sh
npm ci
node scripts/check-node-dependencies.mjs
BASE_URL="" sh tools/build.sh
```

4. Al editar una página obligatoria listada en `i18n/locales.yml` (o una página ya localizada), actualiza sus versiones traducidas en `i18n/<locale>/` y sincroniza la procedencia mediante `tools/translate_sources.py`. Consulta la [Guía de contribución](contributing.md) para más detalles operativos.

## Publica tu propia web independiente

El siguiente procedimiento de consola extrae el flujo monolingüe esencial de [Arquitectura y especificación](architecture.md) para que puedas publicar un sitio web independiente desde Markdown hacia GitHub Pages y un dominio personalizado.

| Garantía arquitectónica | Implementación independiente |
| --- | --- |
| Dependencias fijadas criptográficamente | `requirements.in` resuelto en `requirements.lock` con resúmenes SHA-256 de ruedas binarias |
| Entorno canónico Linux x86-64 / CPython 3.12 | Archivo de bloqueo multiplataforma verificado en CI sobre `ubuntu-24.04` |
| Validación estricta en compilación | `tools/build.sh` ejecutando `jupyter book build --html --strict` |
| Entrega continua hermética | Flujo de dos etapas de GitHub Actions en `.github/workflows/deploy.yml` |

### Requisitos previos y variables de entorno

Comprueba que `git`, `python3.12`, Node.js 20+ y una CLI de GitHub autenticada (`gh`) estén disponibles (`docker` es opcional porque se incluye una alternativa multiplataforma usando únicamente `pip`):

```sh
git --version && git config user.email && python3.12 --version && node --version && gh auth status
```

Exporta las variables del repositorio una sola vez en la sesión activa de la terminal:

```sh
export GH_USER="$(gh api user --jq .login)"
export SITE_NAME="my-web"
export SITE_TITLE="My Web"
```

### Paso 1. Inicializar el repositorio y las dependencias directas

Crea el repositorio, fija las dependencias directas de Python e ignora los entornos virtuales locales, almacenes de ruedas y artefactos de compilación:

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

### Paso 2. Escribir el contenido Markdown y myst.yml

Crea las páginas iniciales y registra cada archivo fuente en `myst.yml`:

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
Toda página publicada debe figurar bajo `project.toc` en `myst.yml`. Los archivos Markdown no registrados se omiten del sitio compilado.
:::

### Paso 3. Previsualizar localmente y añadir el script de compilación estricta

Instala desde `requirements.in` para la edición local (ya que `requirements.lock` fija resúmenes de ruedas para Linux x86-64 en lugar de macOS o ARM) e inicia el servidor de vista previa en vivo:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.in
jupyter book --version
jupyter book start
```

Añade `tools/build.sh` para que la verificación local ejecute exactamente la misma compilación `--strict` utilizada en CI:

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

### Paso 4. Bloquear ruedas SHA-256 para Linux x86-64

Crea `tools/lock_from_wheels.py`. Filtra específicamente las entradas de nivel superior `n.count("/") == 1 and n.endswith(".dist-info/METADATA")` para que las ruedas que incluyen directorios `.dist-info` anidados (como `bleach`) no fallen con `Ambiguous metadata`:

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

Resuelve el conjunto de ruedas para Linux x86-64 dentro de un contenedor `linux/amd64`:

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
Sin Docker en macOS o ARM, descarga directamente las ruedas de Linux x86-64 con `pip download` y elimina después la dependencia `appnope` exclusiva de macOS:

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

Verifica que cada distribución incluya un resumen SHA-256 (`77` líneas para las versiones anteriores):

```sh
wc -l < requirements.lock
grep -c -- '--hash=sha256:' requirements.lock
```

### Paso 5. Añadir el flujo de despliegue de GitHub Actions Pages

Escribe `.github/workflows/deploy.yml` con acciones fijadas por SHA de confirmación, `ubuntu-24.04`, Python `3.12` (`x64`), Node.js `20` e instalación binaria con verificación de resúmenes:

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

### Paso 6. Crear el repositorio, habilitar Pages y desplegar

Confirma el proyecto, súbelo a GitHub, cambia GitHub Pages a la fuente de compilación `workflow` y lanza una nueva ejecución (el primer envío ocurre antes de habilitar Pages y es normal que falle en `Configure Pages`):

```sh
git add -A
git commit -m "Initial site"
gh repo create "$GH_USER/$SITE_NAME" --public --source . --remote origin --push
gh api -X POST "repos/$GH_USER/$SITE_NAME/pages" -f build_type=workflow
gh workflow run deploy.yml
sleep 5
gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Verifica la URL publicada (`https://<GH_USER>.github.io/<SITE_NAME>/`):

```sh
SITE_URL="$(gh api "repos/$GH_USER/$SITE_NAME/pages" --jq .html_url)"
curl -sI "$SITE_URL" | head -1
```

### Paso 7. Conectar un dominio personalizado y el proxy de Cloudflare

Al servir un sitio de GitHub Pages mediante un dominio personalizado (y opcionalmente pasar el tráfico por Cloudflare), sigue exactamente este orden de aprovisionamiento para evitar errores de negociación TLS `525` y recursos obsoletos en caché:

1. **Crea primero los registros DNS en modo solo DNS:** apunta un subdominio `CNAME` a `<GH_USER>.github.io` (o registros `A` de dominio raíz a `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) con el proxy de Cloudflare desactivado (nube gris) para que GitHub Pages valide el dominio y emita un certificado de Let's Encrypt.
2. **Vincula el dominio y recompila con `BASE_URL` vacío:**

```sh
export SITE_DOMAIN="unix.example.com"
printf '%s\n' "$SITE_DOMAIN" > CNAME
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -f cname="$SITE_DOMAIN"
gh workflow run deploy.yml
```

3. **Fuerza HTTPS y luego activa el proxy en modo `Full (strict)`:** una vez emitido el certificado en GitHub, habilita `https_enforced=true`, configura el modo SSL/TLS de Cloudflare en `Full (strict)` (nunca `Flexible`) y cambia el registro DNS a **Proxied** (nube naranja):

```sh
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -F https_enforced=true
curl -sI "https://$SITE_DOMAIN" | head -1
```

4. **Invalida la caché de recursos estáticos sin hash detrás de Cloudflare:** Cloudflare almacena en caché archivos `.css`, `.js` y `.svg` sin hash en el borde durante cuatro horas (`max-age=14400`, `cf-cache-status: HIT`), incluso cuando el HTML es `DYNAMIC` y GitHub Pages envía `max-age=600`. En un script posterior a la compilación, añade parámetros SHA-256 (`?v=<sha256[:10]>`) a las hojas de estilo, scripts y archivos SVG personalizados para que cada despliegue surta efecto de inmediato sin purgas manuales.

## Personalizar diseño, tema y animaciones en book-theme

Al recrear un diseño visual a medida sobre `book-theme` —como el Routing Atlas desplegado en [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web))—, ten en cuenta el saneador AST de MyST, la hidratación de Remix y el estado del tema:

- **Diseño a ancho completo y supresión de controles del tema:** define `hide_search: true`, `hide_title_block: true`, `hide_outline: true`, `hide_toc: true` y `hide_footer_links: true` bajo `site.options` en `myst.yml`. Limita las reglas de ancho completo (`body:has(.custom-page) main.article-grid` y `article.article-grid`) a páginas con una clase raíz dedicada en `{div}` para no alterar las páginas estándar de documentación.
- **Reglas de directivas MyST y selectores CSS:**
  - Las directivas `{div}` delimitadas por dos puntos requieren al menos tres dos puntos en cada nivel de anidamiento (`:::::::{div}` hasta `:::{div}`); los bloques `::{div}` se muestran como texto literal.
  - `{div}` no admite `:id:`; coloca etiquetas de destino MyST `(section-id)=` justo encima de los encabezados para que los enlaces `#section-id` y los fragmentos entre páginas pasen `--strict`.
  - `mystmd` elimina etiquetas crudas `<svg>`, `<button>` y atributos `style` en línea, desenvuelve `<article>`, convierte listas `<dl>` en `<ul>` y rechaza bloques `<figure>` vacíos bajo `--strict`.
  - `book-theme` desplaza los encabezados Markdown un nivel HTML hacia abajo (`#` pasa a `<h2>`, `##` pasa a `<h3>`) y añade `class="relative group"` a cada encabezado. Nunca apliques estilos a un selector `.group` sin ámbito en tu CSS personalizado; acota los grupos de diseño como `div.group` o usa un prefijo propio.
- **Anclas con hash en la navegación superior e hidratación de Remix:** `myst.yml` `site.nav[].url` rechaza URLs con fragmentos como `/#atlas`. Declara `/atlas` en `myst.yml`, reescribe tanto `"/atlas"` sin escapar como `\"/atlas\"` escapado en JSON (dentro del script de flujo `window.__reactRouterContext` de Remix) hacia `"${BASE_URL}/#atlas"` tras la compilación, y genera redirecciones estáticas de respaldo (`_build/html/atlas/index.html`) para que las visitas directas nunca devuelvan `404`.
- **Modo oscuro predeterminado, hidratación en cliente y controles de movimiento:**
  - `book-theme` consulta `localStorage.getItem("myst:theme")` y alterna `html.dark` y `html.light`. Para mostrar el modo oscuro por defecto a nuevos visitantes sin que Remix vuelva al modo claro al hidratar, inicializa `localStorage.setItem("myst:theme", "dark")` en `<head>` cuando no exista valor previo.
  - Pospón la inyección DOM personalizada (carga de archivos SVG en línea con `currentColor`, montaje de capas `<canvas>` de alto DPR con estilos de respaldo en línea `position: absolute; inset: 0` y conexión de controles `[data-motion]`) hasta `window.load` más `requestAnimationFrame`. Desconecta cualquier `MutationObserver` mientras actualices atributos o texto dentro de callbacks de sincronización para evitar bucles infinitos.
  - Mantén visibles los botones Play/Pause incluso cuando `prefers-reduced-motion: reduce` esté activo en el sistema operativo, y separa los archivos estáticos (`*-still.svg`) de los animados (`*.svg`) en lugar de incrustar reglas internas `@media (prefers-reduced-motion: reduce)` que impidan la reproducción iniciada por el usuario.

## Solución de problemas

| Síntoma | Causa y solución |
| --- | --- |
| La compilación falla por advertencias | `--strict` convierte advertencias en errores; corrige enlaces rotos, entradas faltantes en el TOC u opciones inválidas |
| `Ambiguous metadata: bleach-…whl` | Usa `tools/lock_from_wheels.py` del Paso 4 filtrando `n.count("/") == 1` para el `.dist-info/METADATA` de nivel superior |
| `pip install --require-hashes` falla en CI | `requirements.lock` se resolvió para macOS/ARM o no coincide con `requirements.in`; regénéralo para Linux x86-64 (Paso 4) |
| La primera ejecución falla en `Configure Pages` | El envío se ejecutó antes de activar `build_type=workflow`; lanza `gh workflow run deploy.yml` (Paso 6) |
| Errores 404 de recursos en `<user>.github.io/<repo>/` o tras añadir dominio propio | Cambió `BASE_URL`; vuelve a ejecutar `deploy.yml` tras actualizar Pages para que `configure-pages` recalcule `base_path` |
| Los enlaces hash del menú vuelven a `/section` y dan 404 | Reescribe tanto `"/section"` como `\"/section\"` escapado en JSON en los archivos HTML/JSON y genera redirecciones `/section/index.html` |
| Error `525` de Cloudflare o CSS/JS/SVG desactualizados tras desplegar | Aprovisiona TLS de GitHub Pages en modo solo DNS antes de activar el proxy `Full (strict)` y añade hashes `?v=<sha256>` a los recursos estáticos |
| Bordes o espacios inesperados sobre los encabezados | Tu regla `.group` coincidió con `<h2 class="relative group">` de MyST; acota el selector a `div.group` o a una clase con prefijo |

## Más recursos

[Arquitectura y especificación](architecture.md) · [Guía de contribución](contributing.md) · [Guía de autoría de Web Awesome](components/authoring-guide.md) · [Cuadernos computacionales](notebooks.md) · [Biblioteca UI](ui-library.md) · [Proyectos](projects.md).
