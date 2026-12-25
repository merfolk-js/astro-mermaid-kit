import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { importGraph } from '../tests/import-graph.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

/** Every specifier a file names, also in a type-only import, which `importGraph` leaves out. */
const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\bdeclare module\s*|\brequire\(\s*|<reference types=)['"]([^'"\n]+)['"]/g;
const ASTRO = /^(astro([:/]|$)|astro-|@astrojs\/|@merfolk-js\/astro-)|\.astro$/;

const specifiersIn = (code: string) => [...code.matchAll(SPECIFIER)].map((match) => match[1]!);

describe('the core package', () => {
  it('finds a specifier however it is written', () => {
    const code = [
      "import type { A } from 'astro';",
      "import 'astro/client';",
      "type B = import('astro:content').B;",
      "export * from '@astrojs/rss';",
    ].join('\n');
    expect(specifiersIn(code)).toEqual(['astro', 'astro/client', 'astro:content', '@astrojs/rss']);
  });

  it('names no Astro package in any module, types and tests included', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
      (file) => file.endsWith('.ts') && file !== 'no-astro.test.ts',
    );
    expect(files).toContain(join('feed', 'render.ts'));
    for (const file of files) {
      const astro = specifiersIn(readFileSync(join(SRC, file), 'utf8')).filter((name) =>
        ASTRO.test(name),
      );
      expect(astro, file).toEqual([]);
    }
  });

  it('lists no Astro package in its manifest', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Record<
      string,
      Record<string, string> | undefined
    >;
    const names = [
      'dependencies',
      'devDependencies',
      'optionalDependencies',
      'peerDependencies',
    ].flatMap((field) => Object.keys(manifest[field] ?? {}));
    expect(names).toContain('mermaid');
    expect(names.filter((name) => ASTRO.test(name))).toEqual([]);
  });
});

it('./internal, which pages load, reaches no adapter, feed code or validation', () => {
  const files = [...importGraph(join(SRC, 'internal.ts')).keys()].map((file) =>
    relative(SRC, file),
  );
  expect(files).toContain('state.ts');
  expect(files.filter((file) => /^(adapters|feed|client)\b|^validate\.ts$/.test(file))).toEqual([]);
});
