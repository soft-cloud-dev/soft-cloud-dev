---
title: Guides
description: Procédures pratiques de publication pour le manuel SoftCloud et les sites web autonomes avec Jupyter Book 2.
---

# Guides

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "guides",
  "locale": "fr"
}
```

Publiez une documentation reproductible et reliée à ses sources avec **Jupyter Book 2** et **MyST Markdown** — soit au sein de ce manuel multilingue, soit sous forme de site web autonome sur GitHub Pages et Cloudflare.

- **Rédaction dans le manuel :** ajoutez ou mettez à jour des pages gouvernées dans [`soft-cloud-dev/soft-cloud-dev`](https://github.com/soft-cloud-dev/soft-cloud-dev).
- **Publication web autonome :** compilez et déployez un site indépendant depuis un shell propre, sur le modèle du déploiement de référence en ligne sur [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)).

## Publier sa première page

1. Choisissez la section cible du manuel et rédigez une source Markdown en anglais ou un carnet vérifié (noyau `jb2-python`) en suivant le [guide de rédaction de composants](components/authoring-guide.md).
2. Enregistrez le document une seule fois dans le fichier racine [`myst.yml`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/myst.yml) sous `project.toc`.
3. Installez les dépendances verrouillées et exécutez l'intégralité du pipeline local de validation et de compilation avant d'ouvrir une demande de fusion :

```sh
npm ci
node scripts/check-node-dependencies.mjs
BASE_URL="" sh tools/build.sh
```

4. Lors de la modification d'une page obligatoire listée dans `i18n/locales.yml` (ou d'une page déjà traduite), mettez à jour ses équivalents localisés sous `i18n/<locale>/` et synchronisez la provenance avec `tools/translate_sources.py`. Consultez le [Guide de contribution](contributing.md) pour les détails opérationnels.

## Publier votre propre site web autonome

La procédure shell ci-dessous extrait le pipeline monolingue essentiel du document [Architecture et spécification](architecture.md) afin de publier un site web indépendant depuis Markdown vers GitHub Pages et un domaine personnalisé.

| Garantie architecturale | Implémentation autonome |
| --- | --- |
| Dépendances verrouillées cryptographiquement | `requirements.in` résolu dans `requirements.lock` avec empreintes SHA-256 des wheels |
| Cible canonique Linux x86-64 / CPython 3.12 | Fichier de verrouillage multiplateforme vérifié en CI sur `ubuntu-24.04` |
| Validation stricte à la compilation | `tools/build.sh` exécutant `jupyter book build --html --strict` |
| Livraison continue hermétique | Flux GitHub Actions en deux étapes dans `.github/workflows/deploy.yml` |

### Prérequis et variables du shell

Vérifiez que `git`, `python3.12`, Node.js 20+ et une CLI GitHub authentifiée (`gh`) sont disponibles (`docker` est facultatif car une solution multiplateforme reposant uniquement sur `pip` est fournie) :

```sh
git --version && git config user.email && python3.12 --version && node --version && gh auth status
```

Exportez les variables du dépôt une seule fois dans la session shell active :

```sh
export GH_USER="$(gh api user --jq .login)"
export SITE_NAME="my-web"
export SITE_TITLE="My Web"
```

### Étape 1. Initialiser le dépôt et les dépendances directes

Créez le dépôt, figez les dépendances Python directes et ignorez les environnements virtuels locaux, répertoires de wheels et artefacts de compilation :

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

### Étape 2. Rédiger le contenu Markdown et myst.yml

Créez vos premières pages et enregistrez chaque fichier source dans `myst.yml` :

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
Chaque page publiée doit figurer sous `project.toc` dans `myst.yml`. Les fichiers Markdown non enregistrés sont omis du site compilé.
:::

### Étape 3. Prévisualiser localement et ajouter le script de compilation stricte

Installez à partir de `requirements.in` pour l'édition locale (car `requirements.lock` fige les empreintes de wheels Linux x86-64 plutôt que macOS ou ARM) et démarrez le serveur d'aperçu en direct :

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.in
jupyter book --version
jupyter book start
```

Ajoutez `tools/build.sh` pour que la vérification locale exécute exactement la même compilation `--strict` qu'en CI :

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

### Étape 4. Verrouiller les wheels SHA-256 pour Linux x86-64

Créez `tools/lock_from_wheels.py`. Filtrez spécifiquement les entrées de premier niveau `n.count("/") == 1 and n.endswith(".dist-info/METADATA")` afin que les wheels embarquant des répertoires `.dist-info` imbriqués (comme `bleach`) n'échouent pas avec `Ambiguous metadata` :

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

Résolvez l'ensemble de wheels Linux x86-64 dans un conteneur `linux/amd64` :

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
Sans Docker sur macOS ou ARM, téléchargez directement les wheels Linux x86-64 avec `pip download`, puis supprimez la dépendance `appnope` propre à macOS :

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

Vérifiez que chaque distribution possède une empreinte SHA-256 (`77` lignes pour les versions ci-dessus) :

```sh
wc -l < requirements.lock
grep -c -- '--hash=sha256:' requirements.lock
```

### Étape 5. Ajouter le workflow GitHub Actions Pages

Écrivez `.github/workflows/deploy.yml` avec des actions épinglées par SHA de commit, `ubuntu-24.04`, Python `3.12` (`x64`), Node.js `20` et une installation binaire exigeant la vérification des empreintes :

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

### Étape 6. Créer le dépôt, activer Pages et déployer

Validez le projet, poussez-le sur GitHub, basculez GitHub Pages sur la source `workflow` et lancez une nouvelle exécution (le premier push s'exécute avant l'activation de Pages et échoue normalement à l'étape `Configure Pages`) :

```sh
git add -A
git commit -m "Initial site"
gh repo create "$GH_USER/$SITE_NAME" --public --source . --remote origin --push
gh api -X POST "repos/$GH_USER/$SITE_NAME/pages" -f build_type=workflow
gh workflow run deploy.yml
sleep 5
gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Vérifiez l'URL publiée (`https://<GH_USER>.github.io/<SITE_NAME>/`) :

```sh
SITE_URL="$(gh api "repos/$GH_USER/$SITE_NAME/pages" --jq .html_url)"
curl -sI "$SITE_URL" | head -1
```

### Étape 7. Associer un domaine personnalisé et le proxy Cloudflare

Lorsque vous servez un site GitHub Pages derrière un domaine personnalisé (et que vous faites éventuellement transiter le trafic par Cloudflare), respectez exactement cet ordre de configuration pour éviter les erreurs TLS `525` et la mise en cache d'anciens fichiers :

1. **Créez d'abord les enregistrements DNS en mode DNS uniquement :** faites pointer un sous-domaine `CNAME` vers `<GH_USER>.github.io` (ou des enregistrements `A` d'apex vers `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) avec le proxy Cloudflare désactivé (nuage gris) afin que GitHub Pages vérifie le domaine et émette un certificat Let's Encrypt.
2. **Associez le domaine et recompilez avec un `BASE_URL` vide :**

```sh
export SITE_DOMAIN="unix.example.com"
printf '%s\n' "$SITE_DOMAIN" > CNAME
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -f cname="$SITE_DOMAIN"
gh workflow run deploy.yml
```

3. **Forcez HTTPS puis activez le proxy en mode `Full (strict)` :** une fois le certificat émis par GitHub, activez `https_enforced=true`, réglez le mode SSL/TLS de Cloudflare sur `Full (strict)` (jamais `Flexible`) et passez l'enregistrement DNS en mode **Proxied** (nuage orange) :

```sh
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -F https_enforced=true
curl -sI "https://$SITE_DOMAIN" | head -1
```

4. **Versionnez les ressources statiques non hachées derrière Cloudflare :** Cloudflare met en cache les fichiers `.css`, `.js` et `.svg` non hachés en périphérie pendant quatre heures (`max-age=14400`, `cf-cache-status: HIT`), même lorsque les réponses HTML sont `DYNAMIC` et que GitHub Pages envoie `max-age=600`. Dans un script post-compilation, ajoutez des paramètres SHA-256 (`?v=<sha256[:10]>`) aux références de feuilles de style, scripts et SVG personnalisés afin que chaque déploiement prenne effet immédiatement sans purge manuelle.

## Personnaliser la mise en page, le thème et les animations dans book-theme

Lorsque vous recréez un design sur mesure au-dessus de `book-theme` — à l'image du Routing Atlas déployé sur [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)) — tenez compte de l'assainisseur AST de MyST, de l'hydratation Remix et de l'état du thème :

- **Mise en page pleine largeur et masquage de l'interface du thème :** définissez `hide_search: true`, `hide_title_block: true`, `hide_outline: true`, `hide_toc: true` et `hide_footer_links: true` sous `site.options` dans `myst.yml`. Limitez les surcharges pleine largeur (`body:has(.custom-page) main.article-grid` et `article.article-grid`) aux pages dotées d'une classe racine dédiée sur `{div}` afin de préserver les pages documentaires classiques.
- **Règles sur les directives MyST et sélecteurs CSS :**
  - Les directives `{div}` délimitées par des deux-points exigent au moins trois deux-points à chaque niveau d'imbrication (`:::::::{div}` jusqu'à `:::{div}`) ; les blocs `::{div}` sont rendus comme du texte brut.
  - `{div}` n'accepte pas `:id:` ; placez des étiquettes cibles MyST `(section-id)=` juste au-dessus des titres pour que les liens `#section-id` et les fragments inter-pages passent `--strict`.
  - `mystmd` supprime les balises brutes `<svg>`, `<button>` et les attributs `style` en ligne, déballe `<article>`, convertit les listes `<dl>` en `<ul>` et rejette les blocs `<figure>` vides sous `--strict`.
  - `book-theme` décale les titres Markdown d'un niveau HTML vers le bas (`#` devient `<h2>`, `##` devient `<h3>`) et ajoute `class="relative group"` à chaque titre. Ne stylez jamais un sélecteur `.group` non qualifié dans votre CSS personnalisé ; ciblez `div.group` ou utilisez un préfixe propre au projet.
- **Ancres avec fragment dans la navigation supérieure et hydratation Remix :** `myst.yml` `site.nav[].url` refuse les URL à fragment telles que `/#atlas`. Déclarez `/atlas` dans `myst.yml`, réécrivez à la fois `"/atlas"` non échappé et `\"/atlas\"` échappé en JSON (dans le script de flux `window.__reactRouterContext` de Remix) vers `"${BASE_URL}/#atlas"` après la compilation, et générez des redirections statiques de secours (`_build/html/atlas/index.html`) afin que les accès directs ne renvoient jamais `404`.
- **Mode sombre par défaut, hydratation côté client et contrôles d'animation :**
  - `book-theme` lit `localStorage.getItem("myst:theme")` et bascule `html.dark` et `html.light`. Pour afficher le mode sombre par défaut aux nouveaux visiteurs sans que Remix ne revienne au mode clair lors de l'hydratation, initialisez `localStorage.setItem("myst:theme", "dark")` dans `<head>` lorsqu'aucune valeur n'est définie.
  - Différez l'injection DOM personnalisée (chargement des SVG en ligne utilisant `currentColor`, montage des calques `<canvas>` haute densité avec styles de repli en ligne `position: absolute; inset: 0` et câblage des boutons `[data-motion]`) jusqu'à `window.load` suivi de `requestAnimationFrame`. Déconnectez tout `MutationObserver` pendant les mises à jour d'attributs ou de texte dans les fonctions de synchronisation afin d'éviter les boucles infinies.
  - Gardez les boutons d'animation Play/Pause visibles même lorsque `prefers-reduced-motion: reduce` est activé au niveau du système d'exploitation, et séparez les fichiers statiques (`*-still.svg`) des fichiers animés (`*.svg`) au lieu d'intégrer des règles internes `@media (prefers-reduced-motion: reduce)` qui bloquent la lecture déclenchée par l'utilisateur.

## Dépannage

| Symptôme | Cause et résolution |
| --- | --- |
| La compilation échoue sur des avertissements | `--strict` transforme les avertissements en erreurs ; corrigez les liens cassés, entrées TOC manquantes ou options invalides |
| `Ambiguous metadata: bleach-…whl` | Utilisez `tools/lock_from_wheels.py` de l'Étape 4 filtrant `n.count("/") == 1` pour le fichier `.dist-info/METADATA` principal |
| `pip install --require-hashes` échoue en CI | `requirements.lock` a été généré pour macOS/ARM ou diverge de `requirements.in` ; régénérez-le pour Linux x86-64 (Étape 4) |
| La première exécution échoue à `Configure Pages` | Le push a eu lieu avant l'activation de `build_type=workflow` ; lancez `gh workflow run deploy.yml` (Étape 6) |
| Erreurs 404 sur `<user>.github.io/<repo>/` ou après ajout d'un domaine | `BASE_URL` a changé ; relancez `deploy.yml` après modification de Pages pour que `configure-pages` recalcule `base_path` |
| Les liens à fragment du menu reviennent à `/section` et renvoient 404 | Réécrivez `"/section"` et `\"/section\"` échappé en JSON dans les fichiers HTML/JSON et générez des redirections `/section/index.html` |
| Erreur Cloudflare `525` ou CSS/JS/SVG obsolètes après déploiement | Provisionnez le certificat TLS GitHub Pages en mode DNS uniquement avant d'activer le proxy `Full (strict)` et ajoutez `?v=<sha256>` aux ressources statiques |
| Bordures ou espacements inattendus au-dessus des titres | Votre règle `.group` cible `<h2 class="relative group">` de MyST ; restreignez le sélecteur à `div.group` ou à une classe préfixée |

## Pour aller plus loin

[Architecture et spécification](architecture.md) · [Guide de contribution](contributing.md) · [Guide de rédaction Web Awesome](components/authoring-guide.md) · [Notebooks de calcul](notebooks.md) · [Bibliothèque UI](ui-library.md) · [Projets](projects.md).
