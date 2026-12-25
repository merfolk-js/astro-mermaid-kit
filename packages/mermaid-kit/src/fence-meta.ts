// What one diagram sets for itself on its fence line: the text after the language, as
// `key="value"` pairs, and the bare words `code` and `diagram`, which say whether the fence is
// drawn at all. Shared by the Sätteri, remark and markdown-it adapters; `<MermaidDiagram>` takes
// the pairs' names as props. Imports nothing, so it is safe wherever the adapters run.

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

/** The `fences` option: which fences in `langs` become figures. */
export type FenceMode = 'all' | 'marked';

/** `fences`, checked: `'all'` when left out. Throws on anything else. */
export function resolveFences(option: unknown): FenceMode {
  if (option === undefined) return 'all';
  if (option !== 'all' && option !== 'marked') {
    throw new Error(
      `astro-mermaid-kit: fences must be 'all' or 'marked' (got ${JSON.stringify(option)})`,
    );
  }
  return option;
}

/** What a fence line says about drawing the fence, and the line without those words. */
export interface FencePlan {
  /** Whether the fence becomes a figure. When false it stays a code block. */
  draw: boolean;
  /**
   * The fence's meta without `code` and `diagram`: what the highlighter of a fence left as code
   * should see, and what `parseFenceMeta` reads for one that is drawn. The meta as it was,
   * character for character, when it has neither word.
   */
  meta: string;
  /** Whether a word was taken out, so `meta` differs from the fence's own. */
  changed: boolean;
}

const FLAGS: ReadonlySet<string> = new Set(['code', 'diagram']);

/**
 * Where the word that starts at `start` ends. A word runs to the next whitespace, but a quoted
 * string, a `{...}` group, a `[...]` group and a `/.../` pattern each stay whole, spaces
 * included: highlighters read `title="Source code"`, `{1,3}`, `ins={2-4}`, `/a diagram/` and
 * VitePress's `[a code sample]` from the same line, and a `code` inside one of those is not the
 * kit's.
 */
function wordEnd(meta: string, start: number): number {
  let i = start;
  while (i < meta.length && !/\s/.test(meta[i]!)) {
    const char = meta[i]!;
    const close =
      char === '"' || char === "'"
        ? closing(meta, i, char)
        : char === '{'
          ? closing(meta, i, '}')
          : char === '['
            ? closing(meta, i, ']')
            : char === '/' && (i === start || meta[i - 1] === '=')
              ? closing(meta, i, '/')
              : -1;
    // Without its closing character, it is an ordinary one.
    i = close === -1 ? i + 1 : close + 1;
  }
  return i;
}

/** The index of the `end` that closes what opens at `open`, skipping `\`-escaped characters. */
function closing(meta: string, open: number, end: string): number {
  for (let i = open + 1; i < meta.length; i++) {
    if (meta[i] === '\\') i++;
    else if (meta[i] === end) return i;
  }
  return -1;
}

/**
 * Whether a fence in one of `langs` is drawn, from the bare words on its line and the site's
 * `fences` option. `code` (```` ```mermaid code ````) leaves the fence a code block. `diagram`
 * (```` ```mermaid diagram ````) draws it, which matters with `fences: 'marked'`, where a fence
 * without it stays a code block; with `'all'` it changes nothing. Both words are taken off the
 * line either way, so a highlighter never reads them, and the words that stay are joined by one
 * space each. A word counts only on its own: not as part of `code=1`, and not inside quotes,
 * braces, square brackets or a `/pattern/`. So an unquoted `caption=Source code` has the word, and
 * the fence is left as code: quote such a caption. Throws on a fence with both.
 */
export function planFence(meta: string | null | undefined, fences: FenceMode): FencePlan {
  const text = meta ?? '';
  const kept: string[] = [];
  const found = new Set<string>();
  for (let i = 0; i < text.length;) {
    if (/\s/.test(text[i]!)) {
      i++;
      continue;
    }
    const end = wordEnd(text, i);
    const word = text.slice(i, end);
    if (FLAGS.has(word)) found.add(word);
    else kept.push(word);
    i = end;
  }
  if (found.size === 2) {
    throw new Error(
      'astro-mermaid-kit: a fence has both code and diagram after its language. Keep one: ' +
        'code leaves the fence a code block, diagram draws it',
    );
  }
  const draw = !found.has('code') && (fences === 'all' || found.has('diagram'));
  return found.size === 0
    ? { draw, meta: text, changed: false }
    : { draw, meta: kept.join(' '), changed: true };
}
