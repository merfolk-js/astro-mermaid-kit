import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURES, INJECT_OFF, page, pageScripts, parse } from './fixtures.js';
import type { Doc } from './fixtures.js';
import { fixtureIconPacks, KIT_ICON_COLOUR } from '../../fixtures/shared/icon-packs.js';

const fixture = INJECT_OFF.fixture;
const variant = join(fixture.dir, INJECT_OFF.outDir);
const dist = join(fixture.dir, 'dist');

/** A file in a build output folder, by the root-relative URL a page uses for it. */
const read = (outDir: string, url: string) => readFileSync(join(outDir, url), 'utf8');

/** Every stylesheet the page uses: inline `<style>` and linked files. */
function pageCss(outDir: string, doc: Doc): string {
  const inline = [...doc.querySelectorAll('style')].map((style) => style.textContent ?? '');
  const linked = [...doc.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
    read(outDir, link.getAttribute('href')!),
  );
  return [...inline, ...linked].join('\n');
}

/** Only the kit's browser runtime logs with this prefix. */
const isKitRuntime = (code: string) => code.includes('[mermaid-kit]');
const KIT_RULE = 'pre.mermaid';
const PALETTE = '--mermaid-accent';

describe(`inject: false on ${INJECT_OFF.name}`, () => {
  it('was built by pnpm build:fixtures', () => {
    expect(existsSync(join(variant, 'assets', 'index.html'))).toBe(true);
  });

  describe.each(['flowchart', 'plain'])('/%s/, whose layout has no <MermaidAssets />', (route) => {
    const doc = () => parse(page(fixture, route, variant));

    it('has no kit stylesheet rule and no palette variables', () => {
      const css = pageCss(variant, doc());
      expect(css).not.toContain(KIT_RULE);
      expect(css).not.toContain('.mermaid-caption');
      expect(css).not.toContain('--mermaid-');
    });

    it('loads no kit script', () => {
      expect(pageScripts(variant, doc()).filter(isKitRuntime)).toEqual([]);
      expect(doc().querySelector('[data-astro-mermaid-kit-config]')).toBeNull();
    });

    it('carries no icon pack, inline or by URL', () => {
      const all = page(fixture, route, variant) + pageScripts(variant, doc()).join('\n');
      expect(all).not.toContain(KIT_ICON_COLOUR);
      expect(all).not.toContain('kitremote.json');
    });
  });

  it('still builds the figure markup on a page without the assets', () => {
    expect(
      parse(page(fixture, 'flowchart', variant)).querySelector('.mermaid-figure'),
    ).not.toBeNull();
  });

  describe('/assets/, whose layout has <MermaidAssets /> twice and imports the stylesheet', () => {
    const doc = () => parse(page(fixture, 'assets', variant));

    it('has the kit stylesheet and the palette variables', () => {
      const css = pageCss(variant, doc());
      expect(css).toContain(KIT_RULE);
      expect(css).toContain('.mermaid-caption');
      expect(css).toContain(PALETTE);
      expect(css).toContain("html[data-theme='dark']{--mermaid-");
    });

    it('writes the palette variables inline, in the head', () => {
      const styles = doc().head.querySelectorAll('style[data-astro-mermaid-kit-palette]');
      expect(styles.length).toBeGreaterThan(0);
      expect(styles[0]!.textContent).toMatch(/^:root\{--mermaid-page:#[0-9a-f]{6};/);
    });

    it('loads the kit runtime from one script, with its config', () => {
      const runtimes = pageScripts(variant, doc()).filter(isKitRuntime);
      expect(runtimes.length).toBeGreaterThan(0);
      const entries = [...doc().querySelectorAll('script[type="module"][src]')].filter((script) =>
        script.getAttribute('src')!.includes('MermaidRuntime'),
      );
      expect(entries).toHaveLength(1);
      const config = JSON.parse(
        doc().querySelector('script[data-astro-mermaid-kit-config]')!.textContent!,
      );
      expect(config.darkSelector).toBe("html[data-theme='dark']");
      expect(config.light.theme).toBe('base');
      expect(config.dark.themeVariables.darkMode).toBe(true);
    });

    it('gives the runtime the icon packs, as data', () => {
      const config = JSON.parse(
        doc().querySelector('script[data-astro-mermaid-kit-config]')!.textContent!,
      );
      expect(config.iconPacks).toEqual(fixtureIconPacks());
    });

    it('does not load Mermaid or the lightbox with the page', () => {
      const code = pageScripts(variant, doc()).join('\n');
      expect(code).not.toMatch(/mermaidAPI|enhanceMermaid\s*\(/);
    });

    it('has the diagram markup', () => {
      const figure = doc().querySelector('.mermaid-figure')!;
      expect(figure.querySelector('pre.mermaid')!.getAttribute('data-diagram')).toContain(
        'flowchart LR',
      );
      expect(figure.querySelector('.mermaid-enlarge')).not.toBeNull();
      expect(figure.nextElementSibling?.matches('p.mermaid-caption')).toBe(true);
    });
  });
});

describe(`<MermaidAssets /> with injection on, on ${FIXTURES[0]!.name}`, () => {
  const doc = () => parse(page(fixture, 'assets', dist));

  it('emits nothing: no inline palette, no second runtime', () => {
    expect(doc().querySelector('style[data-astro-mermaid-kit-palette]')).toBeNull();
    expect(doc().querySelector('[data-astro-mermaid-kit-config]')).toBeNull();
    expect(
      [...doc().querySelectorAll('script[src]')].filter((s) =>
        s.getAttribute('src')!.includes('MermaidRuntime'),
      ),
    ).toEqual([]);
  });

  it('leaves the page with the injected assets', () => {
    expect(pageCss(dist, doc())).toContain(PALETTE);
    expect(pageScripts(dist, doc()).filter(isKitRuntime).length).toBeGreaterThan(0);
  });
});
