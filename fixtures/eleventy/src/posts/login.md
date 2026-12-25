---
title: Login
date: 2026-01-01
---

A visitor logs in.

```mermaid caption="Login flow"
flowchart LR
  A[Visitor] --> B{Known?}
  B -->|Yes| C[Home]
  B -->|No| D[Sign up]
```

The site then remembers them.
