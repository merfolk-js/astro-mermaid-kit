import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { importGraph } from '../tests/import-graph.js';
import * as entry from './mermaid-config.js';
import { resolveMermaidConfig as fromMain } from './index.js';
import { roseTeal } from './palettes/index.js';
import { themeVariables } from './palettes/theme-variables.js';

const SRC = dirname(fileURLToPath(import.meta.url));

// A playground imports this entry in the browser.
describe('@merfolk-js/astro-mermaid-kit/mermaid-config', () => {
  const graph = importGraph(join(SRC, 'mermaid-config.ts'));
  const files = [...graph.keys()].map((file) => relative(SRC, file));

  it('loads no Node builtin', () => {
    for (const [file, specifiers] of graph) {
      for (const specifier of specifiers) {
        const name = specifier.replace(/^node:/, '').split('/')[0]!;
        expect(builtinModules, `${relative(SRC, file)} imports ${specifier}`).not.toContain(name);
      }
    }
  });

  it('loads no other package: Mermaid only as types, which compile away', () => {
    const bare = [...graph.values()].flat().filter((specifier) => !specifier.startsWith('.'));
    expect(bare).toEqual([]);
    const options = readFileSync(join(SRC, 'options.ts'), 'utf8');
    expect(options).toMatch(/^import type \{ MermaidConfig \} from 'mermaid';$/m);
  });

  it('does not reach the integration, the build state, the feed code or the adapters', () => {
    expect(files).toContain('options.ts');
    for (const file of files) {
      expect(file).not.toMatch(
        /^(integration|state|index|validate|assets)\.ts$|^(feed|adapters)\//,
      );
    }
  });

  it('exports the config, the theme variables and the palette helpers', () => {
    expect(Object.keys(entry).sort()).toEqual([
      'PRESETS',
      'definePalette',
      'neutral',
      'resolveMermaidConfig',
      'resolvePalette',
      'roseTeal',
      'themeVariables',
    ]);
    expect(entry.themeVariables).toBe(themeVariables);
    expect(entry.roseTeal).toBe(roseTeal);
  });

  it('gives the same config as the main entry', () => {
    const options = { palette: 'rose-teal' } as const;
    expect(entry.resolveMermaidConfig).toBe(fromMain);
    expect(entry.resolveMermaidConfig(options, 'dark')).toEqual(fromMain(options, 'dark'));
  });
});
