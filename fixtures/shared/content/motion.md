---
title: Motion
---

A flowchart with `step` edges, which tell a story in order, and `animate` edges. The fixtures
that set the `motion` option draw it with the kit's motion; the others, with Mermaid's own.

```mermaid
flowchart LR
  client[Client] e1@--> gateway{Gateway}
  gateway e2@--> api[API]
  api e3@--> db[(Database)]
  gateway e4@--> rejected[Rejected]:::fail
  api e5@-.-> queue([Queue])
  queue e6@--> worker[Worker]
  e1@{ step: 1 }
  e2@{ step: 2 }
  e3@{ step: 3 }
  e4@{ step: 2 }
  e5@{ animate: true }
  e6@{ animation: slow }
```
