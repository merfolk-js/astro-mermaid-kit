---
title: Palettes
description: The two palette presets, the colour roles, and how to override them.
sidebar:
  order: 3
---

The `palette` option sets the diagram colours, for light and dark mode. The kit draws with
Mermaid's `base` theme and colours it from the palette. To draw with Mermaid's own themes instead,
see [Mermaid's own look](#mermaids-own-look).

## Light and dark

Every diagram has a light and a dark palette. The dark one is used while `<html>` matches
`darkSelector` (`html[data-theme='dark']` by default, which is what Starlight sets). Diagrams are
drawn again when `<html>` starts or stops matching.

Use the theme switch in the header of this site and watch the diagram below change.

```mermaid
flowchart LR
  subgraph Palette
    A[Light] -->|switch theme| B[Dark]
    B -->|switch theme| A
  end
```

## Presets

Two presets ship in the first release:

- **`neutral`** (the default): cool grey surfaces with one indigo accent.
- **`rose-teal`**: the palette from
  [astro-mermaid-starter](https://github.com/merfolk-js/astro-mermaid-starter). Three of its
  light values are slightly darker than the starter's (two series colours and `doneBorder`), so it
  passes every contrast check.

## Roles

A palette has 27 roles per mode: `page`, `text`, `line`, `node`, `accent`, `secondary`,
`secondaryBorder`, `tertiary`, `tertiaryBorder`, `edgeLabel`, `cluster`, `clusterTitle`, `band`,
`bandAlt`, `grid`, `done`, `doneBorder`, `activeBorder`, `critical`, `criticalBorder`, `excluded`,
`today`, `note`, `rowOdd`, `rowEven`, `series` (eight colours) and `onSeries`. Every colour is
six-digit hex, because Mermaid's colour engine reads only hex.

## Override a preset

Override some roles of a preset per mode. Roles you leave out come from the preset, `neutral` when
`preset` is not given. A `series` you set replaces all eight colours.

```ts
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { definePalette } from '@merfolk-js/astro-mermaid-kit/palettes';

const palette = definePalette({
  preset: 'rose-teal',
  // Set `page` to your site's page background in that mode. It colours pie slice gaps and
  // git label backgrounds.
  dark: { page: '#0f172a' },
});

mermaidKit({ palette });
```

## Mermaid's own look

`palette: 'mermaid'` draws every diagram with Mermaid's own themes: `default` in light mode and
`dark` in dark mode. Choose it when diagrams should look as they do in stock Mermaid.

```ts
mermaidKit({ palette: 'mermaid' });
```

The figure works as it does with a palette: the caption, the Enlarge dialog, the source view, and
the redraw when the page changes colour mode. These differ:

- **The Mermaid config** has the `theme`, and none of the kit's theme variables, font or flowchart
  sizing: see [Pinned Mermaid settings](../options/#pinned-mermaid-settings).
  [`mermaidConfig`](../options/#mermaidconfig) is still merged over it. `mermaidConfig: { theme: 'forest' }` draws both modes with `forest`, and
  `mermaidConfig.themeVariables` reaches Mermaid as you wrote it.
- **The stylesheet** leaves the drawing alone. Its label weight, and its styling of subgraph titles
  and sequence messages, are for the kit's palettes.
- **The figure's colours** are those of `default` and `dark`. The page behind an enlarged diagram
  is the theme's background, `#ffffff` in light mode and `#13141f` in dark. The caption takes the
  theme's line and text colour, `#1f2240` and `#e8e9f7`. They stay those two themes' colours when
  `mermaidConfig.theme` names another theme: see [below](#the-figure-with-another-theme).
- **The CSS custom properties** are `--mermaid-page`, `--mermaid-text` and `--mermaid-line`, with
  the values above. The other roles are not written, because Mermaid is not drawing with them.
- **[Motion](../motion/)** has no accent or critical colour to take, so the pulses, the highlight
  and the lit nodes use the drawing's own colours.
- **[Feed](../feeds/) images** are drawn in light mode, so they use the `default` theme.

### The figure with another theme

The kit does not read the colours of the theme you name in `mermaidConfig`, so the three custom
properties keep the values of `default` and `dark`. With `mermaidConfig: { theme: 'forest' }`, a
light theme drawn in both modes, dark mode would put the dark page of `dark` behind an enlarged
diagram. Set the three properties in your own CSS to suit the theme:

```css
/* `forest` draws on white in both modes. */
:root:root {
  --mermaid-page: #ffffff; /* behind an enlarged diagram */
  --mermaid-text: #333333; /* the dialog's text, and a caption link on hover */
  --mermaid-line: #000000; /* captions */
}
```

`:root:root` out-ranks the kit's own two rules, on `:root` and on `darkSelector`, wherever your CSS
loads, so one rule covers both modes. For a theme with a different look in each mode, write a rule
for each: `:root:root` for light and your `darkSelector` with `:root` added, such as
`:root:root[data-theme='dark']`, for dark.

It is a string only. `{ preset: 'mermaid' }` fails when the config loads, because there are no
roles to override: change Mermaid's colours with `mermaidConfig.themeVariables`.
`resolveMermaidConfig()` takes it. `resolvePalette()`, `themeVariables()` and `checkPalette()` are
for the kit's palettes and do not.

## Check a palette

`@merfolk-js/astro-mermaid-kit/palettes` also exports the presets (`neutral`, `roseTeal`), `resolvePalette()`,
`themeVariables()` (see [below](#drawing-a-diagram-outside-a-figure)), `contrast(a, b)` and
`checkPalette()`. `checkPalette()` checks one mode and lists the contrast
checks it fails:

```ts
import { checkPalette, roseTeal } from '@merfolk-js/astro-mermaid-kit/palettes';

checkPalette(roseTeal.light); // [{ check: 'onSeries on series 2', ratio: ..., needed: 4.5 }, ...]
```

## CSS custom properties

The palette is also written as CSS custom properties: each role as `--mermaid-<role>` in kebab case
(`--mermaid-cluster-title`), and each series colour as `--mermaid-series-0` to `--mermaid-series-7`.
The light values are set on `:root` and the dark ones under `darkSelector`, so your own CSS can use
the diagram colours.

```css
.callout {
  border-left: 4px solid var(--mermaid-accent);
}
```

## Drawing a diagram outside a figure

A page that draws a diagram with Mermaid itself, such as a live playground, can use the kit's
colours and settings, so its diagram matches the site's figures. Pass `resolveMermaidConfig()` the
same options you give `mermaidKit()`, and the colour mode. It returns the whole config the kit
passes to `mermaid.initialize()`: the pinned settings, the palette's theme variables, and your
`mermaidConfig` merged over them.

```ts
// src/mermaid-options.ts, imported by astro.config.ts and by the playground
import type { MermaidKitOptions } from '@merfolk-js/astro-mermaid-kit';

export const mermaidOptions: MermaidKitOptions = { palette: 'rose-teal' };
```

```ts
// in the playground's <script>
import mermaid from 'mermaid';
import { resolveMermaidConfig } from '@merfolk-js/astro-mermaid-kit/mermaid-config';
import { mermaidOptions } from '../mermaid-options';

const dark = document.documentElement.matches("html[data-theme='dark']");
mermaid.initialize(resolveMermaidConfig(mermaidOptions, dark ? 'dark' : 'light'));
const { svg } = await mermaid.render('preview', source);
```

In browser code, import it from `@merfolk-js/astro-mermaid-kit/mermaid-config`, as above. That entry loads
nothing from Node and none of the integration, and also exports `themeVariables()`,
`resolvePalette()`, `definePalette()`, the presets and the palette types. The main entry exports
`resolveMermaidConfig()` too, for code that runs in Node, such as `astro.config.ts`.

For the theme variables alone, `themeVariables(palette, mode)`, from either entry above or from
`@merfolk-js/astro-mermaid-kit/palettes`, turns one mode of a resolved palette into Mermaid's `themeVariables` for the `base` theme:

```ts
import { resolvePalette, themeVariables } from '@merfolk-js/astro-mermaid-kit/mermaid-config';

const variables = themeVariables(resolvePalette('rose-teal').dark, 'dark');
```
