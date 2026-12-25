// What one diagram sets for itself on its fence line: the text after the language, as
// `key="value"` pairs. Shared by the Sätteri and remark adapters; `<MermaidDiagram>` takes the
// same names as props. Imports nothing, so it is safe wherever the adapters run.

/** The settings a fence line can carry. A key left out, or not understood, is absent. */
export interface FenceMeta {
  /** The author's caption, as inline Markdown. */
  caption?: string;
  /** The most the figure takes, as written: `400`, `30rem`, `60%`. Checked by `layoutAttributes`. */
  width?: string;
  /** `left`, `center` or `right`, as written. Checked by `layoutAttributes`. */
  align?: string;
}

const KEYS: ReadonlySet<string> = new Set<keyof FenceMeta>(['caption', 'width', 'align']);

// key="double", key='single' or key=bare, at the start or after whitespace. Inside quotes a
// backslash keeps the next character, so `\"` is a quote.
const PAIR = /(?:^|\s)([A-Za-z][\w-]*)=(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s"']+))/g;

/**
 * The pairs the kit knows, read from a fence's meta. Anything else on the line is left alone:
 * highlighters read the meta too (`title="..."`, `{1,3}`), and a fence may carry both. The first
 * of a repeated key wins.
 */
export function parseFenceMeta(meta: string | null | undefined): FenceMeta {
  const found: FenceMeta = {};
  if (!meta) return found;
  for (const [, key, double, single, bare] of meta.matchAll(PAIR)) {
    if (!KEYS.has(key!) || key! in found) continue;
    const quoted = double ?? single;
    const value = quoted !== undefined ? quoted.replace(/\\(.)/g, '$1') : bare!;
    found[key as keyof FenceMeta] = value;
  }
  return found;
}
