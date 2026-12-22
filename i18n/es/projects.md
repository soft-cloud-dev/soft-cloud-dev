---
title: Sistemas y laboratorios
description: Catálogo de proyectos de la Plataforma de referencia en sistemas, registros de Internet, inteligencia léxica y seguridad.
---

# Sistemas y laboratorios

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "projects",
  "locale": "es"
}
```

El manual actúa como catálogo de descubrimiento en las cuatro categorías de la Plataforma de referencia de SoftCloud. Cada dosier de proyecto o laboratorio independiente mantiene su arquitectura, estado operativo y evidencias verificadas.

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "projects"
}
```

## Sistemas y laboratorios

Imágenes reproducibles de sistemas operativos, máquinas virtuales y entornos aislados de ejecución para cuadernos.

- [SoftCloud Node Linux](projects/linux.md) — Arquitectura reproducible de nodos Linux y Kubernetes sobre FreeBSD `bhyve` ([publicación independiente](https://linux.softcloud.dev/)).
- [Laboratorio FreeBSD](projects/freebsd-lab.md) — Entorno de ejecución FreeBSD con separación de privilegios mediante cárceles VNET e invitados `vm-bhyve` para cuadernos JupyterLab.

## Registros de Internet

Instantáneas diarias verificables de delegaciones DNS y conjuntos globales de asignación de recursos numéricos de Internet.

- [Registros de Internet (NSDB y RIRDB)](projects/registries.md) — Delegaciones diarias de zonas ICANN CZDS ([NSDB](https://github.com/soft-cloud-dev/nsdb)) y asignaciones combinadas IPv4/IPv6/ASN de los 5 RIR ([RIRDB](https://github.com/soft-cloud-dev/rirdb)).

## Inteligencia léxica

Léxicos de segmentación direccionados por contenido, decodificadores nativos en C y validación cuantitativa de valoración de dominios.

- [Inteligencia léxica (TokenDB y Lexical Market)](projects/tokendb.md) — Léxicos diarios de segmentación DNS y Static CT, motores `tokendb-viterbi` y `tokendb-compound`, y pruebas retrospectivas.

## Seguridad, acceso y enrutamiento

Aislamiento reforzado del navegador, servicios de identidad y directorio, y espacios de enrutamiento de red.

- [Browser Gateway](projects/browser-gateway.md) — Pasarela MCP aislada con Firefox ESR, registros de auditoría Ed25519 y el espacio de enrutamiento `networks.solutions` ([registro de aplicaciones](identity/applications.md)).
- [FreeIPA](projects/freeipa.md) — Laboratorio de identidad, directorio, autenticación y políticas de acceso ([publicación independiente](https://freeipa.softcloud.dev/)).

Los subdominios de los laboratorios permanecen independientes de la compilación del manual.
