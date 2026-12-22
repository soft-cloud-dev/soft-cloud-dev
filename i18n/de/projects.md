---
title: Systeme und Labore
description: Projektkatalog der Referenzplattform für Systeme, Internet-Register, lexikalische Intelligenz und Sicherheit.
---

# Systeme und Labore

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "projects",
  "locale": "de"
}
```

Das Handbuch dient als Entdeckungskatalog über die vier Kategorien der SoftCloud-Referenzplattform. Jedes Projektdossier und eigenständige Labor verantwortet seine Architektur, seinen Betriebsstatus und geprüfte Veröffentlichungen.

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "projects"
}
```

## Systeme und Labore

Reproduzierbare Betriebssystem-Images, Hypervisor-Gäste und isolierte Ausführungsumgebungen für Notebooks.

- [SoftCloud Node Linux](projects/linux.md) — Reproduzierbare Architektur für Linux- und Kubernetes-Knoten unter FreeBSD `bhyve` ([eigenständige Publikation](https://linux.softcloud.dev/)).
- [FreeBSD-Labor](projects/freebsd-lab.md) — Privileggetrenntes FreeBSD-VNET-Jail- und `vm-bhyve`-Ausführungs-Backend für reproduzierbare JupyterLab-Notebooks.

## Internet-Register

Überprüfbare tägliche DNS-Delegations-Snapshots und globale Datensätze der Internet-Nummernressourcen.

- [Internet-Register (NSDB & RIRDB)](projects/registries.md) — Tägliche ICANN-CZDS-Zonendelegationen ([NSDB](https://github.com/soft-cloud-dev/nsdb)) und zusammengeführte 5-RIR-IPv4/IPv6/ASN-Allokationen ([RIRDB](https://github.com/soft-cloud-dev/rirdb)).

## Lexikalische Intelligenz

Inhaltsadressierte Segmentierungslexika, native C-Decoder und quantitative Backtests zur Domainbewertung.

- [Lexikalische Intelligenz (TokenDB & Lexical Market)](projects/tokendb.md) — Tägliche DNS- und Static-CT-Segmentierungslexika, `tokendb-viterbi`- und `tokendb-compound`-Engines sowie Holdout-Backtests.

## Sicherheit, Zugang und Routing

Gehärtete Browser-Isolation, Identitäts- und Verzeichnisdienste sowie Arbeitsbereiche für Netzwerk-Routing.

- [Browser Gateway](projects/browser-gateway.md) — Isoliertes Firefox-ESR-MCP-Automatisierungs-Gateway mit Ed25519-Auditprotokollen und dem Routing-Arbeitsbereich `networks.solutions` ([Anwendungsregister](identity/applications.md)).
- [FreeIPA](projects/freeipa.md) — Labor für Identität, Verzeichnisdienste, Authentifizierung und Zugriffsrichtlinien ([eigenständige Publikation](https://freeipa.softcloud.dev/)).

Die Labor-Subdomains bleiben vom Handbuch-Build unabhängig.
