<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Module map

Source of truth for `src/sldtp/` import rules ([ADR-0009](../adr/0009-src-sldtp-module-boundary.md)). Update this file in the same pull request as a boundary change.

A module imports another only through that module's `index.ts`. Nothing under `src/sldtp` imports from `src/pages`. Database access from these modules goes through `src/lib/server/data/` ([ADR-0028](../adr/0028-data-access-layer.md)). `platform` imports no domain module. Reporting is `admin/reporting`. Notifications are `platform/notifications`. The Earn job board stays in `src/features`. There is no `src/sldtp/jobs`.

```mermaid
flowchart TB
  pages["src/pages and API routes"]
  features["src/features Earn job board"]
  data["src/lib/server/data"]
  subgraph sldtp ["src/sldtp"]
    auth["auth"]
    learn["learning"]
    skills["skills"]
    hubs["hubs"]
    admin["admin"]
    reporting["admin/reporting"]
    platform["platform"]
    notifications["platform/notifications"]
  end
  pages --> auth
  pages --> learn
  pages --> skills
  pages --> hubs
  pages --> admin
  pages --> platform
  pages --> features
  admin --> reporting
  platform --> notifications
  learn --> skills
  learn --> platform
  hubs --> auth
  hubs --> learn
  hubs --> platform
  admin --> learn
  admin --> platform
  auth --> platform
  skills --> platform
  auth --> data
  learn --> data
  skills --> data
  hubs --> data
  admin --> data
  platform --> data
```
