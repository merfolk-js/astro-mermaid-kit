---
title: Validation
description: Check each diagram at build time and keep broken ones out of the page.
sidebar:
  order: 5
---

By default the kit draws whatever a fence holds, and a broken diagram fails in the browser. With
`validate`, the build checks each fence first.

## Turn it on

With `validate: 'mermaid-lint'`, the build checks each fence with
[`@mermaid-lint/core`](https://www.npmjs.com/package/@mermaid-lint/core), which asks mermaid.js
whether it parses:

```bash
pnpm add -D @mermaid-lint/core
```

```ts
mermaidKit({ validate: 'mermaid-lint' });
```

## What happens to a bad fence

A fence that fails stays an ordinary code block, and the build logs a warning with the file and
line. For example, this fence is missing the target of its arrow:

````md
```mermaid
flowchart LR
  A -->
```
````

With validation on, that fence is shown as a plain code block and the build warns. The other
diagrams on the page are drawn as usual. A fence [left as code](../options/#leave-a-fence-as-code)
is not checked. This site turns validation on; the fence above sits inside
an `md` fence, so it is shown as text here, not checked or drawn.

`validate: { onInvalid: 'error' }` fails the build instead.

```ts
mermaidKit({ validate: { onInvalid: 'error' } });
```

If `@mermaid-lint/core` is not installed, the build stops when the config loads and names the install
command.

## Line numbers

The line in the warning is the fence's line in the file, counted from the top, frontmatter
included. That holds on both processors, Sätteri and unified, for `.md` and `.mdx` files alike.
(Astro compiles a content collection's `.md` file without its frontmatter, so the processor counts
from the body; the kit finds the body in the file and adds the lines before it.)
