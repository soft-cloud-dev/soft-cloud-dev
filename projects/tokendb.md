---
slug: projects/tokendb
title: Lexical Intelligence (TokenDB & Lexical Market)
description: Reproducible DNS/CT segmentation lexicons, native C Viterbi & compound engines, and quantitative domain appraisal backtesting.
---

# Lexical Intelligence (TokenDB & Lexical Market)

The **Lexical Intelligence** pillar measures lexical structure across delegated DNS labels and Static Certificate Transparency (CT) corpora, powering reproducible segmentation and domain appraisal research.

## Core systems

- **TokenDB**: Builds daily content-addressed segmentation lexicons (`objects/<content_sha256>.tsv.zst`, dated `lex-YYYY-MM-DD.json` manifests) from CZDS active delegations and Static CT Names Tiles (`ct-stream.sh`), paired with native C multi-threaded Viterbi (`tokendb-viterbi`) and compound-graph (`tokendb-compound`) engines plus a Go inspection UI.
- **Lexical Market**: Consumes TokenDB vocabularies, within-length cost percentiles, token slot positions (`exact`, `start`, `middle`, `end`), and NameBio keyword statistics to retrieve comparable sales and validate appraisal error/coverage gates via strict point-in-time holdout backtesting.

## Reproducibility & contract

| Layer | Artifact / Mechanism | Verification |
| --- | --- | --- |
| **Canonical lexicon body** | Bytewise-sorted `word\tcost_milli`, zstd CAS storage | `content_sha256`, `input_fingerprint`, `bin/tokendb lexicon verify` |
| **Segmentation decoder** | POSIX `awk` + native C Viterbi + compound index | `bin/tokendb lexicon eval` against held-out proxy & gold fixtures |
| **Appraisal backtest** | Time-ordered holdout (`sale.Date < target.Date`) | Emits segment-gated `reliability_profile.json` |

```{anywidget} ../widgets/identity-showcase.mjs
{
  "mode": "project-tokendb"
}
```
