// Inline Markdown for an author's caption: links, strong (`**` or `__`), emphasis (`*` or `_`), inline code and backslash
// escapes. The caption arrives as a string on the fence line, after the Markdown processor has
// parsed the page, so the kit parses it itself, the same way on Sätteri and remark. The result is
// mdast nodes, which the processor escapes; `inlineHtml` is the same tree as HTML, for
// `<MermaidDiagram>`. Imports nothing.

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'inlineCode'; value: string }
  | { type: 'strong' | 'emphasis'; children: InlineNode[] }
  | { type: 'link'; url: string; children: InlineNode[] };

/**
 * A link the caption may carry: relative, a fragment, or http(s), mailto or tel. A target with a
 * control character or a space is never one: browsers drop those before reading the scheme, so
 * `\u0001javascript:` would pass a check of the text as written.
 */
function isSafeUrl(url: string): boolean {
  if (/[\u0000-\u0020\u007f-\u009f\u2028\u2029]/.test(url)) return false;
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(url)?.[1]?.toLowerCase();
  return scheme === undefined || ['http', 'https', 'mailto', 'tel'].includes(scheme);
}

const PUNCTUATION = /[!-/:-@[-`{-~]/;
const WORD = /[\p{L}\p{N}]/u;

/** The index of the `]` that closes the `[` at `open`, skipping code and escapes. */
function closingBracket(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') i++;
    else if (char === '`') {
      const end = text.indexOf('`', i + 1);
      if (end !== -1) i = end;
    } else if (char === '[') depth++;
    else if (char === ']' && --depth === 0) return i;
  }
  return -1;
}

/** Where the run opened by `marker` at `start` closes: the next `marker` after a non-space. */
function closingMarker(text: string, marker: string, start: number): number {
  for (let i = start + marker.length + 1; i <= text.length - marker.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (!text.startsWith(marker, i) || /\s/.test(text[i - 1]!)) continue;
    // `_` and `__` must not sit inside a word.
    if (marker[0] === '_' && WORD.test(text[i + marker.length] ?? '')) continue;
    // A single marker is not half of a double one: skip the pair.
    if (marker.length === 1 && text[i + 1] === marker) {
      i++;
      continue;
    }
    // A double marker closes with the last two of a longer run, so `***` leaves one inside.
    if (marker.length === 2) while (text[i + 2] === marker[0]) i++;
    return i;
  }
  return -1;
}

/** The text as inline nodes. Anything that is not complete Markdown stays as it was typed. */
export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let plain = '';
  const flush = () => {
    if (plain) nodes.push({ type: 'text', value: plain });
    plain = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '\\' && PUNCTUATION.test(text[i + 1] ?? '')) {
      plain += text[++i];
      continue;
    }
    if (char === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        nodes.push({ type: 'inlineCode', value: text.slice(i + 1, end) });
        i = end;
        continue;
      }
    }
    if (char === '[') {
      const close = closingBracket(text, i);
      const target =
        close === -1
          ? null
          : /^\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/.exec(text.slice(close + 1));
      if (target && target[1] && close > i + 1 && isSafeUrl(target[1])) {
        flush();
        nodes.push({
          type: 'link',
          url: target[1]!,
          children: parseInline(text.slice(i + 1, close)),
        });
        i = close + target[0].length;
        continue;
      }
    }
    if (char === '*' || char === '_') {
      const marker = text[i + 1] === char ? char + char : char;
      const opens =
        !/\s/.test(text[i + marker.length] ?? ' ') &&
        (char !== '_' || !WORD.test(text[i - 1] ?? ''));
      const close = opens ? closingMarker(text, marker, i) : -1;
      if (close !== -1) {
        flush();
        nodes.push({
          type: marker.length === 2 ? 'strong' : 'emphasis',
          children: parseInline(text.slice(i + marker.length, close)),
        });
        i = close + marker.length - 1;
        continue;
      }
    }
    plain += char;
  }
  flush();
  return nodes;
}

/** The nodes' text, without markup. */
export function inlineText(nodes: InlineNode[]): string {
  return nodes.map((node) => ('value' in node ? node.value : inlineText(node.children))).join('');
}

const NAMED_REFERENCES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

/** `html` without its tags, in one pass: from each `<` to the next `>`. */
function stripTags(html: string): string {
  let text = '';
  let from = 0;
  for (;;) {
    const open = html.indexOf('<', from);
    if (open === -1) break;
    const close = html.indexOf('>', open + 1);
    // An unclosed `<` is not a tag: it and the rest stay as text. (Rendered HTML escapes a
    // literal `<`, so this only happens to malformed input.)
    if (close === -1) break;
    text += html.slice(from, open);
    from = close + 1;
  }
  return text + html.slice(from);
}

/**
 * The text of an HTML fragment, such as a rendered caption slot: tags dropped, then numeric and
 * the common named character references read back. Other named references stay as written.
 * The result is plain text and may hold `<` (from `&lt;`): use it only where it is escaped
 * again, as an attribute value or a text node.
 */
export function htmlText(html: string): string {
  return stripTags(html).replace(
    /&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi,
    (ref, hex?: string, dec?: string, name?: string) => {
      if (!name) {
        const code = hex ? parseInt(hex, 16) : Number(dec);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ref;
      }
      return NAMED_REFERENCES[name.toLowerCase()] ?? ref;
    },
  );
}

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The nodes as HTML, every text and attribute value escaped. */
export function inlineHtml(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.value);
        case 'inlineCode':
          return `<code>${escapeHtml(node.value)}</code>`;
        case 'strong':
          return `<strong>${inlineHtml(node.children)}</strong>`;
        case 'emphasis':
          return `<em>${inlineHtml(node.children)}</em>`;
        case 'link':
          return `<a href="${escapeHtml(node.url)}">${inlineHtml(node.children)}</a>`;
      }
    })
    .join('');
}
