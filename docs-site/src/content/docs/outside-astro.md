---
title: Outside Astro
description: Use the Markdown plugins, the browser runtime and the stylesheet on a site built without Astro.
---

The Markdown plugins, the browser runtime and the stylesheet import nothing from Astro, and `astro`
is an optional peer dependency. A site built another way sets up by hand what the integration does
on an Astro site. It needs a bundler, such as [Vite](https://vite.dev/), for the browser code.

```bash
pnpm add @merfolk-js/astro-mermaid-kit mermaid satteri
```

## Resolve the options

`resolveAssets()` from `@merfolk-js/astro-mermaid-kit/setup` takes the `palette`, `darkSelector`,
`lightbox`, `mermaidConfig` and `iconPacks` [options](../options/) and returns what a page needs:
`clientConfig` for the browser runtime, and `paletteCss`, the palette's custom properties. It uses
no Node API, so call it from one module that both the build and the browser code import:

```js
// kit.js
import { resolveAssets } from '@merfolk-js/astro-mermaid-kit/setup';

export const kit = resolveAssets({ darkSelector: 'html.dark' });
```

## Add the Markdown plugin

With [Sätteri](https://satteri.bruits.org/docs/):

```js
// build.js
import { satteriMermaid } from '@merfolk-js/astro-mermaid-kit/satteri';
import { markdownToHtml } from 'satteri';
import { kit } from './kit.js';

const { html } = markdownToHtml(markdown, { mdastPlugins: [satteriMermaid()] });
const head = `<style>${kit.paletteCss}</style>`;
```

With unified, add `remarkMermaid` from `@merfolk-js/astro-mermaid-kit/remark` before
`remark-rehype`. The plugins' own options are under [Manual setup](../manual-setup/). They do not read
the ones given to `resolveAssets()`: to turn the lightbox off, pass `lightbox: false` to both.

Put `paletteCss` in the page's `<head>`, so the colours are there before anything is drawn.

## Start the browser runtime

In the script every page loads:

```js
import { start } from '@merfolk-js/astro-mermaid-kit/client';
import '@merfolk-js/astro-mermaid-kit/styles.css';
import { kit } from './kit.js';

const runtime = start(kit.clientConfig);
```

`start()` draws the page's diagrams, and draws them again when `<html>` starts or stops matching
`darkSelector`. Mermaid and the lightbox are loaded only on a page that has a diagram.

If your site swaps in new content without a reload, call `refresh()` afterwards to draw the
diagrams in it:

```js
await runtime.refresh();
```

A second `start()` starts nothing again and returns the same `runtime`.

## What needs Astro

- [`<MermaidDiagram>`](../components/) and [`<MermaidAssets>`](../components/#where-the-assets-go), which are Astro
  components.
- The automatic setup: `mermaidKit()` registers the plugin and adds the stylesheet, the palette and
  the runtime to every page.
- The [feed helpers](../feeds/), which read what the integration records during an Astro build.

The source view is not highlighted unless your own pipeline highlights its `language-mermaid` code
block. `mermaidGrammar` from `@merfolk-js/astro-mermaid-kit/grammar` is the grammar for Shiki.
