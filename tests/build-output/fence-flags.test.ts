import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURES, OWN_LOOK, figureHtml, page, pageScripts, parse } from './fixtures.js';
import type { Doc } from './fixtures.js';

// /fence-flags/ (fixtures/shared/pages/fence-flags.md): three `mermaid` fences with `code` after
// the language, one with `diagram`, and one with neither. Every Astro fixture builds it: both
// processors, with Shiki and with Expressive Code, and with validation on and off.

const AS_CODE = [
  'flowchart LR\n  Shown --> AsCode',
  'flowchart LR\n  Titled --> AsCode',
  'flowchart LR\n  Unfinished -->',
];
const MARKED = 'flowchart LR\n  subgraph Group\n    Marked --> Drawn\n  end';
const BARE = 'flowchart LR\n  Bare --> Fence';

const drawn = (doc: Doc) =>
  [...doc.querySelectorAll('div.mermaid-figure > pre.mermaid')].map((pre) => pre.textContent);

/** The code blocks that are not part of a figure. */
const codeBlocks = (doc: Doc) =>
  [...doc.querySelectorAll('pre:not(.mermaid)')].filter((pre) => !pre.closest('.mermaid-figure'));

/** A code block's text, with its lines joined again: Expressive Code puts each in a `<div>`. */
const textOf = (pre: Element) => {
  const lines = [...pre.querySelectorAll('.ec-line')];
  return lines.length ? lines.map((line) => line.textContent).join('\n') : pre.textContent;
};

describe.each(FIXTURES)('fences with code or diagram on $name', (fixture) => {
  const doc = parse(page(fixture, 'fence-flags'));

  it('draws the fence with diagram and the fence with neither, and no other', () => {
    expect(drawn(doc)).toEqual([MARKED, BARE]);
  });

  it('leaves each fence with code a code block, highlighted as Mermaid', () => {
    const blocks = codeBlocks(doc);
    expect(blocks.map(textOf)).toEqual(AS_CODE);
    for (const block of blocks) {
      expect(block.getAttribute('data-language')).toBe('mermaid');
      const colours = new Set(
        [...block.querySelectorAll('span[style]')].map((span) => span.getAttribute('style')),
      );
      expect(colours.size).toBeGreaterThan(1);
    }
  });

  it('gives a fence left as code no figure, button, source view or caption', () => {
    expect(doc.querySelectorAll('.mermaid-figure')).toHaveLength(2);
    expect(doc.querySelectorAll('.mermaid-enlarge')).toHaveLength(2);
    expect(doc.querySelectorAll('.mermaid-source')).toHaveLength(2);
    expect(doc.querySelectorAll('p.mermaid-caption')).toHaveLength(2);
  });

  it('keeps the settings of the fence with diagram, and builds its usual figure', () => {
    const html = figureHtml(doc.body);
    expect(html).toContain('aria-label="Enlarge flowchart"');
    expect(doc.querySelector('p.mermaid-caption')!.textContent).toBe(
      'A Mermaid flowchart: Marked fence',
    );
  });

  if (fixture.highlighter === 'expressive-code') {
    it('hands the rest of the line to Expressive Code, which shows the title', () => {
      const titles = codeBlocks(doc).map(
        (block) => block.closest('.expressive-code')?.querySelector('.title')?.textContent,
      );
      expect(titles).toEqual([undefined, 'flow.mmd', undefined]);
    });
  }
});

// The same page and the others, built with `fences: 'marked'` and `palette: 'mermaid'`.
describe(`fences: 'marked' on ${OWN_LOOK.name}`, () => {
  const fixture = OWN_LOOK.fixture;
  const outDir = join(fixture.dir, OWN_LOOK.outDir);
  const built = (route: string) => parse(page(fixture, route, outDir));

  it('was built by pnpm build:fixtures', () => {
    expect(existsSync(join(outDir, 'fence-flags', 'index.html'))).toBe(true);
  });

  it('draws only the fence with diagram', () => {
    const doc = built('fence-flags');
    expect(drawn(doc)).toEqual([MARKED]);
    expect(codeBlocks(doc).map(textOf)).toEqual([...AS_CODE, BARE]);
    expect(doc.querySelector('p.mermaid-caption')!.textContent).toBe(
      'A Mermaid flowchart: Marked fence',
    );
  });

  it('leaves a page of plain mermaid fences with highlighted code blocks and no figure', () => {
    for (const route of ['flowchart', 'sequence-diagram', 'nested']) {
      const doc = built(route);
      expect(doc.querySelector('.mermaid-figure, pre.mermaid, .mermaid-caption')).toBeNull();
      const blocks = codeBlocks(doc);
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) expect(block.getAttribute('data-language')).toBe('mermaid');
    }
  });

  it('leaves a fence in another language from langs a code block too', () => {
    const doc = built('langs');
    expect(doc.querySelector('.mermaid-figure')).toBeNull();
    expect(codeBlocks(doc).map((block) => block.getAttribute('data-language'))).toEqual([
      'mmd',
      'text',
    ]);
  });

  it('still draws <MermaidDiagram>, which is not a fence', () => {
    const doc = built('component');
    expect(doc.querySelectorAll('#flowchart div.mermaid-figure > pre.mermaid')).toHaveLength(1);
  });
});

describe(`palette: 'mermaid' on ${OWN_LOOK.name}`, () => {
  const fixture = OWN_LOOK.fixture;
  const outDir = join(fixture.dir, OWN_LOOK.outDir);
  const doc = () => parse(page(fixture, 'fence-flags', outDir));
  const css = () =>
    [...doc().querySelectorAll('link[rel="stylesheet"]')]
      .map((link) => readFileSync(join(outDir, link.getAttribute('href')!), 'utf8'))
      .join('\n');

  it("gives Mermaid its default theme in light mode and its dark theme in dark mode, with no theme variables, font or sizes of the kit's", () => {
    const scripts = pageScripts(outDir, doc()).join('\n');
    expect(scripts).toMatch(/light:\{[^{}]*theme:[`'"]default[`'"]\}/);
    expect(scripts).toMatch(/dark:\{[^{}]*theme:[`'"]dark[`'"]\}/);
    expect(scripts).toMatch(/palette:[`'"]mermaid[`'"]/);
    expect(scripts).not.toContain('themeVariables:{');
    expect(scripts).not.toContain('wrappingWidth');
  });

  it("writes the figure's three colours for each mode, and no other palette variable", () => {
    const variables = new Set(css().match(/--mermaid-[a-z-]+(?=:)/g));
    expect([...variables].filter((name) => !name.startsWith('--mermaid-lightbox-')).sort()).toEqual(
      ['--mermaid-line', '--mermaid-page', '--mermaid-text'],
    );
    expect(css()).toMatch(/:root\{--mermaid-page:#fff(fff)?;/);
    expect(css()).toMatch(/html\[data-theme=['"]?dark['"]?\]\{--mermaid-page:#13141f;/);
  });

  it("builds the other build's figure for the fence it draws", () => {
    const own = doc().querySelector('div.mermaid-figure')!;
    const usual = parse(page(fixture, 'fence-flags')).querySelector('div.mermaid-figure')!;
    expect(own.outerHTML).toBe(usual.outerHTML);
  });
});
