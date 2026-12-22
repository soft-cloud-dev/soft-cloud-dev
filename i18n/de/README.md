---
title: Ausführbares Handbuch — SoftCloud
description: Technische Anleitungen und Notebooks, die sich aus dem Quellcode reproduzieren lassen.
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

# Ausführbares Handbuch

Technische Anleitungen und Notebooks, die sich aus dem Quellcode reproduzieren lassen.

[Notebook öffnen](notebooks/experiment.ipynb)

:::::

:::::{div}
:class: sc-handbook__verification

### Python-Umgebung überprüfen

Prüfen Sie die Interpreter-Version gegen die fixierte Laufzeit des Handbuchs.

```python
import sys
print(sys.version.split()[0])
assert sys.version_info[:3] == (3, 12, 14)
```

**Aufgezeichnete Ausgabe**

`3.12.14`

[experiment.ipynb](notebooks/experiment.ipynb)

:::::

::::::

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "readme",
  "locale": "de"
}
```

## Schnellzugriff

::::::{div}
:class: sc-handbook__routes

:::::{div}
:class: sc-handbook__route sc-handbook__route--guide

### [Erste Seite veröffentlichen](guides.md)

Lernen Sie Struktur, Autorenprozess und Veröffentlichungsmodell des SoftCloud-Handbuchs kennen.

**ANLEITUNG**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--library

### [UI-Muster durchsuchen](components/practical-patterns.md)

Entdecken Sie praxisnahe Web-Awesome-Muster, Design-Tokens und wiederverwendbare Oberflächenbeispiele.

**UI-BIBLIOTHEK**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--notebook

### [Architektur erkunden](architecture.md)

Überprüfen Sie Spezifikation, Abhängigkeits-Pinning, strikte Build-Pipeline und Verifikationsgarantien.

**ARCHITEKTUR**

:::::

::::::

::::::{div}
:class: sc-handbook__projects

### [SoftCloud-Projekte entdecken](projects.md)

[**SoftCloud Node Linux**](projects/linux.md) — Reproduzierbare Dokumentation für Linux/Kubernetes-Knoten.

[**FreeIPA**](https://freeipa.softcloud.dev/) — Labor für Identität, Richtlinien und Zugriffsverwaltung.

::::::

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "homepage"
}
```

:::::::
