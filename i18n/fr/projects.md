---
title: Systèmes et laboratoires
description: Catalogue des projets de la Plateforme de référence couvrant les systèmes, les registres Internet, l'intelligence lexicale et la sécurité.
---

# Systèmes et laboratoires

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "projects",
  "locale": "fr"
}
```

Le manuel sert de catalogue de découverte à travers les quatre catégories de la Plateforme de référence SoftCloud. Chaque dossier de projet ou laboratoire indépendant est responsable de son architecture, de son état opérationnel et de ses publications vérifiées.

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "projects"
}
```

## Systèmes et laboratoires

Images reproductibles de systèmes d'exploitation, invités d'hyperviseur et environnements d'exécution isolés pour notebooks.

- [SoftCloud Node Linux](projects/linux.md) — Architecture reproductible de nœuds Linux et Kubernetes sous FreeBSD `bhyve` ([publication indépendante](https://linux.softcloud.dev/)).
- [Laboratoire FreeBSD](projects/freebsd-lab.md) — Environnement d'exécution FreeBSD à privilèges séparés en prisons VNET et invités `vm-bhyve` pour notebooks JupyterLab.

## Registres Internet

Instantanés quotidiens vérifiables des délégations DNS et jeux de données mondiaux d'allocation des ressources numériques Internet.

- [Registres Internet (NSDB et RIRDB)](projects/registries.md) — Délégations quotidiennes de zones ICANN CZDS ([NSDB](https://github.com/soft-cloud-dev/nsdb)) et allocations IPv4/IPv6/ASN consolidées des 5 RIR ([RIRDB](https://github.com/soft-cloud-dev/rirdb)).

## Intelligence lexicale

Lexiques de segmentation adressés par le contenu, décodeurs natifs en C et évaluation quantitative de domaines.

- [Intelligence lexicale (TokenDB et Lexical Market)](projects/tokendb.md) — Lexiques quotidiens de segmentation DNS et Static CT, moteurs `tokendb-viterbi` et `tokendb-compound`, et backtests temporels.

## Sécurité, accès et routage

Isolation renforcée du navigateur, services d'identité et d'annuaire, et espaces de routage réseau.

- [Browser Gateway](projects/browser-gateway.md) — Passerelle MCP Firefox ESR isolée avec journaux d'audit Ed25519, associée à l'espace de routage `networks.solutions` ([registre des applications](identity/applications.md)).
- [FreeIPA](projects/freeipa.md) — Laboratoire d'identité, d'annuaire, d'authentification et de politiques d'accès ([publication indépendante](https://freeipa.softcloud.dev/)).

Les sous-domaines des laboratoires restent indépendants de la compilation du manuel.
