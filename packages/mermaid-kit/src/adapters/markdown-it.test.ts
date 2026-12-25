import type { Element, Nodes, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { select, selectAll } from 'hast-util-select';
import MarkdownIt from 'markdown-it';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { describe, expect, it, vi } from 'vitest';
import { markdownItMermaid } from './markdown-it.js';
import type { MarkdownItMermaidOptions } from './markdown-it.js';
import { remarkMermaid } from './remark.js';

const FLOWCHART = 'flowchart LR\n  A --> B';

/** A fence of tildes, so its info string can hold backticks. */
const fence = (info: string, source = FLOWCHART) => `~~~${info}\n${source}\n~~~\n`;

const render = (markdown: string, options?: MarkdownItMermaidOptions) =>
  new MarkdownIt().use(markdownItMermaid, options).render(markdown);

const viaRemark = async (markdown: string, options?: Parameters<typeof remarkMermaid>[0]) =>
  String(
    await unified()
      .use(remarkParse)
      .use(remarkMermaid, options ?? {})
      .use(remarkRehype)
      .use(rehypeStringify)
      .process(markdown),
  );

/** The HTML as a tree, without the line breaks remark-rehype puts between blocks. */
function parse(html: string): Root {
  const clean = (node: Nodes) => {
    delete node.position;
    if (!('children' in node)) return;
    if (!('tagName' in node && node.tagName === 'pre')) {
      node.children = node.children.filter(
        (child) => child.type !== 'text' || !/^\s*\n\s*$/.test(child.value),
      ) as typeof node.children;
    }
    node.children.forEach(clean);
  };
  const tree = fromHtml(html, { fragment: true });
  clean(tree);
  delete tree.data;
  return tree;
}

const textOf = (node: Nodes): string =>
  node.type === 'text' ? node.value : 'children' in node ? node.children.map(textOf).join('') : '';

const get = (selector: string, html: string): Element => {
  const found = select(selector, parse(html));
  if (!found) throw new Error(`no ${selector} in ${html}`);
  return found;
};

describe('markdownItMermaid', () => {
  describe('gives the same HTML as remarkMermaid', () => {
    const cases: [name: string, markdown: string, options?: MarkdownItMermaidOptions][] = [
      ['a flowchart', fence('mermaid')],
      ['spaces around the info string', fence('  mermaid   width=400  ')],
      [
        'a written caption with inline Markdown and a link',
        fence(
          'mermaid caption="The *login* **flow**, `v2`: [docs](https://example.com/a?b=1&c=é)"',
        ),
      ],
      ['a caption with character references', fence('mermaid caption="Tom &amp; Ann &lt;3"')],
      ['a caption with a Markdown escape', fence('mermaid caption="2 \\* 3 \\\\* 4"')],
      ['width and align', fence('mermaid width=60% align="left"')],
      ['captions: false', fence('mermaid caption="Login"'), { captions: false }],
      [
        'caption wording',
        fence('mermaid caption="Login"'),
        { captions: { generated: 'unless-written' } },
      ],
      ['lightbox: false', fence('mermaid'), { lightbox: false }],
      ['custom langs', fence('mmd') + fence('mermaid'), { langs: ['mmd'] }],
      ['figureClasses', fence('mermaid'), { figureClasses: ['not-content', 'wide'] }],
      ['blank lines around the source', fence('mermaid', `\n${FLOWCHART}\n\n`)],
      ['an empty fence', '~~~mermaid\n~~~\n'],
      ['a fence in a list item', `- item\n\n  ${fence('mermaid').replaceAll('\n', '\n  ')}`],
      ['a source marked as a copy', fence('mermaid diagram-source')],
      ['a fence left as code', fence('mermaid code') + fence('mermaid')],
      ['a fence left as code, with more on its line', fence('mermaid  code   width=400')],
      ['the word code written with a character reference', fence('mermaid c&#111;de')],
      ['the word diagram written with an escape', fence('mermaid dia\\gram'), { fences: 'marked' }],
      ['a title in square brackets with the word in it', fence('mermaid [a code sample]')],
      ['a fence marked as a diagram', fence('mermaid diagram caption="Login" width=400')],
      [
        "fences: 'marked'",
        fence('mermaid') + fence('mermaid diagram') + fence('mermaid code'),
        { fences: 'marked' },
      ],
      [
        "fences: 'marked' with custom langs",
        fence('mmd diagram') + fence('mmd') + fence('mermaid diagram'),
        { fences: 'marked', langs: ['mmd'] },
      ],
    ];
    it.each(cases)('%s', async (_name, markdown, options = {}) => {
      const { sourceView: _, attributes: __, ...shared } = options;
      const expected = await viaRemark(markdown, { ...shared, sourceView: 'plain' });
      expect(parse(render(markdown, { ...options, sourceView: 'plain' }))).toEqual(parse(expected));
    });
  });

  describe('a fence left as code', () => {
    it('is an ordinary code block with no figure', () => {
      const html = render(fence('mermaid code'));
      expect(html).toBe(
        '<pre><code class="language-mermaid">flowchart LR\n  A --&gt; B\n</code></pre>\n',
      );
    });

    it("goes to the site's highlighter without the word, and with the rest of its line", () => {
      const highlight = vi.fn(() => '');
      const md = new MarkdownIt({ highlight }).use(markdownItMermaid, { sourceView: false });
      md.render(fence('mermaid code') + fence('mermaid {1,2}  code title="a b"'));
      expect(highlight.mock.calls).toEqual([
        [`${FLOWCHART}\n`, 'mermaid', ''],
        [`${FLOWCHART}\n`, 'mermaid', '{1,2} title="a b"'],
      ]);
    });

    it('takes off a word written with a character reference, which the highlighter would decode', () => {
      const highlight = vi.fn(() => '');
      const md = new MarkdownIt({ highlight });
      // The rule before the plugin's: it gets the line the plugin hands on.
      const seen: string[] = [];
      const fenceRule = md.renderer.rules.fence!;
      md.renderer.rules.fence = (tokens, idx, ...rest) => {
        seen.push(tokens[idx]!.info);
        return fenceRule(tokens, idx, ...rest);
      };
      md.use(markdownItMermaid, { sourceView: false });
      md.render(
        fence('mermaid c&#111;de') +
          fence('mermaid c&#111;de title="R&amp;D \\ a\\*b"') +
          fence('mermaid code title="R&amp;D \\ a\\*b"'),
      );
      // Decoded, the line the highlighter gets has neither the word nor a character changed.
      expect(highlight.mock.calls).toEqual([
        [`${FLOWCHART}\n`, 'mermaid', ''],
        [`${FLOWCHART}\n`, 'mermaid', 'title="R&D \\ a*b"'],
        [`${FLOWCHART}\n`, 'mermaid', 'title="R&D \\ a*b"'],
      ]);
      // A line with the word as written goes on as written, without it.
      expect(seen[2]).toBe('mermaid title="R&amp;D \\ a\\*b"');
      expect(seen[0]).toBe('mermaid');
    });

    it('reads a quoted string written with character references as the highlighter will', () => {
      const highlight = vi.fn(() => '');
      const md = new MarkdownIt({ highlight }).use(markdownItMermaid, { sourceView: false });
      // Decoded, `diagram` is inside the quoted title, so the fence has `code` alone. As written,
      // the title is not quoted, and the line would read as having both words.
      md.render(fence('mermaid code title=&quot;the diagram source&quot;'));
      expect(highlight.mock.calls).toEqual([
        [`${FLOWCHART}\n`, 'mermaid', 'title="the diagram source"'],
      ]);
    });

    it('goes to a fence rule added before the plugin, with the same line', () => {
      const md = new MarkdownIt();
      const seen: string[] = [];
      const fenceRule = md.renderer.rules.fence!;
      md.renderer.rules.fence = (tokens, idx, ...rest) => {
        seen.push(tokens[idx]!.info);
        return fenceRule(tokens, idx, ...rest);
      };
      md.use(markdownItMermaid, { fences: 'marked' });
      md.render(fence('mermaid') + fence('mermaid diagram') + fence('mermaid code wrap'));
      expect(seen).toEqual(['mermaid', 'mermaid wrap']);
    });

    it('is planned again when the same tokens are rendered again', () => {
      const md = new MarkdownIt().use(markdownItMermaid);
      const tokens = md.parse(fence('mermaid code'), {});
      const first = md.renderer.render(tokens, md.options, {});
      expect(tokens.find((token) => token.type === 'fence')!.info).toBe('mermaid code');
      expect(md.renderer.render(tokens, md.options, {})).toBe(first);
      expect(first).not.toContain('mermaid-figure');
    });

    it('fails the page on a fence with both words', () => {
      expect(() => render(fence('mermaid diagram code'))).toThrow(
        /a fence has both code and diagram/,
      );
    });

    it('leaves the words on a fence in another language', () => {
      const highlight = vi.fn(() => '');
      new MarkdownIt({ highlight }).use(markdownItMermaid).render(fence('js code diagram'));
      expect(highlight.mock.calls).toEqual([[`${FLOWCHART}\n`, 'js', 'code diagram']]);
    });

    it('throws on a fences option that is not a mode', () => {
      expect(() => render(fence('mermaid'), { fences: 'some' as never })).toThrow(
        /fences must be 'all' or 'marked'/,
      );
    });
  });

  it('escapes the diagram and the caption, and keeps both exactly', () => {
    const hostile = '<script>alert("1")</script> & --> {{ x }}';
    const source = `flowchart LR\n  A["${hostile}"] --> B`;
    const html = render(fence(`mermaid caption='${hostile}'`, source));
    expect(select('script', parse(html))).toBeUndefined();
    const pre = get('pre.mermaid', html);
    expect(pre.properties.dataDiagram).toBe(source);
    expect(textOf(pre)).toBe(source);
    expect(textOf(get('.mermaid-source code', html))).toBe(source);
    expect(textOf(get('.mermaid-caption-text', html))).toBe(hostile);
  });

  it("keeps a mindmap's indentation", () => {
    const source = 'mindmap\n  root\n    child\n\t  tabbed';
    const pre = get('pre.mermaid', render(fence('mermaid', source)));
    expect(pre.properties.dataDiagram).toBe(source);
    expect(textOf(pre)).toBe(source);
  });

  describe('sourceView', () => {
    const view = (
      highlight: ((source: string, lang: string, attrs: string) => string) | null,
      options?: MarkdownItMermaidOptions,
    ) => {
      const md = new MarkdownIt({ highlight }).use(markdownItMermaid, options);
      return get('.mermaid-source', md.render(fence('mermaid width=400')));
    };

    it("is the highlighter's HTML when that is a <pre>", () => {
      const highlight = vi.fn(() => '<pre class="shiki"><code><span>hi</span></code></pre>');
      const source = view(highlight);
      expect(highlight.mock.calls).toEqual([[FLOWCHART, 'mermaid', '']]);
      expect(select('pre.shiki > code > span', source)).toBeDefined();
      expect(selectAll('pre', source)).toHaveLength(1);
    });

    it('asks for mermaid whatever the language of the fence', () => {
      const highlight = vi.fn(() => '');
      new MarkdownIt({ highlight }).use(markdownItMermaid, { langs: ['mmd'] }).render(fence('mmd'));
      expect(highlight.mock.calls).toEqual([[FLOWCHART, 'mermaid', '']]);
    });

    it('uses the highlighter set after the plugin', () => {
      const md = new MarkdownIt().use(markdownItMermaid);
      md.options.highlight = () => '<pre class="late"></pre>';
      expect(select('pre.late', parse(md.render(fence('mermaid'))))).toBeDefined();
    });

    it.each([
      ['there is no highlighter', null],
      ['it returns nothing', () => ''],
      ['it returns something other than a <pre>', () => '<span>hi</span>'],
    ])('is the escaped source in code.language-mermaid when %s', (_name, highlight) => {
      const source = view(highlight);
      const code = select('pre > code', source)!;
      expect(code.properties.className).toEqual(['language-mermaid']);
      expect(textOf(source)).toBe(FLOWCHART);
    });

    it("'plain' has no class and does not ask the highlighter", () => {
      const highlight = vi.fn(() => '<pre></pre>');
      const code = select('pre > code', view(highlight, { sourceView: 'plain' }))!;
      expect(code.properties).toEqual({});
      expect(textOf(code)).toBe(FLOWCHART);
      expect(highlight).not.toHaveBeenCalled();
    });

    it('is left out with false, and with lightbox: false', () => {
      for (const options of [{ sourceView: false }, { lightbox: false }] as const) {
        const tree = parse(render(fence('mermaid'), options));
        expect(select('.mermaid-figure', tree)).toBeDefined();
        expect(select('.mermaid-source', tree)).toBeUndefined();
      }
    });
  });

  describe('other code', () => {
    it('goes to the fence rule that was there before, with the same arguments', () => {
      const md = new MarkdownIt();
      const previous = vi.fn((..._args: unknown[]) => '<custom>');
      md.renderer.rules.fence = previous;
      md.use(markdownItMermaid);
      const tokens = md.parse(`${fence('js')}${fence('mermaid')}`, {});
      const env = {};
      const html = md.renderer.render(tokens, md.options, env);
      expect(html).toMatch(/^<custom><div class="mermaid-figure">/);
      expect(previous.mock.calls).toEqual([[tokens, 0, md.options, env, md.renderer]]);
    });

    it('still reaches the highlighter', () => {
      const highlight = vi.fn(() => '<pre class="hl"></pre>');
      const html = new MarkdownIt({ highlight })
        .use(markdownItMermaid)
        .render(fence('js {1,3}', 'let a;'));
      expect(html).toBe('<pre class="hl"></pre>\n');
      expect(highlight.mock.calls).toEqual([['let a;\n', 'js', '{1,3}']]);
    });

    it('is the same as without the plugin', () => {
      const markdown = `${fence('js', 'a < b')}${fence('', 'plain')}\n    mermaid\n\n${fence('mermaidx')}`;
      expect(render(markdown)).toBe(new MarkdownIt().render(markdown));
    });
  });

  it('puts attributes on the figure and the caption only', () => {
    const html = render(fence('mermaid'), { attributes: { 'v-pre': '', 'data-kind': 'a "b"' } });
    const marked = selectAll('[v-pre]', parse(html));
    expect(marked.map((node) => node.properties.className)).toEqual([
      ['mermaid-figure'],
      ['mermaid-caption'],
    ]);
    for (const node of marked) expect(node.properties.dataKind).toBe('a "b"');
  });

  it('throws on validate, which needs an async pipeline', () => {
    const md = new MarkdownIt();
    expect(() =>
      md.use(markdownItMermaid, { validate: { onInvalid: 'error' } } as MarkdownItMermaidOptions),
    ).toThrow(/markdownItMermaid does not support validate.*synchronous/);
  });
});
