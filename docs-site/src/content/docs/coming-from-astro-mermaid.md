---
title: Coming from astro-mermaid
description: Move a site from the astro-mermaid integration to astro-mermaid-kit.
sidebar:
  order: 8
---

## Steps

1. Remove `astro-mermaid` from your dependencies and its `mermaid()` call from `integrations`.
2. Add `mermaidKit()`. It can go anywhere in the list, before or after Starlight.
3. Your fences need no change.

```ts
import { defineConfig } from 'astro/config';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';

export default defineConfig({
  integrations: [mermaidKit()],
});
```

## Option mapping

- `theme` and `autoTheme`: use `palette` and `darkSelector`. The kit draws with Mermaid's `base`
  theme and colours it from the palette, in both modes. For Mermaid's own themes, `default` in
  light mode and `dark` in dark, set [`palette: 'mermaid'`](../palettes/#mermaids-own-look).
- `mermaidConfig`: same name. It is merged over the kit's pinned defaults.
- `iconPacks`: same name, with each pack given as data. A loader that fetches JSON,
  `{ name, loader: () => fetch(url).then((res) => res.json()) }`, becomes `{ name, url }`. A loader
  that imports a package becomes `{ name, icons }`, with the JSON imported in `astro.config.ts`.
  Other `loader` functions have no equivalent: the kit sends packs to the browser as data, and
  refuses a function when the config loads. See [`iconPacks`](../options/#iconpacks).
- The ELK layout: `astro-mermaid` turns it on when you install `@mermaid-js/layout-elk`. Here
  the kit installs that package itself, and ELK is off by default, so no page downloads the ELK
  chunk (about 1.5 MB) unless you ask. Set `mermaidConfig: { layout: 'elk' }` for the whole
  site, or ask for it in one diagram's frontmatter and leave the rest on Mermaid's own layout.
  Remove `@mermaid-js/layout-elk` from your dependencies. See [The ELK layout](../options/#the-elk-layout) for the
  cost and the reasoning.
- `enableLog`: no equivalent. The kit logs only errors.

See [Options](../options/) for every setting and [Palettes](../palettes/) for colours.
