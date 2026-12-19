import { describe, expect, it } from 'vitest';
import {
  asset,
  CONTENT_ROUTES,
  DIAGRAM_ROUTES,
  FIXTURES,
  page,
  parse,
  sourceOf,
} from './fixtures.js';
import type { Doc, Fixture } from './fixtures.js';

/** Every script the page runs: inline ones and the module files it links. */
function pageScripts(fixture: Fixture, doc: Doc): string {
  return [...doc.querySelectorAll('script')]
    .map((script) => {
      const src = script.getAttribute('src');
      return src ? asset(fixture, src) : (script.textContent ?? '');
    })
    .join('\n');
}

/** Every stylesheet the page uses: inline `<style>` and linked files. */
function pageCss(fixture: Fixture, doc: Doc): string {
  const inline = [...doc.querySelectorAll('style')].map((style) => style.textContent ?? '');
  const linked = [...doc.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
    asset(fixture, link.getAttribute('href')!),
  );
  return [...inline, ...linked].join('\n');
}

describe.each(FIXTURES)('the figure on $name', (fixture) => {
  it('has the shared content pages to check', () => {
    // Guards the route lists below: an empty list would make them pass without checking.
    expect(DIAGRAM_ROUTES.length).toBeGreaterThan(25);
    expect(CONTENT_ROUTES).toEqual(expect.arrayContaining(['broken', 'nested', 'plain']));
  });

  it.each(DIAGRAM_ROUTES)('has the full markup on %s', (route) => {
    const doc = parse(page(fixture, route));
    const figures = doc.querySelectorAll('div.mermaid-figure');
    expect(figures).toHaveLength(1);
    const figure = figures[0]!;

    const pre = figure.querySelector(':scope > pre.mermaid');
    expect(pre).not.toBeNull();
    expect(pre!.classList.contains('astro-code')).toBe(false);
    expect(figure.querySelector(':scope > button.mermaid-enlarge')).not.toBeNull();
    const source = figure.querySelector(':scope > div.mermaid-source');
    expect(source?.hasAttribute('hidden')).toBe(true);

    const caption = figure.nextElementSibling;
    expect(caption?.matches('p.mermaid-caption')).toBe(true);
    // A known type: its own syntax page, not the generic "A diagram" caption.
    expect(caption!.querySelector('a')!.getAttribute('href')).toMatch(
      /^https:\/\/mermaid\.js\.org\/syntax\/\w+\.html$/,
    );
    for (const link of caption!.querySelectorAll('a')) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noreferrer noopener');
    }

    expect(figure.classList.contains('not-content')).toBe(fixture.starlight);
    expect(caption!.classList.contains('not-content')).toBe(fixture.starlight);
  });

  it.each(DIAGRAM_ROUTES)('keeps the source of %s byte for byte', (route) => {
    const pre = parse(page(fixture, route)).querySelector('pre.mermaid')!;
    const source = sourceOf(route);
    expect(pre.textContent).toBe(source);
    expect(pre.getAttribute('data-diagram')).toBe(source);
  });

  it('keeps mindmap indentation and HTML in the source as text', () => {
    // Spelled out, so the check does not rest on the shared files alone.
    const mindmap = parse(page(fixture, 'mindmap-indent')).querySelector('pre.mermaid')!;
    expect(mindmap.textContent).toContain('\n    Build\n      Fixtures\n        Five sites\n');

    const doc = parse(page(fixture, 'html-in-source'));
    // Smartypants ran on the page, and left the diagram's quotes and dashes alone.
    expect(doc.body.textContent).toContain('The “quotes”');
    const html = doc.querySelector('pre.mermaid')!;
    expect(html.children).toHaveLength(0);
    expect(html.textContent).toContain('A["<b>x</b> & </pre>"]');
    expect(html.textContent).toContain(`C['single' <script>x = 1</script>]`);
    expect(html.getAttribute('data-diagram')).toContain('"say #quot;hi#quot; & <i>bye</i>"');
  });

  it('turns a fence in a list item and one in a blockquote into figures', () => {
    const doc = parse(page(fixture, 'nested'));
    const figures = [...doc.querySelectorAll('div.mermaid-figure')];
    expect(figures).toHaveLength(2);
    expect(figures[0]!.closest('li')).not.toBeNull();
    expect(figures[1]!.closest('blockquote')).not.toBeNull();
    expect(figures.map((figure) => figure.querySelector('pre.mermaid')!.textContent)).toEqual([
      'flowchart LR\n  A --> B',
      'sequenceDiagram\n  Alice->>Bob: Hi',
    ]);
  });

  it('leaves a page with no diagram alone', () => {
    const doc = parse(page(fixture, 'plain'));
    expect(doc.querySelector('.mermaid-figure')).toBeNull();
    expect(doc.querySelector('pre.mermaid')).toBeNull();
  });

  it('puts the stylesheet and the palette variables in the page', () => {
    const css = pageCss(fixture, parse(page(fixture, 'flowchart')));
    expect(css).toContain('.mermaid-caption');
    expect(css).toContain('--mermaid-accent');
  });

  it('loads the browser runtime with its config inlined', () => {
    const scripts = pageScripts(fixture, parse(page(fixture, 'flowchart')));
    expect(scripts).toContain("html[data-theme='dark']");
    expect(scripts).toContain('wrappingWidth');
  });
});
