# Contributing

## Setup

You need Node 22.12 or later (`.nvmrc` has the version CI uses) and pnpm 10.

```bash
pnpm install
pnpm exec playwright install chromium firefox webkit
```

Chromium is needed by the browser tests and by the feed tests in the build-output suite. Firefox
and WebKit are needed by the browser tests only.

## Scripts

Run these from the repository root.

| Script                   | What it does                                                                                                                                                                                                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`             | Compiles the package to `packages/astro-mermaid-kit/dist`.                                                                                                                                                                                                                                                                                           |
| `pnpm typecheck`         | Type-checks the package, tests included.                                                                                                                                                                                                                                                                                                             |
| `pnpm test`              | The package's unit tests (Vitest).                                                                                                                                                                                                                                                                                                                   |
| `pnpm build:fixtures`    | Builds every fixture site, and satteri-shiki again with `inject: false` into `dist-inject-off/`. Run `pnpm build` first.                                                                                                                                                                                                                             |
| `pnpm test:build-output` | Checks each fixture's `dist/`. Some tests build fixtures again with other settings.                                                                                                                                                                                                                                                                  |
| `pnpm test:e2e`          | Browser tests (Playwright) on `astro preview` of each fixture and of the docs site: every spec in Chromium, the smoke spec in Firefox and WebKit on two fixtures, and axe on the docs site. Then `pnpm test:dev`.                                                                                                                                    |
| `pnpm test:dev`          | Packs the package, installs it into two copies of satteri-shiki and one of starlight-satteri outside the workspace, and checks in Chromium that a diagram draws in `astro dev`: with the injected runtime, with `<MermaidAssets />`, and from `<MermaidDiagram>` with an Expressive Code source view. A workspace link would hide dev-only failures. |
| `pnpm test:packed`       | Packs the package, installs the tarball into copies of satteri-shiki, satteri-ec and starlight-satteri outside the workspace, each with its own install, and builds them.                                                                                                                                                                            |
| `pnpm format:check`      | Prettier. `pnpm format` rewrites the files.                                                                                                                                                                                                                                                                                                          |
| `pnpm lint:workflows`    | actionlint and zizmor on `.github`. Neither is on npm: `brew bundle` installs them.                                                                                                                                                                                                                                                                  |

A full local check, in the order CI runs it (`pnpm lint:workflows` needs actionlint and zizmor,
which `brew bundle` installs):

```bash
pnpm lint:workflows && pnpm typecheck && pnpm format:check && pnpm build && pnpm test && pnpm test:packed
pnpm build:fixtures && pnpm test:build-output && pnpm test:e2e
```

## Layout

- `packages/astro-mermaid-kit/`: the published package. Unit tests sit beside the code as
  `*.test.ts`. `.astro` and `.css` files ship as source; the rest is compiled by `tsc`.
- `fixtures/`: five sites that depend on the package as `workspace:*`.
  - `satteri-shiki`: Astro's defaults. Also built with `inject: false`, where only its `/assets/`
    page uses the layout with `<MermaidAssets />`.
  - `satteri-ec`: Sätteri with Expressive Code, and an RSS feed for the feed tests.
  - `unified-shiki`: the unified processor with Shiki.
  - `starlight-satteri` and `starlight-unified`: Starlight on each processor, with validation on.
    Their `/starlight-component/` page is `<MermaidDiagram>` in a Starlight page.
  - `shared/`: the Markdown pages, layout and `<MermaidDiagram>` page every fixture builds.
- `tests/build-output/`: Vitest suites that read the fixtures' `dist/`. `fixtures.ts` lists the
  fixtures.
- `tests/e2e/`: Playwright specs, one project per fixture, one for the inject-off build that
  runs only `inject-off.spec.ts`, and one for the built docs site that runs only
  `docs-a11y.spec.ts`: axe on three pages in both themes. Those run in Chromium. Four more
  projects run only `smoke.spec.ts`, in Firefox and WebKit, on satteri-shiki and satteri-ec.
- `scripts/packed-install.mjs`: the packed-install check. `scripts/packed-copy.mjs` packs and installs
  the copy it and `scripts/dev-check.mjs` use; `tests/e2e-dev/` and `playwright.dev.config.ts` are
  the dev-mode checks.

## Commits and releases

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Add changes to the
"Unreleased" section of `CHANGELOG.md`.

Releases are off until the repository variable `NPM_RELEASE_ENABLED` is set to `true` (Settings,
Secrets and variables, Actions, Variables). Create the npm trusted publisher for this repository,
`release.yml` and the environment `npm` on npmjs.com first; without it the publish fails. `npm` is
a GitHub environment (Settings, Environments) that only `main` can deploy to, and the `publish` job
runs in it, so a copy of the workflow on another branch can't publish.

A new trusted publisher expires after 2 days unless a publish through it succeeds. Add it right
before the version bump merges. An expired one can't be renewed: delete it on npmjs.com and create
it again.

To release, bump `version` in `packages/astro-mermaid-kit/package.json` on `main`. When the `ci`
workflow passes on that push, the release workflow publishes the version if it is not on npm yet,
by npm trusted publishing, then tags the tested commit `v<version>`. It runs three jobs:

- `build` (read-only): checks whether the version is on npm, then installs, builds and packs the
  tarball, checks that its `package.json` has no `workspace:` or `catalog:` ranges, and uploads it
  as an artifact.
- `publish`: the only job with `id-token: write`, in the `npm` environment. It checks out nothing and installs nothing: it
  downloads the tarball, checks its SHA-256 and runs `npm publish --ignore-scripts` on it, so no
  dependency or build script runs while it can get a publish token.
- `tag`: tags the commit with `contents: write` and no `id-token`. If only this job fails, re-run
  the failed jobs; the version is not published again.

If `publish` fails with E404 or ENEEDAUTH, the trusted publisher has usually expired or doesn't
match this repository, `release.yml` and the `npm` environment. Re-run the failed jobs with debug logging on to get npm's
verbose log.

## Docs site

`docs-site/` is the documentation at <https://merfolk-astro.jasonworden.com>, a Starlight site built with the
kit. `pnpm docs:dev` serves it locally; `pnpm build && pnpm docs:build` builds it to
`docs-site/dist/`.

Cloudflare Workers Builds deploys it from this repository on each push to `main`, as the Worker
`astro-mermaid-kit-docs`. Its build command is `pnpm build && pnpm docs:build` and its deploy
command is `pnpm exec wrangler deploy`, both run from the repository root with the Node version in
`.nvmrc` and the pnpm version in `packageManager`. [`wrangler.jsonc`](wrangler.jsonc) serves
`docs-site/dist/` as static assets and attaches the custom domains. The second,
`astro-mermaid-kit.merfolkjs.com`, only redirects: a redirect rule in the merfolkjs.com zone's
dashboard (Rules → Redirect Rules) sends it to `astro.merfolkjs.com` with a 301, keeping the path
and query. Workers Builds does not wait for
`ci`; the ruleset on `main`, which requires `ci`, is what keeps a failing change from going live.
Builds of other branches are off, so pull requests get no preview.

The logo, favicons and share card come from [merfolk-js/brand](https://github.com/merfolk-js/brand):
`logo/projects/astro-mermaid-kit-on-*.svg` in `docs-site/src/assets/`, `favicon/*` and the card
from `pnpm og` in `docs-site/public/`. Copy them again when the brand changes.

Search and link-preview tags: `head` in `docs-site/astro.config.ts` links the icons and the share
card, with the card's size and alt text. The home page sets its own `title` in its frontmatter, so it
doesn't read "astro-mermaid-kit | astro-mermaid-kit", and its `description` is the search snippet and
preview text. `docs-site/src/pages/robots.txt.ts` writes `robots.txt`, naming the sitemap, and
`docs-site/src/route-data.ts` (Starlight route middleware) marks the 404 page `noindex, follow`
and drops its canonical link. `tests/build-output/docs-site.test.ts` checks all of these.
