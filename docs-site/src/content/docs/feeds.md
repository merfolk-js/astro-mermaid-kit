---
title: Feeds
description: Put diagrams in an RSS feed as images drawn at build time.
sidebar:
  order: 4
---

Feed readers do not run scripts, so a drawn-in-the-browser diagram would show nothing. The feed
helper swaps each figure for an image of the diagram, drawn at build time.

## Use the helper

A feed route passes each post's rendered HTML to `feedHtml()`. Each figure and its caption become an
image of the diagram, linked to the post. The example builds absolute links from `context.site`, so
it needs Astro's `site` set in `astro.config`:

```ts
// src/pages/rss.xml.ts
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { getCollection, render } from 'astro:content';
import { feedHtml } from '@merfolk-js/astro-mermaid-kit/feed';

export const GET = async (context: APIContext) => {
  const container = await AstroContainer.create();
  const posts = await getCollection('blog');
  return rss({
    title: 'My blog',
    description: 'Posts with diagrams',
    site: context.site,
    items: await Promise.all(
      posts.map(async (post) => {
        const link = new URL(`blog/${post.id}/`, context.site).href;
        const { Content } = await render(post);
        const html = await container.renderToString(Content);
        return { title: post.data.title, link, content: await feedHtml(html, { url: link }) };
      }),
    ),
  });
};
```

- `feedHtml(html, { url, mode?, format? })` swaps each figure and its caption and returns the HTML.
  It changes nothing else.
- `feedFigure(element, { url, mode?, format? })` swaps one `div.mermaid-figure` hast element and
  returns the nodes to put in its place. Its caption is a sibling, so removing it is up to you. Use
  it if you already walk the tree.
- Both are async. `url` is the absolute URL of the post; anything else throws. `mode` and `format`
  default to the integration's `feed` option. `format` is `png` or `svg`.
- Both need a prerendered feed route. Rendered on demand they throw, because the kit's build-time
  state is not there.

## Modes

| `mode`             | A figure becomes                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `image` (default)  | `<p><a href="POST"><img src="IMAGE" alt="ALT"></a></p>`                                          |
| `source`           | `<pre><code class="language-mermaid">SOURCE</code></pre>`, then the caption as a plain paragraph |
| `image-and-source` | The image, then the source in a collapsed `<details>`                                            |
| `link`             | `<p><a href="POST">ALT</a></p>`                                                                  |

The alt text, and the link text in `link` mode, is the diagram's `accTitle` and `accDescr` when it
has them, otherwise its type in words: "A flowchart", "A sequence diagram", "An XY chart". The
visible caption keeps the keyword as code.

## How the images are drawn

Images are drawn after the build, in `astro:build:done`. The kit serves the build output locally,
opens each page the feed links to in Playwright's Chromium in light mode, and saves each diagram to
`<base>_mermaid/<hash>.<format>`. The hash covers the source, the light palette, the Mermaid config,
the format and the scale, so the same diagram on two pages is one file. PNGs are cropped to the
diagram plus 16px of padding. A diagram that overflows its box, or any render failure, fails the
build, because the feed already links to the image. Only prerendered pages get images. A fence
[left as code](../options/#leave-a-fence-as-code) has no image: it is a code block in the feed, as
on the page.

Images are written under the site's `base`: with `base: '/docs/'`, to `dist/_mermaid/`, served at
`/docs/_mermaid/`.

## Image paths

`feedImagePath(source, { format? })` returns the path a diagram's image is served at, under the
site's base and without the origin: `/_mermaid/<hash>.png`, or `/docs/_mermaid/<hash>.png` with
`base: '/docs/'`. It is the path the feed links to. `format` defaults to the integration's
`feed.format`.

- The path is computed, not looked up: the file exists only if a feed helper linked that diagram,
  in that format, during the build.
- `source` must be the diagram's source exactly as the fence holds it: the lines between the
  opening and closing fence, with no trailing newline.
- Call it from code that runs during the build, such as a prerendered route. Like the feed
  helpers, it throws where the kit's build-time state is not there. With `feed: false` it throws,
  because no image is drawn.

The hash changes with the palette and the Mermaid config, so image URLs a feed reader has cached go
stale when either changes. To keep older URLs working, redirect them. This route writes a
`_redirects` file (Cloudflare and Netlify read it) from a list the site keeps of its published
diagrams and their older URLs. Astro skips page files whose names start with `_`, so the route is
`[file].ts` and its parameter names the output:

```ts
// src/pages/[file].ts
import { feedImagePath } from '@merfolk-js/astro-mermaid-kit/feed';
// [{ "from": "/blog/first-post/diagrams/0123456789abcdef.png", "source": "flowchart LR\n  A --> B" }]
import published from '../published-diagrams.json';

export const getStaticPaths = () => [{ params: { file: '_redirects' } }];

export const GET = () =>
  new Response(
    published.map(({ from, source }) => `${from} ${feedImagePath(source)} 301\n`).join(''),
  );
```

The kit's tests build this exact route. If your site already has a `public/_redirects`, move its
lines into the route, as both would write the same file.

## Playwright

Drawing images needs Playwright and its Chromium:

```bash
pnpm add -D playwright
pnpm exec playwright install chromium
```

`@playwright/test` works in place of `playwright`. Without Playwright or its Chromium, image modes
fall back to `source` for the whole build and log one warning naming `playwright install chromium`.
The warning only appears on sites that call the feed helper. The build itself never needs Chromium.

To fail the build instead of falling back, set `onUnavailable`:

```js
mermaidKit({ feed: { onUnavailable: 'error' } });
```

The first feed helper call that needs an image then throws, with the install command in the message.
Choose `'error'` when the site depends on the images, for example a blog whose feed readers expect
them. A deploy job that loses its Chromium install then fails, where the default would publish
diagram source. The default is `'source'`.

The setting fails the build only. Under `astro dev` the feed falls back to source with the warning,
so a contributor without Chromium can still open the feed route.

With `feed: false`, the image modes give `source` output without a warning or an error. A
`mode: 'link'` or `mode: 'source'` passed to the helper is still honoured.

Whether feed readers show `<details>` and SVG images is untested.
