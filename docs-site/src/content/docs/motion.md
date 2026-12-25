---
title: Motion
description: Pulses on animated edges and nodes that light in step order, from the Mermaid text you already have.
---

The `motion` option adds a small layer of motion to flowcharts. The Mermaid text stays the only
source: you mark edges with Mermaid's own `animate` and `step`, and the kit changes how they are
drawn. It is off by default.

```ts
// astro.config.ts
mermaidKit({ motion: true });
```

This site has it on. The diagram below tells a request's story in three steps, with a branch that
fails at the second, and has two `animate` edges on the way to the worker.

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

## What it changes

Only flowcharts, and only those with an edge that has `animate`, `animation` or `step`. See
Mermaid's [flowchart syntax](https://mermaid.js.org/syntax/flowchart.html) for how to give an edge
an ID (`e1@-->`) and set these on it.

- **Edges with `animate: true` or `animation: fast | slow`.** Mermaid draws them as marching
  dashes. With `motion`, the edge keeps its own line, solid or dotted, and two small pulses travel
  it, half a lap apart. A `slow` edge's pulses take two and a half times as long, as Mermaid's
  dashes do.
- **Edges with `step: n`.** Mermaid plays the steps in order: a dot travels each step's edges while
  a highlight shows them. With `motion`, the dot and the highlight take the palette's `accent`, and
  each node lights as the story reaches it: an edge's source for the whole of its step, its target
  for the second half. A subgraph an edge points at lights the same way. The loop is Mermaid's own,
  so `flowchart.stepDuration` in [`mermaidConfig`](../options/#mermaidconfig) still sets its pace.
- **A node with the class `fail`** lights in the palette's `criticalBorder` in place of the accent.
  Write `:::fail` after the node; the class needs no `classDef`.

The colours come from the [palette](../palettes/) of the mode the page is in, and the diagram is
drawn again when the mode changes, like every other diagram. The enlarged copy in the lightbox has
the same motion. A flowchart without such edges, and every other diagram type, is drawn exactly as
without the option.

## Reduced motion

For a reader whose system asks for reduced motion (`prefers-reduced-motion: reduce`), the kit adds
no pulses and no lit nodes and takes the marching dashes away, so the diagram is a still picture
of its nodes and edges. Mermaid hides its own step dot and highlight for these readers too. A
change to the setting while the page is open draws the diagrams again.

[Feed images](../feeds/) are stills for the same reason: on a site with `motion`, the page is
opened for the image as it is for a reader who asked for reduced motion. Turning the option on
gives a diagram's feed image a new file name.

## What it does not do

- It adds no syntax. Without the option, the same text draws with Mermaid's own motion.
- It draws only what is described above: no camera moves, no step-by-step controls, no captions
  per step.
- An edge the author coloured with `linkStyle` keeps that colour on its step dot and highlight.
- A palette colour set through `mermaidConfig.themeVariables` in a form other than hex (such as
  `rgb()` or a CSS variable) is not used for the motion; the pulses and lights then take the
  colours the diagram already has.
