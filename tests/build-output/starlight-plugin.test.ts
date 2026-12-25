import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { astroBuild } from './build.js';
import { asset, CONTENT_ROUTES, FIXTURES, page, pageScripts, parse } from './fixtures.js';

// The Starlight plugin, `@merfolk-js/starlight-mermaid`, on both Markdown processors. Its two
// fixtures also run every suite that goes through FIXTURES (figures, source views, captions,
// icons, validation). Here: what only a site set up by the plugin has.

const PLUGIN = FIXTURES.filter((fixture) => fixture.name.startsWith('starlight-plugin-'));

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-plugin-'));

/**
 * Each fixture's builds: the plugin alone, with `mermaidKit()` listed too, and with Expressive Code
 * turned off. The first is built here again, as a build from Vitest differs from the fixture's own.
 */
const BUILDS = {
  alone: {},
  first: { MERMAID_KIT_BOTH: 'first' },
  last: { MERMAID_KIT_BOTH: 'last' },
  'ec-off': { MERMAID_KIT_STARLIGHT_EC: 'false' },
} as const;
type Build = keyof typeof BUILDS;
const outDir = (fixture: string, build: Build) => join(root, fixture, build);
const logs = new Map<string, string>();

beforeAll(async () => {
  await Promise.all(
    PLUGIN.flatMap((fixture) =>
      (Object.keys(BUILDS) as Build[]).map(async (build) => {
        const { stdout, stderr } = await astroBuild({
          cwd: fixture.dir,
          env: {
            ...process.env,
            ...BUILDS[build],
            MERMAID_KIT_OUT: outDir(fixture.name, build),
            MERMAID_KIT_CACHE: join(root, fixture.name, `${build}-cache`),
          },
          maxBuffer: 64 * 1024 * 1024,
        });
        logs.set(`${fixture.name}:${build}`, stdout + stderr);
      }),
    ),
  );
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

it('has a fixture on each Markdown processor', () => {
  expect(PLUGIN.map(({ name }) => name)).toEqual([
    'starlight-plugin-satteri',
    'starlight-plugin-unified',
  ]);
});

describe.each(PLUGIN)("the site's own Expressive Code settings on $name", (fixture) => {
  const doc = parse(page(fixture, 'code-settings'));
  /** How many colours a code block has: one means its language was not highlighted. */
  const colours = (lang: string) => {
    const spans = [...doc.querySelectorAll(`pre[data-language="${lang}"] span[style]`)];
    return new Set(spans.map((span) => span.getAttribute('style'))).size;
  };

  it('keeps a language from shiki.langs, or from markdown.shikiConfig.langs', () => {
    expect(colours('tides')).toBeGreaterThan(1);
  });

  it('keeps an alias from shiki.langAlias', () => {
    expect(colours('reef')).toBeGreaterThan(1);
  });

  it('keeps settings outside shiki', () => {
    const css = [...doc.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
      link.getAttribute('href'),
    );
    expect(css.length).toBeGreaterThan(0);
    const inline = [...doc.querySelectorAll('style')].map((style) => style.textContent).join('');
    const linked = css.map((href) => asset(fixture, href!)).join('');
    expect(inline + linked).toContain('--ec-brdRad:7px');
  });

  it('highlights a mermaid fence inside a Markdown code block', () => {
    const block = doc.querySelector('pre[data-language="md"]')!;
    const line = [...block.querySelectorAll('.ec-line')].find((el) =>
      el.textContent.includes('flowchart LR'),
    )!;
    expect(line.querySelectorAll('span[style]').length).toBeGreaterThan(1);
  });
});

describe.each(PLUGIN)('the plugin and mermaidKit() on $name', (fixture) => {
  describe.each(['first', 'last'] as const)('with mermaidKit() listed %s', (build) => {
    it.each([...CONTENT_ROUTES, 'component', 'mdx-page', 'starlight-component'])(
      'builds the same %s page as the plugin alone',
      (route) => {
        const alone = page(fixture, route, outDir(fixture.name, 'alone'));
        expect(page(fixture, route, outDir(fixture.name, build))).toBe(alone);
      },
    );

    it('starts the browser runtime once', () => {
      const out = outDir(fixture.name, build);
      const scripts = pageScripts(out, parse(page(fixture, 'flowchart', out)));
      expect(scripts.join('\n').split("html[data-theme='dark']")).toHaveLength(2);
    });

    it('says once that the second one is ignored', () => {
      const log = logs.get(`${fixture.name}:${build}`)!;
      expect(log.split('mermaidKit() is on this site twice')).toHaveLength(2);
    });

    it('logs one warning per broken diagram', () => {
      const log = logs.get(`${fixture.name}:${build}`)!;
      expect(log.split('invalid mermaid diagram')).toHaveLength(3);
    });
  });
});

describe.each(PLUGIN)('the plugin with expressiveCode: false on $name', (fixture) => {
  const read = (route: string) => parse(page(fixture, route, outDir(fixture.name, 'ec-off')));

  it('leaves Expressive Code off', () => {
    expect(read('flowchart').querySelector('.expressive-code')).toBeNull();
    expect(read('plain').querySelector('.expressive-code')).toBeNull();
  });

  it('still draws figures, with the source highlighted by Shiki', () => {
    const doc = read('flowchart');
    expect(doc.querySelectorAll('div.mermaid-figure > pre.mermaid')).toHaveLength(1);
    const source = doc.querySelector('.mermaid-source > pre.astro-code[data-language="mermaid"]');
    expect(source?.querySelector('span[style]')).not.toBeNull();
  });
});
