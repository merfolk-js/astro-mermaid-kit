# astro-mermaid-kit

[![ci](https://github.com/merfolk-js/astro-mermaid-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/merfolk-js/astro-mermaid-kit/actions/workflows/ci.yml)

An Astro integration that turns `mermaid` code fences into captioned, themed, enlargeable figures,
and gives RSS feeds an image of each diagram.

Documentation: <https://merfolk-astro.jasonworden.com>. The package and its README are in
[`packages/astro-mermaid-kit`](packages/astro-mermaid-kit/README.md).

## Starlight

On a [Starlight](https://starlight.astro.build/) site, the plugin in
[`packages/starlight-mermaid`](packages/starlight-mermaid/README.md) sets the kit up in one line:

```ts
starlight({
  title: 'My docs',
  plugins: [starlightMermaid()],
});
```

It is not on npm yet. Until its first release, use `mermaidKit()` as in
[Getting started](https://merfolk-astro.jasonworden.com/getting-started/).

## In this repository

- `docs-site/`: the documentation site, a Starlight site built with the kit.

- `fixtures/`: seven Astro sites the tests build, for each Markdown processor, highlighter and setup.
- `tests/`: build-output tests (Vitest) and browser tests (Playwright) that run on the fixtures.
- `docs/`: the design and the implementation plan.

astro-mermaid-kit is part of [merfolk-js](https://github.com/merfolk-js), created and maintained by
[Jason Worden](https://github.com/jasonworden). Contributions are welcome: to work on it, see
[CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

If it saves you time, you can sponsor the work on [GitHub Sponsors](https://github.com/sponsors/jasonworden) or [Ko-fi](https://ko-fi.com/jasonworden).

MIT licence.
