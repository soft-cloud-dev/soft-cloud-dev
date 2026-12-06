---
title: Poradniki
description: Praktyczne procedury publikowania w podręczniku SoftCloud oraz samodzielnych witrynach Jupyter Book 2.
---

# Poradniki

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "guides",
  "locale": "pl"
}
```

Publikuj powtarzalną, powiązaną ze źródłami dokumentację z użyciem **Jupyter Book 2** i **MyST Markdown** — zarówno wewnątrz tego wielojęzycznego podręcznika, jak i jako własną samodzielną witrynę w usługach GitHub Pages oraz Cloudflare.

- **Tworzenie treści w podręczniku:** dodawaj lub aktualizuj kontrolowane strony w repozytorium [`soft-cloud-dev/soft-cloud-dev`](https://github.com/soft-cloud-dev/soft-cloud-dev).
- **Publikacja samodzielnej witryny:** zbuduj i wdróż niezależną stronę z czystej powłoki na wzór działającego wdrożenia referencyjnego pod adresem [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)).

## Opublikuj pierwszą stronę

1. Wybierz docelową sekcję podręcznika i utwórz angielskie źródło Markdown lub zweryfikowany notatnik (jądro `jb2-python`) zgodnie z [przewodnikiem tworzenia komponentów](components/authoring-guide.md).
2. Zarejestruj dokument dokładnie raz w głównym pliku [`myst.yml`](https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/myst.yml) w sekcji `project.toc`.
3. Zainstaluj zablokowane zależności i uruchom pełny lokalny potok walidacji oraz budowania przed otwarciem pull requestu:

```sh
npm ci
node scripts/check-node-dependencies.mjs
BASE_URL="" sh tools/build.sh
```

4. Podczas edycji obowiązkowej strony wymienionej w `i18n/locales.yml` (lub strony już przetłumaczonej) zaktualizuj odpowiedniki językowe w katalogu `i18n/<locale>/` i zsynchronizuj pochodzenie za pomocą `tools/translate_sources.py`. Szczegóły operacyjne znajdziesz w dokumencie [Przewodnik dla współtwórców](contributing.md).

## Opublikuj własną samodzielną witrynę

Poniższa procedura powłokowa wyodrębnia podstawowy jednojęzyczny potok z dokumentu [Architektura i specyfikacja](architecture.md), umożliwiając publikację niezależnej witryny ze źródeł Markdown do GitHub Pages oraz własnej domeny.

| Gwarancja architektoniczna | Samodzielna implementacja |
| --- | --- |
| Kryptograficznie przypięte zależności | `requirements.in` rozwijane do `requirements.lock` ze skrótami kół SHA-256 |
| Kanoniczne środowisko Linux x86-64 / CPython 3.12 | Plik blokady wygenerowany dla docelowej platformy i weryfikowany w CI na `ubuntu-24.04` |
| Ścisła walidacja w czasie budowania | `tools/build.sh` uruchamiający `jupyter book build --html --strict` |
| Hermetyczne ciągłe dostarczanie | Dwuetapowy przepływ GitHub Actions w pliku `.github/workflows/deploy.yml` |

### Wymagania wstępne i zmienne powłoki

Upewnij się, że dostępne są narzędzia `git`, `python3.12`, Node.js 20+ oraz uwierzytelnione CLI GitHub (`gh`) (`docker` jest opcjonalny, ponieważ przewodnik zawiera czysto oparty na `pip` wariant wieloplatformowy):

```sh
git --version && git config user.email && python3.12 --version && node --version && gh auth status
```

Wyeksportuj zmienne repozytorium raz w aktywnej sesji powłoki:

```sh
export GH_USER="$(gh api user --jq .login)"
export SITE_NAME="my-web"
export SITE_TITLE="My Web"
```

### Krok 1. Zainicjuj repozytorium i bezpośrednie zależności

Utwórz repozytorium, przypnij bezpośrednie zależności języka Python i zignoruj lokalne środowiska wirtualne, katalogi kół oraz artefakty budowania:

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

### Krok 2. Napisz treść Markdown i plik myst.yml

Utwórz strony początkowe i zarejestruj każdy plik źródłowy w `myst.yml`:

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
Każda publikowana strona musi być wymieniona w `project.toc` wewnątrz `myst.yml`. Niezarejestrowane pliki Markdown są pomijane w skompilowanej witrynie.
:::

### Krok 3. Uruchom podgląd lokalny i dodaj ścisły skrypt budowania

Zainstaluj pakiety z `requirements.in` na potrzeby lokalnej edycji (ponieważ `requirements.lock` zawiera skróty kół dla Linux x86-64, a nie macOS lub ARM) i uruchom serwer podglądu na żywo:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.in
jupyter book --version
jupyter book start
```

Dodaj `tools/build.sh`, aby lokalna weryfikacja wykonywała dokładnie to samo budowanie `--strict`, co CI:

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

### Krok 4. Zablokuj koła SHA-256 dla platformy Linux x86-64

Utwórz skrypt `tools/lock_from_wheels.py`. Filtruj dokładnie wpisy najwyższego poziomu `n.count("/") == 1 and n.endswith(".dist-info/METADATA")`, aby koła zawierające zagnieżdżone katalogi `.dist-info` (takie jak `bleach`) nie przerywały pracy błędem `Ambiguous metadata`:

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

Rozwiąż zestaw kół dla Linux x86-64 w kontenerze `linux/amd64`:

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
Bez Dockera w systemie macOS lub na architekturze ARM pobierz koła Linux x86-64 bezpośrednio poleceniem `pip download`, a następnie usuń zależność znacznikową `appnope` przeznaczoną wyłącznie dla macOS:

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

Potwierdź, że każda dystrybucja ma skrót SHA-256 (`77` wierszy dla powyższych wersji):

```sh
wc -l < requirements.lock
grep -c -- '--hash=sha256:' requirements.lock
```

### Krok 5. Dodaj przepływ wdrożeniowy GitHub Actions Pages

Zapisz plik `.github/workflows/deploy.yml` z akcjami przypiętymi do skrótów commitów, obrazem `ubuntu-24.04`, Pythonem `3.12` (`x64`), środowiskiem Node.js `20` oraz instalacją binarną wymuszającą skróty:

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

### Krok 6. Utwórz repozytorium, włącz Pages i wdróż witrynę

Zatwierdź projekt, wypchnij go do GitHub, przełącz GitHub Pages na źródło budowania `workflow` i uruchom świeże wykonanie (pierwsze wypchnięcie uruchamia się przed włączeniem Pages i zgodnie z oczekiwaniami kończy się błędem na kroku `Configure Pages`):

```sh
git add -A
git commit -m "Initial site"
gh repo create "$GH_USER/$SITE_NAME" --public --source . --remote origin --push
gh api -X POST "repos/$GH_USER/$SITE_NAME/pages" -f build_type=workflow
gh workflow run deploy.yml
sleep 5
gh run watch "$(gh run list --workflow deploy.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Zweryfikuj opublikowany adres URL (`https://<GH_USER>.github.io/<SITE_NAME>/`):

```sh
SITE_URL="$(gh api "repos/$GH_USER/$SITE_NAME/pages" --jq .html_url)"
curl -sI "$SITE_URL" | head -1
```

### Krok 7. Podłącz własną domenę i proxy Cloudflare

Gdy serwujesz witrynę GitHub Pages pod własną domeną (i opcjonalnie kierujesz ruch przez proxy Cloudflare), zachowaj dokładnie poniższą kolejność konfiguracji, aby uniknąć błędów uzgadniania TLS `525` oraz przestarzałych zasobów w pamięci podręcznej:

1. **Najpierw utwórz rekordy DNS wyłącznie w trybie DNS:** skieruj subdomenę `CNAME` na `<GH_USER>.github.io` (lub rekordy `A` domeny głównej na `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) przy wyłączonym proxy Cloudflare (szara chmurka), aby usługa GitHub Pages mogła potwierdzić kontrolę nad domeną i wystawić certyfikat Let's Encrypt.
2. **Powiąż domenę i przebuduj witrynę z pustym `BASE_URL`:**

```sh
export SITE_DOMAIN="unix.example.com"
printf '%s\n' "$SITE_DOMAIN" > CNAME
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -f cname="$SITE_DOMAIN"
gh workflow run deploy.yml
```

3. **Wymuś HTTPS, a następnie włącz proxy w trybie `Full (strict)`:** po wystawieniu certyfikatu przez GitHub włącz `https_enforced=true`, ustaw tryb szyfrowania SSL/TLS w Cloudflare na `Full (strict)` (nigdy `Flexible`) i przełącz rekord DNS w tryb **Proxied** (pomarańczowa chmurka):

```sh
gh api -X PUT "repos/$GH_USER/$SITE_NAME/pages" -F https_enforced=true
curl -sI "https://$SITE_DOMAIN" | head -1
```

4. **Wymuszaj odświeżanie niehaszowanych zasobów statycznych za Cloudflare:** Cloudflare buforuje niehaszowane pliki `.css`, `.js` oraz `.svg` na brzegu sieci przez cztery godziny (`max-age=14400`, `cf-cache-status: HIT`), nawet gdy odpowiedzi HTML mają status `DYNAMIC`, a GitHub Pages wysyła `max-age=600`. W skrypcie post-build dodawaj parametry zapytania SHA-256 (`?v=<sha256[:10]>`) do odwołań do niestandardowych arkuszy stylów, skryptów i plików SVG, aby każde wdrożenie było widoczne natychmiast bez ręcznego czyszczenia pamięci podręcznej.

## Dostosuj układ, motyw i animacje w book-theme

Odtwarzając autorski projekt wizualny na bazie szablonu `book-theme` — tak jak w atlasie Routing Atlas wdrożonym pod adresem [unix.networks.solutions](https://unix.networks.solutions/) ([`soft-cloud-dev/the-first-web`](https://github.com/soft-cloud-dev/the-first-web)) — uwzględnij sanityzację drzewa AST w MyST, hydratację Remix oraz stan motywu:

- **Układ pełnej szerokości i ukrycie elementów interfejsu:** ustaw opcje `hide_search: true`, `hide_title_block: true`, `hide_outline: true`, `hide_toc: true` oraz `hide_footer_links: true` w sekcji `site.options` pliku `myst.yml`. Ogranicz nadpisania pełnej szerokości (`body:has(.custom-page) main.article-grid` oraz `article.article-grid`) do stron posiadających dedykowaną klasę głównego kontenera `{div}`, aby standardowe strony dokumentacji pozostały nienaruszone.
- **Zasady dyrektyw MyST i selektorów CSS:**
  - Dyrektywy `{div}` ograniczane dwukropkami wymagają co najmniej trzech dwukropków na każdym poziomie zagnieżdżenia (od `:::::::{div}` do `:::{div}`); bloki `::{div}` są renderowane jako zwykły tekst.
  - Dyrektywa `{div}` nie akceptuje opcji `:id:`; umieszczaj etykiety celów MyST `(section-id)=` bezpośrednio nad nagłówkami, aby odnośniki `#section-id` oraz fragmenty między stronami przechodziły walidację `--strict`.
  - Narzędzie `mystmd` usuwa surowe znaczniki `<svg>`, `<button>` oraz atrybuty `style` w linii, rozwija `<article>`, przekształca listy `<dl>` w `<ul>` i odrzuca puste bloki `<figure>` w trybie `--strict`.
  - Szablon `book-theme` obniża nagłówki Markdown o jeden poziom HTML (`#` staje się `<h2>`, `##` staje się `<h3>`) i dodaje atrybut `class="relative group"` do każdego nagłówka. Nigdy nie styluj niezawężonego selektora `.group` we własnym CSS; zawężaj grupy układu jako `div.group` lub stosuj prefiks projektu.
- **Kotwice z hashem w górnej nawigacji i hydratacja Remix:** lista `myst.yml` `site.nav[].url` odrzuca adresy z fragmentami, takie jak `/#atlas`. Zadeklaruj `/atlas` w `myst.yml`, przepisz zarówno nieeskejpowane `"/atlas"`, jak i zakodowane w JSON `\"/atlas\"` (wewnątrz skryptu strumienia `window.__reactRouterContext` frameworka Remix) na `"${BASE_URL}/#atlas"` na etapie post-build oraz wygeneruj statyczne przekierowania awaryjne (`_build/html/atlas/index.html`), aby bezpośrednie wejścia nigdy nie zwracały `404`.
- **Domyślny motyw ciemny, hydratacja po stronie klienta i sterowanie ruchem:**
  - Szablon `book-theme` odczytuje `localStorage.getItem("myst:theme")` i przełącza klasy `html.dark` oraz `html.light`. Aby ustawić domyślnie tryb ciemny dla nowych odwiedzających bez powrotu do trybu jasnego podczas hydratacji Remix, zapisz `localStorage.setItem("myst:theme", "dark")` w sekcji `<head>`, gdy klucz nie jest jeszcze ustawiony.
  - Odłóż wstrzykiwanie własnego drzewa DOM (pobieranie osadzonych plików SVG używających `currentColor`, montowanie nakładek `<canvas>` o wysokim DPR ze stylami zapasowymi `position: absolute; inset: 0` oraz podłączanie przełączników `[data-motion]`) do zdarzenia `window.load` połączonego z `requestAnimationFrame`. Odłączaj każdy `MutationObserver` na czas aktualizacji atrybutów lub tekstu wewnątrz funkcji synchronizujących, aby uniknąć nieskończonych pętli obserwatora.
  - Pozostawiaj przyciski ruchu Play/Pause widoczne nawet wtedy, gdy na poziomie systemu operacyjnego aktywne jest ustawienie `prefers-reduced-motion: reduce`, oraz rozdzielaj pliki statyczne (`*-still.svg`) i animowane (`*.svg`), zamiast osadzać wewnętrzne reguły `@media (prefers-reduced-motion: reduce)`, które blokują odtwarzanie włączone przez użytkownika.

## Rozwiązywanie problemów

| Objaw | Przyczyna i rozwiązanie |
| --- | --- |
| Budowanie kończy się błędem na ostrzeżeniach | Flaga `--strict` zamienia ostrzeżenia w błędy; napraw uszkodzone odnośniki, brakujące wpisy TOC lub nieprawidłowe opcje dyrektyw |
| `Ambiguous metadata: bleach-…whl` | Użyj skryptu `tools/lock_from_wheels.py` z Kroku 4 filtrującego `n.count("/") == 1` dla głównego pliku `.dist-info/METADATA` |
| `pip install --require-hashes` zawodzi w CI | Plik `requirements.lock` wygenerowano dla macOS/ARM lub jest niezsynchronizowany z `requirements.in`; wygeneruj go ponownie dla Linux x86-64 (Krok 4) |
| Pierwsze uruchomienie przepływu kończy się błędem na `Configure Pages` | Wypchnięcie wykonano przed włączeniem `build_type=workflow`; wywołaj `gh workflow run deploy.yml` (Krok 6) |
| Błędy 404 zasobów na `<user>.github.io/<repo>/` lub po dodaniu własnej domeny | Zmieniła się wartość `BASE_URL`; uruchom ponownie `deploy.yml` po zmianie ustawień Pages, aby akcja `configure-pages` przeliczyła `base_path` |
| Odnośniki z hashem w nawigacji wracają do `/section` i zwracają 404 | Przepisz zarówno `"/section"`, jak i zakodowane w JSON `\"/section\"` w plikach HTML/JSON oraz wygeneruj przekierowania `/section/index.html` |
| Błąd Cloudflare `525` lub nieaktualne pliki CSS/JS/SVG po wdrożeniu | Wystaw certyfikat TLS w GitHub Pages w trybie DNS-only przed włączeniem proxy `Full (strict)` i dodaj skróty `?v=<sha256>` do niehaszowanych zasobów |
| Nieoczekiwane obramowania lub odstępy nad nagłówkami | Własna reguła `.group` dopasowała nagłówki MyST `<h2 class="relative group">`; zawęź selektor do `div.group` lub klasy z prefiksem |

## Dalsza lektura

[Architektura i specyfikacja](architecture.md) · [Przewodnik dla współtwórców](contributing.md) · [Przewodnik tworzenia Web Awesome](components/authoring-guide.md) · [Notatniki obliczeniowe](notebooks.md) · [Biblioteka UI](ui-library.md) · [Projekty](projects.md).
