---
title: Motion
description: An opt-in option. Pulses on animated edges and nodes that light in step order, from the Mermaid text you already have.
---

The `motion` option adds a small layer of motion to flowcharts. **It is opt-in.** It is off by
default, and nothing on your site moves or changes until you turn it on: with the option off, every
diagram is drawn as before and no page loads any code for it. [What it costs](#what-it-costs) has
the numbers.

The Mermaid text stays the only source: you mark edges with Mermaid's own `animate` and `step`, and
the kit changes how they are drawn.

```ts
// astro.config.ts
mermaidKit({ motion: true });
```

This site has it on. The diagram below tells a request's story in three steps, with a branch that
fails at the second, and has two `animate` edges on the way to the worker. Every example on this
page is a plain `mermaid` fence; the source button on a figure shows its text.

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
  a highlight shows them. With `motion`, the dot and the highlight take the palette's `accent`, the
  highlight is a solid line with its arrowhead in the same colour, and each node lights as the
  story reaches it: an edge's source for the whole of its step, its target for the second half. A
  subgraph an edge points at lights the same way. The loop is Mermaid's own, so
  `flowchart.stepDuration` still sets its pace.
- **A lit node** gets a solid outline over a light tint, inside a wider ring, all in one colour.
  Nothing is blurred: the light has hard edges at every zoom, in the lightbox too.
- **A node with the class `fail`** lights in the palette's `criticalBorder` in place of the accent.
  Write `:::fail` after the node; the class needs no `classDef`.

The colours come from the [palette](../palettes/) of the mode the page is in, and the diagram is
drawn again when the mode changes, like every other diagram. The enlarged copy in the lightbox has
the same motion. A flowchart without such edges, and every other diagram type, is drawn exactly as
without the option.

With [`palette: 'mermaid'`](../palettes/#mermaids-own-look) there is no accent or critical colour:
the pulses, the dot, the highlight and the lit outlines take the drawing's own colours, and a
`fail` node lights like any other. To give the motion those two colours, set `nodeBorder` and
`critBorderColor`, as hex, in `mermaidConfig.themeVariables`.

## What it costs

Little, and only on a site that turns it on.

| Your site                           | What a page loads for motion                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Option off, the default             | Nothing: no request and no file                                                        |
| Option on, a page without a diagram | Nothing: such a page loads neither Mermaid nor the motion code                         |
| Option on, a page with a diagram    | One more script, about 3 kB gzipped (7 kB minified), fetched beside Mermaid and cached |

For scale: on the kit's test page with one flowchart, the browser loads about 205 kB of gzipped
JavaScript, nearly all of it Mermaid. The motion script is 3 kB of that, about 1.5%. These sizes are
from the kit's own test builds; yours will be close.

- **No CSS and no markup in your pages.** The stylesheet is the same with the option on. The motion
  is drawn in the browser, into the SVG of a flowchart that has an `animate` or `step` edge: a few
  SVG elements for each such edge and node. Every other diagram's SVG is what it was.
- **No script runs while it plays.** The motion is SVG animation that the browser plays itself.
  The kit sets no timer and does no work per frame.
- **With the option off**, the only trace is in the runtime script every site already loads: it is
  about 0.2 kB larger, gzipped, than in 0.6.1, for the code that reads the option.

## Examples

### Pulses, fast and slow

Edges with `animate` only. `animate: true` and `animation: fast` travel at one pace and
`animation: slow` takes two and a half times as long. A dotted edge stays dotted and a thick one
stays thick.

```mermaid
flowchart LR
  sensors([Sensors]) p1@--> ingest[Ingest]
  ingest p2@--> clean[Clean]
  clean p3@==> store[(Warehouse)]
  clean p4@-.-> audit[Audit log]
  store p5@--> reports[Reports]
  p1@{ animate: true }
  p2@{ animation: fast }
  p3@{ animation: fast }
  p4@{ animation: slow }
  p5@{ animation: slow }
```

### A pipeline, top to bottom

Steps follow the edges in any direction. Two edges share step 3 here, so the story forks at the
test: one branch deploys and the other, a `fail` node, lights in the critical colour.

```mermaid
flowchart TD
  commit([Commit]) s1@--> build[Build]
  build s2@--> test{Tests pass?}
  test s3@-->|yes| deploy[Deploy]
  test s4@-->|no| failed[Build failed]:::fail
  deploy s5@--> live([Live])
  s1@{ step: 1 }
  s2@{ step: 2 }
  s3@{ step: 3 }
  s4@{ step: 3 }
  s5@{ step: 4 }
```

### Steps in parallel

Edges with the same step play together. Three things start when the order is placed, and two of
them meet at the shipment.

```mermaid
flowchart LR
  order[Order placed] f1@--> pay[Charge card]
  order f2@--> stock[Reserve stock]
  order f3@--> mail[Send receipt]
  pay f4@--> ship[Ship]
  stock f5@--> ship
  f1@{ step: 1 }
  f2@{ step: 1 }
  f3@{ step: 1 }
  f4@{ step: 2 }
  f5@{ step: 2 }
```

### A cycle

The last step leads back to the first node, and the loop starts again from there.

```mermaid
flowchart LR
  plan[Plan] c1@--> build[Build]
  build c2@--> ship[Ship]
  ship c3@--> learn[Learn]
  learn c4@--> plan
  c1@{ step: 1 }
  c2@{ step: 2 }
  c3@{ step: 3 }
  c4@{ step: 4 }
```

### Into a subgraph

An edge that points at a subgraph lights the whole subgraph, then the story goes on inside it.

```mermaid
flowchart LR
  user([User]) g1@--> cdn[CDN]
  cdn g2@--> region
  subgraph region[Region]
    app[App] g3@--> db[(Database)]
  end
  g1@{ step: 1 }
  g2@{ step: 2 }
  g3@{ step: 3 }
```

### Every shape

The light is a copy of the node's own outline, so it fits a stadium, a cylinder, a hexagon, a
circle and a diamond as well as a box.

```mermaid
flowchart LR
  a([Stadium]) h1@--> b[(Cylinder)]
  b h2@--> c{{Hexagon}}
  c h3@--> d((Circle))
  d h4@--> e{Diamond}
  e h5@--> f[/Slanted/]
  h1@{ step: 1 }
  h2@{ step: 2 }
  h3@{ step: 3 }
  h4@{ step: 4 }
  h5@{ step: 5 }
```

### Every arrowhead

The head of a step's edge takes the highlight's colour while the step plays: an arrow, a circle, a
cross, or the two heads of a two-way edge. A thick edge gets a highlight as wide as its line.

```mermaid
flowchart LR
  a[Arrow] k1@--> b[Circle]
  b k2@--o c[Cross]
  c k3@--x d[Two-way]
  d k4@<--> e[Thick]
  e k5@==> f[End]
  k1@{ step: 1 }
  k2@{ step: 2 }
  k3@{ step: 3 }
  k4@{ step: 4 }
  k5@{ step: 5 }
```

### One step

A story of one step never ends: its edge stays highlighted and its source stays lit, which marks
where things stand in a diagram that is otherwise still.

```mermaid
flowchart LR
  draft[Draft] --> review[In review]
  review now@--> approved[Approved]
  approved --> published[Published]
  now@{ step: 1 }
```

### A slower story, with step numbers

Mermaid's own settings still apply. This diagram's front matter sets `flowchart.stepDuration` to
two seconds a step, twice the default, and turns on `flowchart.stepNumbers`, which shows each
step's number on its edge, so the order can be read without watching.

```mermaid
---
config:
  flowchart:
    stepDuration: 2
    stepNumbers: true
---
flowchart LR
  ask[Question] t1@--> search[Search]
  search t2@--> read[Read sources]
  read t3@--> answer[Answer]
  t1@{ step: 1 }
  t2@{ step: 2 }
  t3@{ step: 3 }
```

### Your own colour

An edge coloured with `linkStyle` keeps that colour on its dot, its highlight and its arrowhead.
The nodes still light in the palette's accent.

```mermaid
flowchart LR
  a[Source] y1@--> b[Transform]
  b y2@--> c[Sink]
  y1@{ step: 1 }
  y2@{ step: 2 }
  linkStyle 0,1 stroke:#d9480f
```

### Steps and pulses in subgraphs

A sign-in in four steps across three subgraphs, with a branch that fails at the third, and a
dotted `animate` edge for the audit log that is written all along.

```mermaid
flowchart LR
  subgraph browser[Browser]
    form[Sign-in form]
  end
  subgraph auth[Auth service]
    check{Password ok?}
    token[Issue token]
    lock[Lock account]:::fail
  end
  subgraph data[Data]
    users[(Users)]
    log[(Audit log)]
  end
  form a1@--> check
  check a2@--> users
  check a3@-->|yes| token
  check a4@-->|no| lock
  token a5@--> form
  check a6@-.-> log
  a1@{ step: 1 }
  a2@{ step: 2 }
  a3@{ step: 3 }
  a4@{ step: 3 }
  a5@{ step: 4 }
  a6@{ animate: true }
```

## Reduced motion

For a reader whose system asks for reduced motion (`prefers-reduced-motion: reduce`), the kit adds
no pulses, no lit nodes and no coloured arrowheads, and takes the marching dashes and Mermaid's
step dot and highlight away, so the diagram is a still picture of its nodes and edges. A change to
the setting while the page is open draws the diagrams again.

[Feed images](../feeds/) are stills for the same reason: on a site with `motion`, the page is
opened for the image as it is for a reader who asked for reduced motion, so an image in SVG has
nothing in it that moves either. Turning the option on gives a diagram's feed image a new file
name.

## What it does not do

- It adds no syntax. Without the option, the same text draws with Mermaid's own motion.
- It draws only what is described above: no camera moves, no step-by-step controls, no captions
  per step.
- An edge the author coloured with `linkStyle` keeps that colour on its step dot, highlight and
  arrowhead.
- A palette colour set through `mermaidConfig.themeVariables` in a form other than hex (such as
  `rgb()` or a CSS variable) is not used for the motion; the pulses and lights then take the
  colours the diagram already has.
