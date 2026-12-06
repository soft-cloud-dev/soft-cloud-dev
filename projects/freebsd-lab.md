---
slug: projects/freebsd-lab
title: FreeBSD Laboratory
description: Privilege-separated FreeBSD VNET jail and vm-bhyve execution backend for reproducible JupyterLab notebooks.
---

# FreeBSD Laboratory

**FreeBSD Laboratory** separates notebook interaction, evidence ownership, privileged host lifecycle operations, and isolated execution across disposable **FreeBSD VNET jails** and ephemeral **`vm-bhyve` guests**.

## Execution & trust boundaries

The laboratory enforces strict separation between browser observation and host verification:

| Boundary | Privilege / Transport | Responsibility |
| --- | --- | --- |
| **JupyterLab extension** | Browser client (`self-recorded`) | Adds the *Lab progression* sidebar, records bounded execution events, and exports evidence bundles |
| **Jupyter Server extension** | Unprivileged server | Owns the evidence session, redacts client events, derives trust stages, and reconciles stale runtimes |
| **Runtime daemon** | Root UDS (`/var/run/freebsd-laboratory/runtime.sock`) | Authenticated via `LOCAL_PEERCRED`; sole owner of ZFS clones, `epair`/bridges, jails, and `bhyve` guests |
| **VNET jail provisioner** | SSH-only private transport | Runs `ipykernel` inside disposable per-session jails (default backend) |
| **`vm-bhyve` provisioner** | SSH-only private transport | Launches ephemeral Bhyve VMs when separate kernels, boot paths, or kernel modules are required |

## Relationship to the Reference Platform

- **Reproducibility alignment**: Shares the handbook's principle that runtime environments must be explicit, bounded, and verifiable before claims are published.
- **Sibling system**: Complements [SoftCloud Node Linux](linux.md), which targets Linux Kubernetes nodes running under FreeBSD `bhyve`.

```{anywidget} ../widgets/identity-showcase.mjs
{
  "mode": "project-freebsd"
}
```
