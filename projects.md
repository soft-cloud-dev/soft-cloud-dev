---
title: Systems & Laboratories
description: Reference Platform project catalog across systems, Internet registries, lexical intelligence, and security.
---

# Systems & Laboratories

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "projects"
}
```

The handbook serves as the discovery catalog across the four SoftCloud Reference Platform categories. Each project dossier or independent laboratory owns its architecture, operational status, and verified release evidence.

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "projects"
}
```

## Systems & Laboratories

Reproducible operating system images, hypervisor guests, and isolated notebook execution backends.

- [SoftCloud Node Linux](projects/linux.md) — Reproducible Linux and Kubernetes node architecture under FreeBSD `bhyve` ([independent publication](https://linux.softcloud.dev/)).
- [FreeBSD Laboratory](projects/freebsd-lab.md) — Privilege-separated FreeBSD VNET jail and `vm-bhyve` execution backend for reproducible JupyterLab notebooks.

## Internet Registries

Verifiable daily DNS delegation snapshots and global Internet number resource allocation datasets.

- [Internet Registries (NSDB & RIRDB)](projects/registries.md) — Daily ICANN CZDS zone delegations ([NSDB](https://github.com/soft-cloud-dev/nsdb)) and merged 5-RIR IPv4/IPv6/ASN allocations ([RIRDB](https://github.com/soft-cloud-dev/rirdb)).

## Lexical Intelligence

Content-addressed segmentation lexicons, native C decoders, and quantitative domain appraisal backtesting.

- [Lexical Intelligence (TokenDB & Lexical Market)](projects/tokendb.md) — Daily DNS and Static CT segmentation lexicons, `tokendb-viterbi` and `tokendb-compound` engines, and holdout backtests.

## Security, Access & Routing

Hardened browser isolation, enterprise identity and directory services, and network routing workspaces.

- [Browser Gateway](projects/browser-gateway.md) — Isolated Firefox ESR MCP automation gateway with Ed25519 audit logs, paired with the `networks.solutions` routing workspace ([application registry](identity/applications.md)).
- [FreeIPA](projects/freeipa.md) — Identity, directory services, authentication, and access policy laboratory ([independent publication](https://freeipa.softcloud.dev/)).

Laboratory subdomains remain independent of the handbook build.
