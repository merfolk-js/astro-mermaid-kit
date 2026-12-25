A fence with `code` after its language stays a code block.

```mermaid code
flowchart LR
  Shown --> AsCode
```

The rest of its line goes to the site's highlighter. Expressive Code reads the title.

```mermaid code title="flow.mmd"
flowchart LR
  Titled --> AsCode
```

It is not checked, so this one, which is not a diagram, builds without a warning.

```mermaid code
flowchart LR
  Unfinished -->
```

A fence with `diagram` is drawn, with its settings.

```mermaid diagram caption="Marked fence"
flowchart LR
  subgraph Group
    Marked --> Drawn
  end
```

A fence with neither word is drawn, unless the site sets `fences: 'marked'`.

```mermaid
flowchart LR
  Bare --> Fence
```
