import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const STATIC = /^\s*(?:(?:import|export)\s(?!type\s)[^;]*?\sfrom\s+|import\s+)['"]([^'"]+)['"]/gm;
const DYNAMIC = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;

/**
 * Every module `file` loads at run time, static and dynamic, with what each one imports.
 * Follows relative imports; type-only ones are erased by the compiler and left out.
 */
export function importGraph(
  file: string,
  seen = new Map<string, string[]>(),
): Map<string, string[]> {
  if (seen.has(file)) return seen;
  const code = readFileSync(file, 'utf8');
  const specifiers = [...code.matchAll(STATIC), ...code.matchAll(DYNAMIC)].map(
    (match) => match[1]!,
  );
  seen.set(file, specifiers);
  for (const specifier of specifiers) {
    if (specifier.startsWith('.')) {
      importGraph(join(dirname(file), specifier.replace(/\.js$/, '.ts')), seen);
    }
  }
  return seen;
}
