// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss, { type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';
import { PALETTE_ATTRIBUTE } from './client/render.js';

// With `palette: 'mermaid'` the look is Mermaid's own. The runtime marks each diagram and its
// drawing (src/client/render.ts), and the stylesheet's rules for the inside of a drawing skip a
// marked one. These tests match those rules against a page.
const rules: Rule[] = [];
postcss
  .parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8'))
  .walkRules((rule) => {
    rules.push(rule);
  });

/** The rules that reach an `<svg>` or something inside one. */
const DRAWING = /\bsvg\b|cluster-label|messageText|edge-step-badge/;
const inDrawing = rules.filter((rule) => DRAWING.test(rule.selector));
/** The one of them that is about the figure and not the look: it places the drawing in its box. */
const PLACES = 'pre.mermaid svg';
const look = inDrawing.filter(
  (rule) => rule.selector !== PLACES && !rule.selector.includes('[data-align='),
);

const DRAWN = `<svg>
  <g class="cluster"><text class="cluster-label">Group</text></g>
  <g class="cluster-label"><text>Column</text></g>
  <text class="messageText">Hello</text>
  <g class="edge-step-badge"><text>1</text></g>
</svg>`;

function page(marked: boolean): Document {
  document.body.innerHTML =
    `<div class="mermaid-figure"><pre class="mermaid">${DRAWN}</pre></div>` +
    `<dialog class="mermaid-lightbox"><div class="mermaid-lightbox-inner">${DRAWN}</div></dialog>`;
  if (marked) {
    // What the runtime does: the <pre> before drawing, each drawing after. The lightbox's copy
    // is a clone of the drawing, so it carries the attribute too.
    document.querySelector('pre.mermaid')!.setAttribute(PALETTE_ATTRIBUTE, 'mermaid');
    for (const svg of document.querySelectorAll('svg'))
      svg.setAttribute(PALETTE_ATTRIBUTE, 'mermaid');
  }
  return document;
}

describe('the rules for the inside of a drawing', () => {
  it('are the four of the look: label weight, subgraph titles, message halos and step badges', () => {
    expect(look.map((rule) => rule.nodes.map((node) => node.toString().split(':')[0]))).toEqual([
      ['font-weight'],
      ['font-weight', 'text-transform', 'letter-spacing', 'font-size', 'fill'],
      ['paint-order', 'stroke', 'stroke-width', 'stroke-linejoin'],
      ['--_bg'],
    ]);
  });

  it.each(look.map((rule) => [rule.selector.replace(/\s+/g, ' '), rule] as const))(
    "%s styles a drawing in the kit's palette, on the page and in the lightbox",
    (_selector, rule) => {
      const found = [...page(false).querySelectorAll(rule.selector)];
      expect(found.length).toBeGreaterThan(0);
      expect(found.some((el) => el.closest('pre.mermaid'))).toBe(true);
      expect(found.some((el) => el.closest('.mermaid-lightbox-inner'))).toBe(true);
    },
  );

  it.each(look.map((rule) => [rule.selector.replace(/\s+/g, ' '), rule] as const))(
    "%s leaves a drawing with Mermaid's own look alone",
    (_selector, rule) => {
      expect([...page(true).querySelectorAll(rule.selector)]).toEqual([]);
    },
  );

  // The rules also skip an <svg> inside a marked drawing, such as an icon. happy-dom cannot match
  // the `:not()` that says so, so tests/e2e/own-look.spec.ts checks it in a browser.

  it('skip a diagram marked before it is drawn, so its drawing never shows with them', () => {
    const doc = page(true);
    for (const svg of doc.querySelectorAll('pre.mermaid svg'))
      svg.removeAttribute(PALETTE_ATTRIBUTE);
    for (const rule of look) {
      const found = [...doc.querySelectorAll(rule.selector)];
      expect(found.filter((el) => el.closest('pre.mermaid'))).toEqual([]);
    }
  });

  it('still place a marked drawing in its box', () => {
    expect(page(true).querySelectorAll(PLACES)).toHaveLength(1);
  });
});
