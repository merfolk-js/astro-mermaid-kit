# starlight-mermaid

A [Starlight](https://starlight.astro.build/) plugin for [Mermaid](https://mermaid.js.org/)
diagrams. It turns every `mermaid` code fence in your docs into a figure: the diagram, drawn in the
page's light or dark colours; a caption naming the diagram type; an Enlarge button; and a button
that shows the highlighted source.

It is [`@merfolk-js/astro-mermaid-kit`](https://www.npmjs.com/package/@merfolk-js/astro-mermaid-kit)
set up for Starlight in one line. The kit does the drawing.

## Install

```bash
pnpm add @merfolk-js/starlight-mermaid mermaid
```

## Set up

```ts
// astro.config.ts
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import starlightMermaid from '@merfolk-js/starlight-mermaid';

export default defineConfig({
  integrations: [
    starlight({
      title: 'My docs',
      plugins: [starlightMermaid()],
    }),
  ],
});
```

Then write a fence:

````md
```mermaid
flowchart LR
  A[Write a fence] --> B[Build] --> C[Read the diagram]
```
````

## Options

`starlightMermaid()` takes the same options as the kit's `mermaidKit()`:

```ts
starlightMermaid({ palette: 'rose-teal', validate: 'mermaid-lint' });
```

They are listed at <https://merfolk-astro.jasonworden.com/options/>.

## What it does

1. Adds the kit's `mermaidKit()` integration to your site, with your options.
2. Adds the kit's two Mermaid grammars to Starlight's
   [Expressive Code](https://expressive-code.com/) settings, so the source view is highlighted for
   every diagram type. Your own `expressiveCode` settings stay as they are, `shiki.langs` and
   `shiki.langAlias` included. If you register a `mermaid` grammar of your own, yours is used.

With `expressiveCode: false` it leaves Expressive Code off. Shiki then highlights the source with its
own Mermaid grammar, which leaves newer diagram types plain.

If your `integrations` list `astro-expressive-code` themselves, Starlight does not use its own
`expressiveCode` settings, so add the grammars there: see
[Expressive Code](https://merfolk-astro.jasonworden.com/getting-started/#expressive-code-and-starlight).

## Importing from the kit

You need no second package for these. The plugin passes on three of the kit's entries, unchanged:

```ts
// astro.config.ts
import { definePalette } from '@merfolk-js/starlight-mermaid/palettes';
```

```mdx
import { MermaidDiagram } from '@merfolk-js/starlight-mermaid/components';
```

- `/components`: `<MermaidDiagram>` and `<MermaidAssets>`.
- `/palettes`: `definePalette()` and the presets.
- `/mermaid-config`: `resolveMermaidConfig()`, to draw a diagram in the browser as the figures are.

For the rest, such as the feed helper, install `@merfolk-js/astro-mermaid-kit` too, and update the
two packages together so that the site has one copy of the kit.

## Coming from `mermaidKit()`

Remove `mermaidKit()` from `integrations` and give its options to `starlightMermaid()`. Remove
`mermaidGrammar` and `mermaidInMarkdown` from `expressiveCode.shiki.langs`. If both stay, the one
that comes first in `integrations` is used, the other is ignored with its options, and the build
logs a warning.

## Requirements

- Starlight 0.43 or later, on Astro 7
- Mermaid 13 (`mermaid` `^13.0.0`), installed by the site
- Node 22.12 or later

MIT licence.
