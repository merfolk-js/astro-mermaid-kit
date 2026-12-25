---
title: Flowchart with step numbers
---

Each edge with a `step` gets a numbered badge. The first two badges take the line colour; the
third edge has its own stroke, so its badge takes that.

```mermaid
---
config:
  flowchart:
    stepNumbers: true
---
flowchart LR
  A[Request] e1@--> B[Router]
  B e2@--> C[Cache]
  C e3@--> D[Response]
  e1@{ step: 1 }
  e2@{ step: 2 }
  e3@{ step: 3 }
  linkStyle 2 stroke:#ffd43b
```
