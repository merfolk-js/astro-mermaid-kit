---
title: Starlight
description: Add Mermaid diagrams to a Starlight site in one line, with the starlight-mermaid plugin.
---

`@merfolk-js/starlight-mermaid` is a [Starlight](https://starlight.astro.build/) plugin that sets up
the kit in one line. Without it, a Starlight site needs two steps: `mermaidKit()` in `integrations`,
and the kit's grammars in Starlight's `expressiveCode` settings.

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

It needs Starlight 0.43 or later, and works on both Markdown processors, Sätteri and unified.

## Options

`starlightMermaid()` takes every option `mermaidKit()` does. See [Options](../options/).

```ts
starlightMermaid({ palette: 'rose-teal', validate: 'mermaid-lint' });
```

## Your Expressive Code settings

The plugin adds the kit's two grammars to `expressiveCode.shiki.langs` and leaves the rest of your
settings as they are:

```ts
starlight({
  title: 'My docs',
  plugins: [starlightMermaid()],
  expressiveCode: {
    themes: ['github-light', 'github-dark'],
    shiki: { langAlias: { gitignore: 'text' } },
  },
});
```

- A `mermaid` grammar in your own `shiki.langs` is used instead of the kit's.
- With `expressiveCode: false`, Expressive Code stays off and Shiki highlights the source view with
  its own Mermaid grammar, which leaves newer diagram types plain. The build logs a warning unless you also set `sourceView: 'shiki'`.
- If `integrations` lists `astro-expressive-code` itself, Starlight does not use its own
  `expressiveCode` settings. Add the grammars to yours, as in
  [Getting started](../getting-started/#expressive-code-and-starlight).

## Importing from the kit

You need no second package for these. The plugin passes on three of the kit's entries, unchanged:

```ts
// astro.config.ts
import { definePalette } from '@merfolk-js/starlight-mermaid/palettes';
```

```mdx
import { MermaidDiagram } from '@merfolk-js/starlight-mermaid/components';
```

- `/components`: [`<MermaidDiagram>`](../components/) and `<MermaidAssets>`.
- `/palettes`: [`definePalette()`](../palettes/) and the presets.
- `/mermaid-config`: `resolveMermaidConfig()`, to draw a diagram in the browser as the figures are.

For the rest, such as the [feed helper](../feeds/), install `@merfolk-js/astro-mermaid-kit` too, and
update the two packages together so that the site has one copy of the kit.

## Coming from `mermaidKit()`

1. Remove `mermaidKit()` from `integrations` and give its options to `starlightMermaid()`.
2. Remove `mermaidGrammar` and `mermaidInMarkdown` from `expressiveCode.shiki.langs`.

If a site has both, the kit is set up once: the one that comes first in `integrations` is used, with
its options, and the build logs a warning about the other. The plugin's comes right after Starlight.
