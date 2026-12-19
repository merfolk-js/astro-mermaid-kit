---
title: ELK layout for one diagram
---

This diagram asks for the ELK layout in its own frontmatter. The site keeps Mermaid's own layout.

```mermaid
---
config:
  layout: elk
---
flowchart LR
  Request --> Router
  Router --> Cache
  Router --> Origin
  Cache --> Response
  Origin --> Response
```
