---
title: Systemy i laboratoria
description: Katalog projektów Platformy referencyjnej obejmujący systemy, rejestry internetowe, inteligencję leksykalną i bezpieczeństwo.
---

# Systemy i laboratoria

```{anywidget} ./widgets/voice-player.mjs
{
  "page": "projects",
  "locale": "pl"
}
```

Podręcznik pełni rolę katalogu projektów w czterech kategoriach Platformy referencyjnej SoftCloud. Każde dossier projektu oraz niezależne laboratorium odpowiada za swoją architekturę, stan operacyjny i zweryfikowane wydania.

```{anywidget} ./widgets/identity-showcase.mjs
{
  "mode": "projects"
}
```

## Systemy i laboratoria

Powtarzalne obrazy systemów operacyjnych, maszyny wirtualne oraz izolowane środowiska wykonawcze notatników.

- [SoftCloud Node Linux](projects/linux.md) — Powtarzalna architektura węzłów Linux i Kubernetes pod kontrolą hiperwizora FreeBSD `bhyve` ([niezależna publikacja](https://linux.softcloud.dev/)).
- [Laboratorium FreeBSD](projects/freebsd-lab.md) — Środowisko wykonawcze FreeBSD z separacją uprawnień w jailach VNET oraz gościach `vm-bhyve` dla notatników JupyterLab.

## Rejestry internetowe

Weryfikowalne dzienne migawki delegacji DNS oraz globalne zbiory alokacji zasobów numeracyjnych Internetu.

- [Rejestry internetowe (NSDB i RIRDB)](projects/registries.md) — Dzienne delegacje stref ICANN CZDS ([NSDB](https://github.com/soft-cloud-dev/nsdb)) oraz połączone zasoby 5 RIR IPv4/IPv6/ASN ([RIRDB](https://github.com/soft-cloud-dev/rirdb)).

## Inteligencja leksykalna

Adresowane treścią leksykony segmentacji, natywne dekodery w języku C oraz ilościowa walidacja wycen domen.

- [Inteligencja leksykalna (TokenDB i Lexical Market)](projects/tokendb.md) — Dzienne leksykony segmentacji DNS i Static CT, silniki `tokendb-viterbi` oraz `tokendb-compound` i testy historyczne.

## Bezpieczeństwo, dostęp i trasowanie

Izolowana automatyzacja przeglądarki, usługi katalogowe i zarządzanie tożsamością oraz przestrzenie trasowania sieciowego.

- [Browser Gateway](projects/browser-gateway.md) — Izolowana brama MCP Firefox ESR z dziennikami audytu Ed25519 oraz przestrzenią trasowania `networks.solutions` ([rejestr zastosowań](identity/applications.md)).
- [FreeIPA](projects/freeipa.md) — Laboratorium tożsamości, usług katalogowych, uwierzytelniania i zasad dostępu ([niezależna publikacja](https://freeipa.softcloud.dev/)).

Subdomeny laboratoriów pozostają niezależne od kompilacji podręcznika.
