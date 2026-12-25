# Changelog

All notable changes to `@merfolk-js/starlight-mermaid` are listed here. The kit it sets up has its
own list, [CHANGELOG.md](https://github.com/merfolk-js/astro-mermaid-kit/blob/main/CHANGELOG.md) at
the repository root. The package is on 0.x, so a minor release may change options.

## Unreleased

## 0.2.0

### Added

- `/components`, `/palettes` and `/mermaid-config`, which pass on the kit's entries of the same names.
  A site can import `<MermaidDiagram>`, `definePalette()` and `resolveMermaidConfig()` from this
  package, and no longer has to install `@merfolk-js/astro-mermaid-kit` beside it.

## 0.1.0

### Added

- The Starlight plugin: `starlight({ plugins: [starlightMermaid()] })` adds `mermaidKit()` with the
  options given, and the kit's Mermaid grammars to Starlight's Expressive Code settings.
