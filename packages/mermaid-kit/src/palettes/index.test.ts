import { describe, expect, expectTypeOf, it } from 'vitest';

import * as palettes from './index.js';
import { PRESETS, checkPalette, contrast, neutral, resolvePalette, roseTeal } from './index.js';
import { themeVariables } from './theme-variables.js';
import type { MermaidKitOptions } from '../options.js';
import type { PaletteOption } from './types.js';

describe.each(Object.entries(PRESETS))('%s', (_name, pair) => {
  it.each(['light', 'dark'] as const)('%s uses six-digit hex colours throughout', (mode) => {
    for (const [role, value] of Object.entries(pair[mode])) {
      for (const colour of [value].flat()) expect(colour, role).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(['light', 'dark'] as const)('%s has eight different series colours', (mode) => {
    expect(pair[mode].series).toHaveLength(8);
    expect(new Set(pair[mode].series).size).toBe(8);
  });

  it.each(['light', 'dark'] as const)('%s passes every contrast check', (mode) => {
    expect(checkPalette(pair[mode])).toEqual([]);
  });

  // The number in a flowchart step badge (`flowchart.stepNumbers`): the stylesheet paints it in
  // the page colour, and Mermaid fills the badge with the line colour.
  it.each(['light', 'dark'] as const)('%s keeps a step badge number readable', (mode) => {
    expect(contrast(pair[mode].page, pair[mode].line)).toBeGreaterThanOrEqual(4.5);
  });
});

it('keeps rose-teal dark surfaces dark, under the light text', () => {
  const { node, done, critical, note, rowOdd, rowEven, band, bandAlt } = roseTeal.dark;
  for (const colour of [node, done, critical, note, rowOdd, rowEven, band, bandAlt]) {
    expect(colour).toMatch(/^#[1-4][0-9a-f]{5}$/);
  }
});

it('reports failing checks with their ratios', () => {
  const failures = checkPalette({ ...neutral.light, text: '#f0f0f0' });
  expect(failures.length).toBeGreaterThan(0);
  expect(failures[0]).toMatchObject({ check: 'text on page', needed: 4.5 });
  expect(failures[0]?.ratio).toBeLessThan(4.5);
});

it('resolves presets and overrides', () => {
  expect(resolvePalette()).toEqual(neutral);
  expect(resolvePalette('rose-teal')).toEqual(roseTeal);
  const p = resolvePalette({ preset: 'rose-teal', dark: { page: '#000000' } });
  expect(p.dark.page).toBe('#000000');
  expect(p.dark.text).toBe(roseTeal.dark.text);
  expect(p.light).toEqual(roseTeal.light);
});

it('does not let a resolved palette change the preset', () => {
  (resolvePalette('neutral').light.series as string[]).push('#000000');
  expect(neutral.light.series).toHaveLength(8);
});

it('rejects bad palettes', () => {
  expect(() => resolvePalette({ light: { text: 'oklch(50% 0 0)' } })).toThrow(/palette/);
  expect(() => resolvePalette({ light: { series: ['#111111'] } })).toThrow(/eight/);
  expect(() => resolvePalette('nope' as never)).toThrow(/palette/);
  expect(() => resolvePalette({ preset: 'nope' as never })).toThrow(/palette/);
});

it("has no pair for 'mermaid', which is Mermaid's own themes and not a preset", () => {
  expect(Object.keys(PRESETS)).toEqual(['neutral', 'rose-teal']);
  expect(() => resolvePalette('mermaid' as never)).toThrow(
    /^astro-mermaid-kit: palette 'mermaid' means Mermaid's own themes/,
  );
  expect(() => resolvePalette({ preset: 'mermaid' as never })).toThrow(
    /preset "mermaid" is not a preset: write palette: 'mermaid'/,
  );
  // With overrides too: the themes take none.
  expect(() =>
    resolvePalette({ preset: 'mermaid' as never, light: { accent: '#123456' } }),
  ).toThrow(/take no per-role overrides/);
});

it("takes every palette option in its type, so a site's own option can be passed as it is", () => {
  // `resolvePalette(options.palette)` with a `MermaidKitOptions`, or with what `definePalette()`
  // returns: both are a `PaletteOption`, and neither compiled while the parameter left 'mermaid'
  // out of its type.
  expectTypeOf(resolvePalette).parameter(0).toEqualTypeOf<PaletteOption | undefined>();
  const defined: PaletteOption = palettes.definePalette({ preset: 'rose-teal' });
  expect(resolvePalette(defined)).toEqual(roseTeal);
  const site: MermaidKitOptions = { palette: 'neutral' };
  expect(resolvePalette(site.palette)).toEqual(neutral);
  const stock: PaletteOption = 'mermaid';
  expect(() => resolvePalette(stock)).toThrow(/'mermaid' means Mermaid's own themes/);
});

it("types 'mermaid' as a palette option", () => {
  expect(palettes.definePalette('mermaid')).toBe('mermaid');
});

it('prefixes errors with the package name', () => {
  expect(() => resolvePalette({ dark: { line: 'red' } })).toThrow(/^astro-mermaid-kit: palette/);
});

it('exports themeVariables, the theme variables the kit gives Mermaid', () => {
  expect(palettes.themeVariables).toBe(themeVariables);
  expect(palettes.themeVariables(roseTeal.dark, 'dark')).toMatchObject({
    darkMode: true,
    primaryColor: roseTeal.dark.node,
  });
});
