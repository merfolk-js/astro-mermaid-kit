import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOURCE_COPY_META } from './satteri.js';
import type { AdapterInput } from './satteri.js';
import { remarkMermaid } from './remark.js';

interface Node {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
  value?: string;
  lang?: string | null;
  meta?: string | null;
}

const fence = (lang: string, source: string) => `\`\`\`${lang}\n${source}\n\`\`\``;

const all = (node: Node, test: (n: Node) => boolean): Node[] => [
  ...(test(node) ? [node] : []),
  ...(node.children ?? []).flatMap((child) => all(child, test)),
];

const classes = (node: Node): string[] => {
  const value = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(value)) return value as string[];
  return typeof value === 'string' ? value.split(/\s+/).filter(Boolean) : [];
};

/** Elements matching `tag.class` (class optional). */
const elements = (tree: Node, tag: string, className?: string): Node[] =>
  all(
    tree,
    (n) =>
      n.type === 'element' &&
      n.tagName === tag &&
      (className === undefined || classes(n).includes(className)),
  );

const childElements = (node: Node): Node[] =>
  (node.children ?? []).filter((c) => c.type === 'element');

const textOf = (node: Node): string =>
  node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('');

const parser = (options?: AdapterInput, times = 1) => {
  let processor = unified().use(remarkParse);
  // A fresh wrapper each time: unified merges repeated `use` of the same function into one
  // entry, so only distinct functions give distinct transformers.
  for (let i = 0; i < times; i++) {
    processor = processor.use(() => remarkMermaid(options)) as never;
  }
  return processor;
};

/** The mdast after the plugin ran. */
async function mdast(markdown: string, options?: AdapterInput): Promise<Node> {
  const processor = parser(options);
  return (await processor.run(processor.parse(markdown))) as unknown as Node;
}

/** The hast after the plugin and remark-rehype ran. */
async function hast(markdown: string, options?: AdapterInput, times = 1): Promise<Node> {
  const processor = parser(options, times).use(remarkRehype);
  return (await processor.run(processor.parse(markdown))) as unknown as Node;
}

async function html(markdown: string, options?: AdapterInput, path?: string) {
  const processor = parser(options).use(remarkRehype).use(rehypeStringify);
  const file = new VFile(path === undefined ? { value: markdown } : { value: markdown, path });
  return String(await processor.process(file));
}

describe('remarkMermaid', () => {
  it('keeps a mindmap indentation byte for byte in pre.mermaid and data-diagram', async () => {
    const source = 'mindmap\n  root\n    child\n\t  tabbed';
    const tree = await hast(fence('mermaid', source));
    const [pre] = elements(tree, 'pre', 'mermaid');
    expect(pre).toBeDefined();
    expect(textOf(pre!)).toBe(source);
    expect(pre!.properties?.dataDiagram ?? pre!.properties?.['data-diagram']).toBe(source);
  });

  it('builds the figure with the default options: button, source view and caption', async () => {
    const tree = await hast(fence('mermaid', 'flowchart LR\n  A --> B'));
    const [figure] = elements(tree, 'div', 'mermaid-figure');
    expect(figure).toBeDefined();
    expect(elements(figure!, 'button', 'mermaid-enlarge')).toHaveLength(1);
    expect(elements(figure!, 'div', 'mermaid-source')).toHaveLength(1);
    expect(elements(tree, 'p', 'mermaid-caption')).toHaveLength(1);
  });

  it("sourceView 'shiki' gives div.mermaid-source > pre > code.language-mermaid", async () => {
    const source = 'flowchart LR\n  A --> B';
    const tree = await hast(fence('mermaid', source), { sourceView: 'shiki' });
    const [view] = elements(tree, 'div', 'mermaid-source');
    const [pre] = childElements(view!);
    expect(pre?.tagName).toBe('pre');
    const [code] = childElements(pre!);
    expect(code?.tagName).toBe('code');
    expect(classes(code!)).toEqual(['language-mermaid']);
    expect(textOf(code!)).toBe(source);
  });

  it("sourceView 'plain' gives div.mermaid-source > pre > code with no language class", async () => {
    const source = 'flowchart LR\n  A --> B';
    const tree = await hast(fence('mermaid', source), { sourceView: 'plain' });
    const [view] = elements(tree, 'div', 'mermaid-source');
    const [pre] = childElements(view!);
    expect(pre?.tagName).toBe('pre');
    const [code] = childElements(pre!);
    expect(code?.tagName).toBe('code');
    expect(classes(code!).filter((c) => c.startsWith('language-'))).toEqual([]);
    expect(textOf(code!)).toBe(source);
  });

  it('sourceView false leaves the source view out', async () => {
    const tree = await hast(fence('mermaid', 'flowchart LR\n  A --> B'), { sourceView: false });
    expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(1);
    expect(elements(tree, 'div', 'mermaid-source')).toHaveLength(0);
  });

  describe("sourceView 'expressive-code'", () => {
    const options = { sourceView: 'expressive-code' } as const;
    const source = 'flowchart LR\n  A --> B';

    it('moves the original code node inside div.mermaid-source', async () => {
      const tree = await mdast(fence('mermaid', source), options);
      const code = all(tree, (n) => n.type === 'code');
      expect(code).toHaveLength(1);
      expect(code[0]).toMatchObject({ lang: 'mermaid', meta: SOURCE_COPY_META, value: source });
      const [view] = all(
        tree,
        (n) =>
          n.type === 'mermaid-div' &&
          classes({ ...n, properties: hProps(n) }).includes('mermaid-source'),
      );
      expect(view?.children).toContain(code[0]);
      // No mermaid fence is left without the marker.
      expect(
        all(tree, (n) => n.type === 'code' && n.lang === 'mermaid' && n.meta !== SOURCE_COPY_META),
      ).toHaveLength(0);
    });

    it('does not turn the source copy into a second figure', async () => {
      // A second transformer (a distinct wrapper, so unified keeps both) runs over the tree the
      // first one left, and must skip the marked copy.
      const tree = await hast(fence('mermaid', source), options, 2);
      expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(1);
      expect(elements(tree, 'pre', 'mermaid')).toHaveLength(1);
      const [view] = elements(tree, 'div', 'mermaid-source');
      const [pre] = childElements(view!);
      expect(pre?.tagName).toBe('pre');
      const [code] = childElements(pre!);
      expect(classes(code!)).toContain('language-mermaid');
      expect(textOf(code!)).toBe(`${source}\n`);
    });
  });

  it('leaves a fence marked as a source copy untouched', async () => {
    const tree = await hast(`\`\`\`mermaid ${SOURCE_COPY_META}\nflowchart LR\n  A --> B\n\`\`\``);
    expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(0);
    expect(elements(tree, 'pre', 'mermaid')).toHaveLength(0);
  });

  it('turns a fence inside a list item into a figure', async () => {
    const markdown = `- item\n\n  ${fence('mermaid', 'flowchart LR\n  A --> B').replaceAll('\n', '\n  ')}\n`;
    const tree = await hast(markdown);
    const [li] = elements(tree, 'li');
    expect(elements(li!, 'div', 'mermaid-figure')).toHaveLength(1);
    expect(textOf(elements(li!, 'pre', 'mermaid')[0]!)).toBe('flowchart LR\n  A --> B');
  });

  it('turns a fence inside a blockquote into a figure', async () => {
    const markdown = `> ${fence('mermaid', 'flowchart LR\n  A --> B').replaceAll('\n', '\n> ')}\n`;
    const tree = await hast(markdown);
    const [quote] = elements(tree, 'blockquote');
    expect(elements(quote!, 'div', 'mermaid-figure')).toHaveLength(1);
    expect(textOf(elements(quote!, 'pre', 'mermaid')[0]!)).toBe('flowchart LR\n  A --> B');
  });

  it('escapes HTML in the source and never lets it close the pre', async () => {
    const source = 'flowchart LR\n  A["<b>x</b> & </pre>"]';
    const out = await html(fence('mermaid', source));
    expect(out).toContain('&#x3C;b>');
    expect(out).toContain('&#x26;');
    // Attribute values may hold a literal `<` (valid HTML), so look for tags outside them.
    const markup = out.replace(/="[^"]*"/g, '=""');
    expect(markup).not.toContain('<b>');
    const opens = markup.match(/<pre[\s>]/g) ?? [];
    const closes = markup.match(/<\/pre>/g) ?? [];
    expect(opens.length).toBeGreaterThan(0);
    expect(closes.length).toBe(opens.length);
    const tree = await hast(fence('mermaid', source));
    expect(textOf(elements(tree, 'pre', 'mermaid')[0]!)).toBe(source);
  });

  it('leaves a js fence alone', async () => {
    const out = await html(fence('js', 'const a = 1;'));
    expect(out).not.toContain('mermaid');
    expect(out).toContain('<code class="language-js">');
  });

  describe('a caption on the fence line', () => {
    const source = 'flowchart LR\n  A --> B';
    const withMeta = (meta: string, tick = '```') => `${tick}mermaid ${meta}\n${source}\n${tick}`;

    it('shows beside the generated caption, as inline Markdown', async () => {
      const tree = await hast(withMeta('caption="The [login](/login) **flow**"'));
      const [caption] = elements(tree, 'p', 'mermaid-caption');
      expect(textOf(caption!)).toBe('A Mermaid flowchart: The login flow');
      const [written] = elements(caption!, 'span', 'mermaid-caption-text');
      expect(elements(written!, 'a')[0]!.properties?.href).toBe('/login');
      expect(textOf(elements(written!, 'strong')[0]!)).toBe('flow');
      expect(elements(caption!, 'span', 'mermaid-caption-type')).toHaveLength(1);
      expect(textOf(elements(tree, 'pre', 'mermaid')[0]!)).toBe(source);
    });

    it('keeps HTML in the caption as text', async () => {
      const tree = await hast(withMeta('caption="<b>bold</b> & <script>x</script>"'));
      const [written] = elements(tree, 'span', 'mermaid-caption-text');
      expect(textOf(written!)).toBe('<b>bold</b> & <script>x</script>');
      expect(childElements(written!)).toHaveLength(0);
    });

    it('reads inline code from a tilde fence, whose line may hold backticks', async () => {
      const tree = await hast(withMeta('caption="Run `build` first"', '~~~'));
      const [written] = elements(tree, 'span', 'mermaid-caption-text');
      expect(textOf(elements(written!, 'code')[0]!)).toBe('build');
    });

    it('follows the captions option: order, separator and which parts show', async () => {
      const tree = await hast(withMeta('caption="Login"'), {
        captions: { order: 'written-first', separator: ' / ', mermaid: false },
      });
      expect(textOf(elements(tree, 'p', 'mermaid-caption')[0]!)).toBe('Login / A flowchart');
      const alone = await hast(withMeta('caption="Login"'), { captions: { generated: 'never' } });
      expect(textOf(elements(alone, 'p', 'mermaid-caption')[0]!)).toBe('Login');
      const off = await hast(withMeta('caption="Login"'), { captions: false });
      expect(elements(off, 'p', 'mermaid-caption')).toHaveLength(0);
    });

    it('leaves other meta alone', async () => {
      const tree = await hast(withMeta('title="x" {1}'));
      expect(textOf(elements(tree, 'p', 'mermaid-caption')[0]!)).toBe('A Mermaid flowchart');
    });
  });

  describe('a width and a side on the fence line', () => {
    const source = 'flowchart LR\n  A --> B';
    const withMeta = (meta: string) => `\`\`\`mermaid ${meta}\n${source}\n\`\`\``;

    it('go on the figure and its caption, as a custom property and data-align', async () => {
      const tree = await hast(withMeta('width="400" align="left"'));
      for (const element of [
        elements(tree, 'div', 'mermaid-figure')[0]!,
        elements(tree, 'p', 'mermaid-caption')[0]!,
      ]) {
        expect(element.properties?.style).toBe('--mermaid-width:400px');
        expect(element.properties?.dataAlign ?? element.properties?.['data-align']).toBe('left');
      }
      expect(textOf(elements(tree, 'pre', 'mermaid')[0]!)).toBe(source);
    });

    it('fail the page on a value that is not one', async () => {
      await expect(hast(withMeta('width="wide"'))).rejects.toThrow(/width="wide" on a diagram/);
      await expect(hast(withMeta('align="middle"'))).rejects.toThrow(/align="middle"/);
    });
  });

  describe('langs', () => {
    const source = 'flowchart LR\n  A --> B';

    it('turns a fence in a configured language into the same figure as a mermaid fence', async () => {
      const mmd = await hast(fence('mmd', source), { langs: ['mermaid', 'mmd'] });
      const mermaid = await hast(fence('mermaid', source), { langs: ['mermaid', 'mmd'] });
      expect(elements(mmd, 'div', 'mermaid-figure')).toHaveLength(1);
      expect(textOf(elements(mmd, 'pre', 'mermaid')[0]!)).toBe(source);
      expect(JSON.stringify(mmd.children)).toBe(JSON.stringify(mermaid.children));
    });

    it('leaves an mmd fence alone by default', async () => {
      const tree = await hast(fence('mmd', source));
      expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(0);
    });

    it('replaces the default: a mermaid fence stays a code block when langs leaves it out', async () => {
      const tree = await hast(`${fence('mermaid', source)}\n\n${fence('mmd', source)}`, {
        langs: ['mmd'],
      });
      expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(1);
      expect(
        elements(tree, 'code').some((code) => classes(code).includes('language-mermaid')),
      ).toBe(true);
    });

    it('matches the language exactly', async () => {
      const tree = await hast(fence('Mermaid', source));
      expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(0);
    });

    it('throws on a bad list', () => {
      expect(() => remarkMermaid({ langs: [] })).toThrow(/langs must be an array/);
    });
  });

  describe('a fence left as code', () => {
    const source = 'flowchart LR\n  A --> B';
    const figures = (tree: Node) => elements(tree, 'div', 'mermaid-figure');
    /** The code blocks outside a figure, as their language classes. */
    const codeBlocks = (tree: Node) =>
      elements(tree, 'pre')
        .filter((pre) => !classes(pre).includes('mermaid'))
        .map((pre) => classes(childElements(pre)[0]!));

    it('is a fence with the word code: an ordinary code block, with no figure', async () => {
      const tree = await hast(fence('mermaid code', source));
      expect(figures(tree)).toHaveLength(0);
      expect(elements(tree, 'p', 'mermaid-caption')).toHaveLength(0);
      expect(codeBlocks(tree)).toEqual([['language-mermaid']]);
      expect(textOf(elements(tree, 'code')[0]!).trimEnd()).toBe(source);
    });

    it('takes the word off the fence, and keeps the rest of its line for the highlighter', async () => {
      const tree = await mdast(
        [fence('mermaid code', source), fence('mermaid code title="flow.mmd" {1,2}', source)].join(
          '\n\n',
        ),
      );
      const codes = all(tree, (n) => n.type === 'code');
      expect(codes.map((code) => code.lang)).toEqual(['mermaid', 'mermaid']);
      expect(codes.map((code) => code.meta ?? '')).toEqual(['', 'title="flow.mmd" {1,2}']);
    });

    it('still draws the fences around it', async () => {
      const tree = await hast(
        [fence('mermaid', source), fence('mermaid code', source), fence('mermaid', source)].join(
          '\n\n',
        ),
      );
      expect(figures(tree)).toHaveLength(2);
      expect(codeBlocks(tree).filter((c) => c.length > 0)).toHaveLength(3);
    });

    it('draws a fence with the word diagram as it draws one without, settings included', async () => {
      const marked = await hast(fence('mermaid diagram caption="Login" width=400', source));
      const bare = await hast(fence('mermaid caption="Login" width=400', source));
      expect(figures(marked)).toHaveLength(1);
      expect(JSON.stringify(marked.children)).toBe(JSON.stringify(bare.children));
    });

    it("with fences: 'marked', draws only the fences with the word diagram", async () => {
      const tree = await hast(
        [
          fence('mermaid', 'flowchart LR\n  Not --> Drawn'),
          fence('mermaid diagram', source),
          fence('mermaid code', 'flowchart LR\n  Never --> Drawn'),
        ].join('\n\n'),
        { fences: 'marked' },
      );
      expect(figures(tree)).toHaveLength(1);
      expect(textOf(elements(tree, 'pre', 'mermaid')[0]!)).toBe(source);
      // The two left as code, and the drawn one's source view.
      expect(codeBlocks(tree)).toEqual([
        ['language-mermaid'],
        ['language-mermaid'],
        ['language-mermaid'],
      ]);
    });

    it("with fences: 'marked', follows langs", async () => {
      const tree = await hast(
        [fence('mmd diagram', source), fence('mmd', source), fence('js diagram', 'let a;')].join(
          '\n\n',
        ),
        { fences: 'marked', langs: ['mmd'] },
      );
      expect(figures(tree)).toHaveLength(1);
    });

    it('is not checked by validate', async () => {
      const isValid = vi.fn(async () => false);
      const onInvalid = vi.fn();
      const tree = await hast(
        [fence('mermaid code', 'not a diagram'), fence('mermaid', 'nor this')].join('\n\n'),
        { fences: 'marked', validate: { onInvalid: 'error' }, isValid, onInvalid },
      );
      expect(figures(tree)).toHaveLength(0);
      expect(isValid).not.toHaveBeenCalled();
      expect(onInvalid).not.toHaveBeenCalled();
    });

    it('takes diagram off a fence that fails validation and stays a code block', async () => {
      const onInvalid = vi.fn();
      const tree = await mdast(
        [
          fence('mermaid diagram', 'not a diagram'),
          fence('mermaid diagram title="flow.mmd" {1,2}', 'nor this'),
          fence('mermaid title="kept  as written"', 'nor this'),
        ].join('\n\n'),
        { validate: { onInvalid: 'code-block' }, isValid: async () => false, onInvalid },
      );
      expect(onInvalid).toHaveBeenCalledTimes(3);
      const codes = all(tree, (n) => n.type === 'code');
      expect(codes.map((code) => code.lang)).toEqual(['mermaid', 'mermaid', 'mermaid']);
      expect(codes.map((code) => code.meta ?? '')).toEqual([
        '',
        'title="flow.mmd" {1,2}',
        'title="kept  as written"',
      ]);
    });

    it('fails the page on a fence with both words', async () => {
      await expect(hast(fence('mermaid code diagram', source))).rejects.toThrow(
        /a fence has both code and diagram/,
      );
    });

    it('leaves the words on a fence in another language', async () => {
      const tree = await mdast(fence('js code diagram', 'let a;'));
      expect(all(tree, (n) => n.type === 'code').map((code) => code.meta)).toEqual([
        'code diagram',
      ]);
    });

    it('throws on a fences option that is not a mode', () => {
      expect(() => remarkMermaid({ fences: 'some' as never })).toThrow(
        /fences must be 'all' or 'marked'/,
      );
    });
  });

  it('applies the figure classes and turns off captions and the lightbox', async () => {
    const tree = await hast(fence('mermaid', 'flowchart LR\n  A --> B'), {
      captions: false,
      lightbox: false,
      figureClasses: ['not-prose'],
    });
    const [figure] = elements(tree, 'div', 'mermaid-figure');
    expect(classes(figure!)).toEqual(['mermaid-figure', 'not-prose']);
    expect(elements(tree, 'button')).toHaveLength(0);
    expect(elements(tree, 'div', 'mermaid-source')).toHaveLength(0);
    expect(elements(tree, 'p', 'mermaid-caption')).toHaveLength(0);
  });

  it('turns three fences in one document into three figures in document order', async () => {
    const sources = ['flowchart LR\n  A --> B', 'pie\n  "a": 1', 'sequenceDiagram\n  A->>B: hi'];
    const markdown = sources.map((s) => `Text\n\n${fence('mermaid', s)}\n`).join('\n');
    const tree = await hast(markdown);
    expect(elements(tree, 'div', 'mermaid-figure')).toHaveLength(3);
    expect(elements(tree, 'pre', 'mermaid').map(textOf)).toEqual(sources);
  });

  it('words the caption and the Enlarge label from captions.types, and leaves out Mermaid', async () => {
    const tree = await hast(fence('mermaid', 'kanban\n  todo'), {
      captions: {
        mermaid: false,
        types: { kanban: { label: 'task board', before: 'task ', after: '' } },
      },
    });
    const [caption] = elements(tree, 'p', 'mermaid-caption');
    expect(textOf(caption!)).toBe('A task kanban');
    expect(JSON.stringify(elements(tree, 'button')[0]!.properties)).toContain('Enlarge task board');
  });

  describe('validation', () => {
    const source = 'flowchart LR\n  A -->';
    const markdown = `# Title\n\n${fence('mermaid', source)}\n`;
    const path = '/site/src/content/post.md';

    it('throws when validate is on and isValid is missing', () => {
      expect(() => remarkMermaid({ validate: { onInvalid: 'code-block' } })).toThrow(
        /needs isValid/,
      );
    });

    it('leaves an invalid fence as a code block and reports it once', async () => {
      const onInvalid = vi.fn();
      const isValid = vi.fn(async () => false);
      const out = await html(
        markdown,
        { validate: { onInvalid: 'code-block' }, isValid, onInvalid },
        path,
      );
      expect(out).not.toContain('mermaid-figure');
      expect(out).toContain('<code class="language-mermaid">');
      expect(isValid).toHaveBeenCalledWith(source);
      expect(onInvalid).toHaveBeenCalledTimes(1);
      expect(onInvalid).toHaveBeenCalledWith({ file: path, line: 3 });
    });

    describe('reports the line in the file when only its body was compiled', () => {
      // Astro hands a content collection's Markdown to the processor without its frontmatter.
      const frontmatter = '---\ntitle: Post\n---\n\n';
      let dir: string;
      let file: string;
      beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'amk-remark-line-'));
        file = join(dir, 'post.md');
        writeFileSync(file, frontmatter + markdown);
      });
      afterEach(() => rmSync(dir, { recursive: true, force: true }));

      it.each([
        ['the body', () => markdown, 7],
        ['the whole file', () => frontmatter + markdown, 7],
      ])('when the processor was given %s', async (_name, compiled, line) => {
        const onInvalid = vi.fn();
        await html(
          compiled(),
          { validate: { onInvalid: 'code-block' }, isValid: async () => false, onInvalid },
          file,
        );
        expect(onInvalid).toHaveBeenCalledWith({ file, line });
      });

      it.each([
        ['the file and the body both CRLF', true, true],
        ['a CRLF file and an LF body', true, false],
      ])('finds the line with %s', async (_name, fileCrlf, bodyCrlf) => {
        const crlf = (text: string) => text.replace(/\n/g, '\r\n');
        writeFileSync(file, fileCrlf ? crlf(frontmatter + markdown) : frontmatter + markdown);
        const compiled = bodyCrlf ? crlf(markdown) : markdown;
        const onInvalid = vi.fn();
        await html(
          compiled,
          { validate: { onInvalid: 'code-block' }, isValid: async () => false, onInvalid },
          file,
        );
        expect(onInvalid).toHaveBeenCalledWith({ file, line: 7 });
      });

      it('keeps the processor line when the body is not in the file', async () => {
        writeFileSync(file, '---\ntitle: Other\n---\n\nSomething else entirely.\n');
        const compiled = markdown;
        const onInvalid = vi.fn();
        await html(
          compiled,
          { validate: { onInvalid: 'code-block' }, isValid: async () => false, onInvalid },
          file,
        );
        expect(onInvalid).toHaveBeenCalledWith({ file, line: 3 });
      });

      it('keeps the processor line when the file cannot be read', async () => {
        const onInvalid = vi.fn();
        const missing = join(dir, 'missing.md');
        await html(
          markdown,
          { validate: { onInvalid: 'code-block' }, isValid: async () => false, onInvalid },
          missing,
        );
        expect(onInvalid).toHaveBeenCalledWith({ file: missing, line: 3 });
      });
    });

    it('warns on the console by default', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await html(
        markdown,
        { validate: { onInvalid: 'code-block' }, isValid: async () => false },
        path,
      );
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`${path}:3`));
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^\[astro-mermaid-kit\] invalid /));
      warn.mockRestore();
    });

    it('builds the figure when the fence is valid', async () => {
      const onInvalid = vi.fn();
      const out = await html(markdown, {
        validate: { onInvalid: 'code-block' },
        isValid: async () => true,
        onInvalid,
      });
      expect(out).toContain('mermaid-figure');
      expect(onInvalid).not.toHaveBeenCalled();
    });

    it('keeps the valid fences and leaves the invalid one when they are mixed', async () => {
      const doc = [
        fence('mermaid', 'good one'),
        fence('mermaid', 'bad'),
        fence('mermaid', 'good two'),
      ].join('\n\n');
      const tree = await hast(doc, {
        validate: { onInvalid: 'code-block' },
        isValid: async (s) => s !== 'bad',
        onInvalid: () => {},
      });
      expect(elements(tree, 'pre', 'mermaid').map(textOf)).toEqual(['good one', 'good two']);
    });

    it("rejects the run with onInvalid: 'error', naming mermaid, the file and the line", async () => {
      const run = html(
        markdown,
        { validate: { onInvalid: 'error' }, isValid: async () => false },
        path,
      );
      await expect(run).rejects.toThrow(/mermaid.*post\.md:3/);
    });
  });
});

/** The `hProperties` of a figure node, as properties. */
function hProps(node: Node): Record<string, unknown> {
  return (
    (node as unknown as { data?: { hProperties?: Record<string, unknown> } }).data?.hProperties ??
    {}
  );
}
