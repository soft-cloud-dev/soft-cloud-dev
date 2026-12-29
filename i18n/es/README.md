---
title: Executable Handbook — SoftCloud
description: Guías de ingeniería y cuadernos que puedes reproducir desde las fuentes.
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

Guías de ingeniería y cuadernos que puedes reproducir desde las fuentes.

[Abrir cuaderno](notebooks/experiment.ipynb)

:::::

:::::{div}
:class: sc-handbook__verification

### Verifica tu entorno Python

Comprueba la versión del intérprete frente al entorno de ejecución fijado en el manual.

```python
import sys
print(sys.version.split()[0])
assert sys.version_info[:3] == (3, 12, 14)
```

**Salida registrada**

`3.12.14`

[experiment.ipynb](notebooks/experiment.ipynb)

:::::

::::::

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "readme",
  "locale": "es"
}
```

## Enlaces rápidos

::::::{div}
:class: sc-handbook__routes

:::::{div}
:class: sc-handbook__route sc-handbook__route--guide

### [Publica tu primera página](guides.md)

Conoce la estructura de la documentación, el flujo de autoría y el modelo de publicación del manual SoftCloud.

**GUÍA**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--library

### [Explorar patrones UI](components/practical-patterns.md)

Explora patrones prácticos de Web Awesome, tokens de diseño y ejemplos de interfaz reutilizables.

**BIBLIOTECA UI**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--notebook

### [Explorar la arquitectura](architecture.md)

Revisa la especificación, el bloqueo de dependencias, el flujo estricto de compilación y las garantías de verificación.

**ARQUITECTURA**

:::::

::::::

::::::{div}
:class: sc-handbook__projects

### [Explora los proyectos de SoftCloud](projects.md)

[**SoftCloud Node Linux**](projects/linux.md) — Documentación reproducible de nodos Linux/Kubernetes.

[**FreeIPA**](https://freeipa.softcloud.dev/) — Laboratorio de identidad, políticas y gestión de acceso.

::::::

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "homepage"
}
```

:::::::
