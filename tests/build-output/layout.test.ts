import { describe, expect, it } from 'vitest';
import { FIXTURES, page, parse } from './fixtures.js';

/** What a figure or caption carries for its width and side. */
const layout = (element: Element) => ({
  style: element.getAttribute('style'),
  align: element.getAttribute('data-align'),
});

const EXPECTED = [
  { style: '--mermaid-width:240px', align: 'left' },
  { style: '--mermaid-width:20rem', align: 'center' },
  { style: null, align: 'right' },
];

describe.each(FIXTURES)('width and alignment on $name', (fixture) => {
  const doc = parse(page(fixture, 'layout'));

  it.each(['markdown', 'component'])('puts them on the figure and its caption (%s)', (id) => {
    const figures = [...doc.querySelectorAll(`#${id} div.mermaid-figure`)];
    expect(figures.map(layout)).toEqual(EXPECTED);
    expect(figures.map((figure) => layout(figure.nextElementSibling!))).toEqual(EXPECTED);
    for (const figure of figures) {
      expect(figure.nextElementSibling!.matches('p.mermaid-caption')).toBe(true);
    }
  });

  it('keeps the written caption of a fence that sets a width too', () => {
    const caption = doc.querySelectorAll('#markdown p.mermaid-caption')[1]!;
    expect(caption.textContent).toBe('A Mermaid flowchart: Twenty rem at most');
  });

  it('leaves a diagram without either as it was', () => {
    const figure = parse(page(fixture, 'flowchart')).querySelector('div.mermaid-figure')!;
    expect(layout(figure)).toEqual({ style: null, align: null });
    expect(layout(figure.nextElementSibling!)).toEqual({ style: null, align: null });
  });
});
