---
title: Executable Handbook — SoftCloud
description: Engineering guides and notebooks you can reproduce from source.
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

Engineering guides and notebooks you can reproduce from source.

[Open notebook](notebooks/experiment.ipynb)

:::::

:::::{div}
:class: sc-handbook__verification

### Verify your Python environment

Check the interpreter version against the handbook’s pinned runtime.

```python
import sys
print(sys.version.split()[0])
assert sys.version_info[:3] == (3, 12, 14)
```

**Recorded output**

`3.12.14`

[experiment.ipynb](notebooks/experiment.ipynb)

:::::

::::::

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "readme"
}
```

## Quick links

::::::{div}
:class: sc-handbook__routes

:::::{div}
:class: sc-handbook__route sc-handbook__route--guide

### [Publish your first page](guides.md)

Learn the documentation structure, authoring workflow, and publishing model for the SoftCloud handbook.

**GUIDE**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--library

### [Browse UI patterns](components/practical-patterns.md)

Explore practical Web Awesome patterns, design tokens, and reusable interface examples.

**UI LIBRARY**

:::::

:::::{div}
:class: sc-handbook__route sc-handbook__route--notebook

### [Explore the architecture](architecture.md)

Review the specification, dependency locking, strict build pipeline, and verification guarantees.

**ARCHITECTURE**

:::::

::::::

::::::{div}
:class: sc-handbook__projects

### [Explore SoftCloud projects](projects.md)

[**SoftCloud Node Linux**](projects/linux.md) — Reproducible Linux/Kubernetes node documentation.

[**FreeIPA**](https://freeipa.softcloud.dev/) — Identity, policy, and access management laboratory.

::::::

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "homepage"
}
```

:::::::
