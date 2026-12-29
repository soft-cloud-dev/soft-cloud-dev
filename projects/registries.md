---
slug: projects/registries
title: Internet Registries (NSDB & RIRDB)
description: Verifiable daily DNS delegation (NSDB) and merged 5-RIR number-resource allocation datasets (RIRDB).
---

# Internet Registries (NSDB & RIRDB)

SoftCloud maintains reproducible daily datasets covering both DNS delegation trees (**NSDB**) and global Internet number resource allocations (**RIRDB**).

## Projects in this pillar

:::{div}
:class: sc-registry-comparison

| Project | Scope | Primary Artifacts | Verification Contract |
| --- | --- | --- | --- |
| [**NSDB**](https://github.com/soft-cloud-dev/nsdb) | Daily active `NS`-delegated handles across approved ICANN CZDS gTLD zones | Thresholded delegation snapshots and daily diffs | Deterministic gzip headers, zone coverage checks, `SHA256SUMS` |
| [**RIRDB**](https://github.com/soft-cloud-dev/rirdb) | Merged IPv4, IPv6, and ASN allocations across AFRINIC, APNIC, ARIN, LACNIC, and RIPE NCC | `delegated-rir-extended.txt.gz`, `asn-names.txt.gz`, daily semantic diffs | `manifest.json` source provenance, coverage checks, `SHA256SUMS` |

:::

## Shared data guarantees

1. **Deduplication & provenance**: Records normalize per-registry exports while preserving original opaque identifiers, dates, and allocation statuses.
2. **Offline verifiability**: Every published dataset ships cryptographic digests (`SHA256SUMS`) and machine-readable manifests so downstream pipelines can audit inputs before execution.
3. **Downstream consumption**: Both `NSDB` and CZDS zone snapshots feed into [Lexical Intelligence (TokenDB)](tokendb.md) for daily word-segmentation modeling.

```{anywidget} ../widgets/identity-showcase.mjs
{
  "mode": "project-registries"
}
```
