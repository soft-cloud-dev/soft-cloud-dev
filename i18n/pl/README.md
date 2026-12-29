---
title: Executable Handbook — SoftCloud
description: Przewodniki inżynierskie i notatniki, których wyniki możesz samodzielnie odtworzyć z kodu źródłowego.
site:
  hide_title_block: true
  hide_outline: true
  hide_toc: true
  hide_footer_links: true
---

:::::::{div}
:class: sc-handbook

::::::{div}
:class: sc-handbook__hero

:::::{div}
:class: sc-handbook__intro

SOFTCLOUD

# Executable Handbook

Przewodniki inżynierskie i notatniki, których wyniki możesz samodzielnie odtworzyć z kodu źródłowego.

[Otwórz notatnik](notebooks/experiment.ipynb)

:::::

:::::{div}
:class: sc-handbook__verification

### Sprawdź środowisko Pythona

Sprawdź wersję interpretera względem wersji wymaganej przez podręcznik.

```python
import sys
print(sys.version.split()[0])
assert sys.version_info[:3] == (3, 12, 14)
```

**Wynik wykonania**

`3.12.14`

[experiment.ipynb](notebooks/experiment.ipynb)

:::::

::::::

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "readme",
  "locale": "pl"
}
```

## Szybkie linki

::::::{div}
:class: sc-handbook__routes

:::::{div}
:class: sc-handbook__route sc-handbook__route--guide

### [Opublikuj pierwszą stronę](guides.md)

Poznaj strukturę dokumentacji, proces tworzenia treści i model publikacji podręcznika SoftCloud.

**PORADNIK**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--library

### [Przeglądaj wzorce UI](components/practical-patterns.md)

Poznaj praktyczne wzorce Web Awesome, tokeny projektowe i przykłady interfejsów do ponownego użycia.

**BIBLIOTEKA UI**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--notebook

### [Poznaj architekturę](architecture.md)

Zapoznaj się ze specyfikacją, blokowaniem zależności, ścisłym potokiem budowania i gwarancjami weryfikacji.

**ARCHITEKTURA**

:::::

::::::

::::::{div}
:class: sc-handbook__projects

### [Poznaj projekty SoftCloud](projects.md)

[**SoftCloud Node Linux**](projects/linux.md) — Powtarzalna dokumentacja węzłów Linux/Kubernetes.

[**FreeIPA**](https://freeipa.softcloud.dev/) — Laboratorium tożsamości, zasad i zarządzania dostępem.

::::::

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "homepage"
}
```

:::::::
