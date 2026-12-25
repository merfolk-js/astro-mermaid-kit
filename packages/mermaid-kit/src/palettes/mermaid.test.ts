import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import { MERMAID_FIGURE, MERMAID_THEMES } from './mermaid.js';
import type { Mode } from './types.js';

// Mermaid writes each theme colour into a drawing as the fallback of a custom property:
// `--_l:var(--mermaid-lineColor,#1f2240)`. Read from a drawing by the installed Mermaid, so a
// release that changes a theme fails here.
async function themeValues(theme: string): Promise<Record<string, string>> {
  const values: Record<string, string> = {};
  for (const source of [
    'flowchart LR\n  A -->|label| B',
    'sequenceDiagram\n  Alice->>Bob: Hello',
  ]) {
    const mermaid = createMermaid();
    mermaid.initialize({ theme: theme as never });
    const { svg } = await mermaid.render('diagram', source);
    for (const [, name, value] of svg.matchAll(/--mermaid-(\w+),(#[0-9a-f]{6})\)/g)) {
      values[name!] = value!;
    }
  }
  return values;
}

describe.each(['light', 'dark'] as Mode[])("the figure's colours in %s mode", (mode) => {
  it("are the Mermaid theme's own background, text and line colours", async () => {
    const theme = await themeValues(MERMAID_THEMES[mode]);
    expect(MERMAID_FIGURE[mode]).toEqual({
      page: theme.background,
      text: theme.primaryTextColor,
      line: theme.lineColor,
    });
  });
});

// tests/e2e/own-look.spec.ts looks for these in a browser, to tell that a site with
// `palette: 'mermaid'` is drawn in these two themes. A theme gives a node's outline as
// `nodeBorder`, or leaves it to `primaryBorderColor`.
it.each([
  ['default', { fill: '#f0f1fe', outline: '#6a6fdc' }],
  ['dark', { fill: '#23254a', outline: '#8a8ff5' }],
])(
  "the %s theme's node fill and outline are the ones the browser tests expect",
  async (theme, node) => {
    const values = await themeValues(theme);
    expect({
      fill: values.mainBkg,
      outline: values.nodeBorder ?? values.primaryBorderColor,
    }).toEqual(node);
  },
);

it('draws light mode with the default theme and dark mode with the dark theme', () => {
  expect(MERMAID_THEMES).toEqual({ light: 'default', dark: 'dark' });
});
