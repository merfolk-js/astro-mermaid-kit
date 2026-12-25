---
title: Requests
date: 2026-01-02
---

One request, as a sequence and as states.

```mermaid
sequenceDiagram
  Browser->>Server: GET /
  Server-->>Browser: 200 OK
```

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Done
  Done --> [*]
```
