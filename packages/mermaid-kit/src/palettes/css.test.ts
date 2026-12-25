import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { paletteCss } from './css.js';
import { MERMAID_FIGURE } from './mermaid.js';
import { roseTeal } from './rose-teal.js';

const { light: LIGHT_PALETTE, dark: DARK_PALETTE } = roseTeal;
const css = paletteCss(roseTeal, "html[data-theme='dark']");
const [, light = '', dark = ''] =
  /^:root\{(.*)\}html\[data-theme='dark'\]\{(.*)\}$/.exec(css) ?? [];

describe('paletteCss', () => {
  it('sets the light palette on :root and the dark one under data-theme', () => {
    expect(light).toContain(`--mermaid-accent:${LIGHT_PALETTE.accent};`);
    expect(dark).toContain(`--mermaid-accent:${DARK_PALETTE.accent};`);
  });

  it('names camelCase roles in kebab case', () => {
    expect(light).toContain(`--mermaid-edge-label:${LIGHT_PALETTE.edgeLabel};`);
    expect(dark).toContain(`--mermaid-critical-border:${DARK_PALETTE.criticalBorder};`);
  });

  it('numbers the series hues from 0', () => {
    LIGHT_PALETTE.series.forEach((colour, i) => {
      expect(light).toContain(`--mermaid-series-${i}:${colour};`);
    });
  });

  it('writes one variable per colour in each mode', () => {
    const count = Object.keys(LIGHT_PALETTE).length - 1 + LIGHT_PALETTE.series.length;
    expect(light.match(/--mermaid-/g)).toHaveLength(count);
    expect(dark.match(/--mermaid-/g)).toHaveLength(count);
  });

  it('accepts another dark-mode selector', () => {
    expect(paletteCss(roseTeal, '.dark')).toContain('}.dark{');
  });
});

describe("paletteCss with Mermaid's own look", () => {
  const stock = paletteCss('mermaid', 'html.dark');
  const [, lightVars = '', darkVars = ''] = /^:root\{(.*)\}html\.dark\{(.*)\}$/.exec(stock) ?? [];

  it("writes only the three colours the figure's styles read, from Mermaid's themes", () => {
    expect(lightVars).toBe(
      `--mermaid-page:${MERMAID_FIGURE.light.page};--mermaid-text:${MERMAID_FIGURE.light.text};` +
        `--mermaid-line:${MERMAID_FIGURE.light.line};`,
    );
    expect(darkVars).toBe(
      `--mermaid-page:${MERMAID_FIGURE.dark.page};--mermaid-text:${MERMAID_FIGURE.dark.text};` +
        `--mermaid-line:${MERMAID_FIGURE.dark.line};`,
    );
  });

  it('writes every custom property the stylesheet reads from the palette, but the subgraph title', () => {
    const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    const read = new Set(
      [...styles.matchAll(/var\((--mermaid-[a-z-]+)/g)]
        .map(([, name]) => name!)
        // Set in the stylesheet itself, or on one figure.
        .filter((name) => !/^--mermaid-(lightbox-|width$)/.test(name)),
    );
    // Read by a rule that skips a diagram drawn with Mermaid's own look.
    read.delete('--mermaid-cluster-title');
    const written = [...lightVars.matchAll(/(--mermaid-[a-z-]+):/g)].map(([, name]) => name);
    expect([...read].sort()).toEqual([...written].sort());
  });
});
