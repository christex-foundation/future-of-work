# Architecture

These diagrams are the architecture source of truth. **Update them in the same pull request as any architectural change.** A change to a boundary, a flow, deployment, or the domain model updates the diagram here and links or adds an ADR in [`docs/adr/`](../adr/0001-record-architecture-decisions.md).

| Document | What it shows |
| --- | --- |
| [system-context.md](system-context.md) | People and the systems outside the app |
| [components.md](components.md) | Processes, modules, and where code lives |
| [data-flow.md](data-flow.md) | Login, offline sync, and the domain model |
| [deployment.md](deployment.md) | Where the app runs, and the git release flow |
| [data-access-inventory.md](data-access-inventory.md) | Every current database client import, and the pull request sequence |
| [module-map.md](module-map.md) | `src/sldtp/` modules and what they may import (FND-18) |
| [route-inventory.json](route-inventory.json) | Every Pages and App Router route, with auth and input class (FND-22) |
| [learning/README.md](learning/README.md) | R1 learning design pack |
| [spikes/ofl-00-offline-shell.md](spikes/ofl-00-offline-shell.md) | OFL-00 emulated-device spike for the Serwist shell (#113) |
| [0048-css-per-route-split.md](0048-css-per-route-split.md) | P4 CSS per route: Tailwind split (ADR-0048) |
| [0049-one-first-view-byte-counter.md](0049-one-first-view-byte-counter.md) | One first-view byte counter for CI and acceptance (ADR-0049) |

Facts under **Current** were checked against `develop` at `b6c208cf6` on 27 Nov 2026. Sections marked **Planned** are the March 2027 beta. They are decisions, and they are not in the tree yet.

[ADR-0028](../adr/0028-data-access-layer.md) is the proposed move of database access into `src/lib/server/data/`. The inventory is the file list for that move. The component diagram's planned section shows the new boundary.

The project stack is [ADR-0019](../adr/0019-future-of-work-project-stack.md). Server logs are JSON lines on stdout and stderr ([ADR-0026](../adr/0026-json-logs-and-request-ids.md)).

The earlier `current-state.md` and `target-state.md` drafts are folded into the four documents above.
