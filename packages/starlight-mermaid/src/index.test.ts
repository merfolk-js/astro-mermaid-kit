import type { AstroIntegration } from 'astro';
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/astro-mermaid-kit/grammar';
import * as kitMermaidConfig from '@merfolk-js/astro-mermaid-kit/mermaid-config';
import * as kitPalettes from '@merfolk-js/astro-mermaid-kit/palettes';
import { describe, expect, it, vi } from 'vitest';
import defaultExport, { starlightMermaid } from './index.js';
import type { StarlightMermaidOptions } from './index.js';
import * as mermaidConfig from './mermaid-config.js';
import * as palettes from './palettes.js';

/** Runs the plugin's setup hook with a Starlight config and records what it did. */
async function setup(
  config: Record<string, unknown> = {},
  options?: StarlightMermaidOptions,
  astroConfig: unknown = {},
) {
  const integrations: AstroIntegration[] = [];
  const updateConfig = vi.fn();
  await starlightMermaid(options).hooks['config:setup']!({
    config: { title: 'Docs', ...config },
    astroConfig,
    updateConfig,
    addIntegration: (integration: AstroIntegration) => integrations.push(integration),
  } as never);
  return { integrations, updateConfig };
}

/** The Expressive Code settings the plugin gave Starlight. */
async function expressiveCode(value: unknown, astroConfig?: unknown) {
  const { updateConfig } = await setup({ expressiveCode: value }, undefined, astroConfig);
  expect(updateConfig).toHaveBeenCalledTimes(1);
  const [update] = updateConfig.mock.calls[0]!;
  // Starlight replaces each top-level setting it is given, so nothing else may be in the update.
  expect(Object.keys(update)).toEqual(['expressiveCode']);
  return update.expressiveCode;
}

const GRAMMARS = [mermaidGrammar, mermaidInMarkdown];

it('is the default export too', () => {
  expect(defaultExport).toBe(starlightMermaid);
});

it("passes the kit's palettes and Mermaid config through", () => {
  expect({ ...palettes }).toEqual({ ...kitPalettes });
  expect(palettes.definePalette).toBe(kitPalettes.definePalette);
  expect({ ...mermaidConfig }).toEqual({ ...kitMermaidConfig });
  expect(mermaidConfig.resolveMermaidConfig).toBe(kitMermaidConfig.resolveMermaidConfig);
});

describe('the integration', () => {
  it('is the kit, once', async () => {
    const { integrations } = await setup();
    expect(integrations.map(({ name }) => name)).toEqual(['astro-mermaid-kit']);
  });

  it("gets the plugin's options", async () => {
    const { integrations } = await setup({}, { langs: ['two words'] });
    // The kit checks its options when its own setup runs.
    await expect(
      integrations[0]!.hooks['astro:config:setup']!({
        config: { integrations, markdown: {} },
        logger: { warn: vi.fn() },
      } as never),
    ).rejects.toThrow(/langs/);
  });
});

describe('Expressive Code settings', () => {
  it.each([undefined, true, {}, { shiki: true }, { shiki: {} }])(
    'adds both grammars to %j',
    async (value) => {
      expect(await expressiveCode(value)).toEqual({ shiki: { langs: GRAMMARS } });
    },
  );

  it("keeps the site's own, with its languages after the kit's", async () => {
    const own = { name: 'tides', scopeName: 'source.tides', patterns: [], repository: {} };
    const settings = {
      themes: ['github-light'],
      styleOverrides: { borderRadius: '0' },
      shiki: { langs: [own], langAlias: { gitignore: 'text' }, engine: 'javascript' },
    };
    const before = structuredClone(settings);
    expect(await expressiveCode(settings)).toEqual({
      ...settings,
      shiki: { ...settings.shiki, langs: [...GRAMMARS, own] },
    });
    // The site's object is not changed.
    expect(settings).toEqual(before);
  });

  // Expressive Code reads Astro's `markdown.shikiConfig.langs` only while `shiki.langs` is not set.
  it("passes on the languages in Astro's shikiConfig when the site sets none here", async () => {
    const astro = { markdown: { shikiConfig: { langs: ['tides'] } } };
    expect(await expressiveCode(undefined, astro)).toEqual({
      shiki: { langs: [...GRAMMARS, 'tides'] },
    });
    expect(await expressiveCode({ shiki: { langs: ['reef'] } }, astro)).toEqual({
      shiki: { langs: [...GRAMMARS, 'reef'] },
    });
  });

  it.each([false, { shiki: false }])('leaves %j alone', async (value) => {
    const { updateConfig, integrations } = await setup({ expressiveCode: value });
    expect(updateConfig).not.toHaveBeenCalled();
    expect(integrations).toHaveLength(1);
  });
});
