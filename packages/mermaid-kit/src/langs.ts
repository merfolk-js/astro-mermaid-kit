// The `langs` option: which fence languages become figures. Imports nothing from Node:
// options.ts is browser-safe.

export const DEFAULT_LANGS: readonly string[] = ['mermaid'];

/**
 * `langs`, checked: a list of fence languages with at least one name, each a non-empty string
 * without whitespace, as a fence's language is the first word after the backticks. Duplicates
 * are dropped. Left out, it is `['mermaid']`. Throws on anything else.
 */
export function resolveLangs(option: unknown): string[] {
  if (option === undefined) return [...DEFAULT_LANGS];
  if (!Array.isArray(option) || option.length === 0) {
    throw new Error(
      "astro-mermaid-kit: langs must be an array with at least one fence language, like ['mermaid', 'mmd']",
    );
  }
  for (const lang of option) {
    if (typeof lang !== 'string' || lang === '' || /\s/.test(lang)) {
      throw new Error(
        `astro-mermaid-kit: langs holds ${JSON.stringify(lang)}; each fence language must be a ` +
          'non-empty string without whitespace',
      );
    }
  }
  return [...new Set(option as string[])];
}
