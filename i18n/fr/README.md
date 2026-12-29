---
title: Executable Handbook — SoftCloud
description: Guides d’ingénierie et notebooks reproductibles depuis leurs sources.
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

Guides d’ingénierie et notebooks reproductibles depuis leurs sources.

[Ouvrir le notebook](notebooks/experiment.ipynb)

:::::

:::::{div}
:class: sc-handbook__verification

### Vérifier votre environnement Python

Vérifiez la version de l’interpréteur par rapport à l’environnement figé du manuel.

```python
import sys
print(sys.version.split()[0])
assert sys.version_info[:3] == (3, 12, 14)
```

**Sortie enregistrée**

`3.12.14`

[experiment.ipynb](notebooks/experiment.ipynb)

:::::

::::::

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "readme",
  "locale": "fr"
}
```

## Liens rapides

::::::{div}
:class: sc-handbook__routes

:::::{div}
:class: sc-handbook__route sc-handbook__route--guide

### [Publier votre première page](guides.md)

Découvrez la structure documentaire, le flux de rédaction et le modèle de publication du manuel SoftCloud.

**GUIDE**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--library

### [Parcourir les motifs UI](components/practical-patterns.md)

Découvrez des motifs pratiques Web Awesome, des jetons de design et des exemples d’interface réutilisables.

**BIBLIOTHÈQUE UI**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--notebook

### [Explorer l’architecture](architecture.md)

Consultez la spécification, le verrouillage des dépendances, le pipeline strict et les garanties de vérification.

**ARCHITECTURE**

:::::

::::::

::::::{div}
:class: sc-handbook__projects

### [Découvrir les projets SoftCloud](projects.md)

[**SoftCloud Node Linux**](projects/linux.md) — Documentation reproductible des nœuds Linux/Kubernetes.

[**FreeIPA**](https://freeipa.softcloud.dev/) — Laboratoire d’identité, de politiques et de gestion des accès.

::::::

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "homepage"
}
```

:::::::
