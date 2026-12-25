import type { Nodes } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { select } from 'hast-util-select';
import { describe, expect, it } from 'vitest';
import { figureHtml } from './figure-html.js';
import type { FigureNode } from './figure.js';
import { parseInline } from './inline-markdown.js';

const element = (
  tag: string,
  properties: Record<string, unknown>,
  children: FigureNode[] = [],
): FigureNode => ({
  type: `mermaid-${tag}`,
  data: { hName: tag, hProperties: properties },
  children,
});

const toString = (node: Nodes): string =>
  node.type === 'text'
    ? node.value
    : 'children' in node
      ? node.children.map(toString).join('')
      : '';

describe('figureHtml', () => {
  it('writes an element with its class list, attributes and children', () => {
    const node = element('div', { className: ['a', 'b'], 'data-name': 'X', hidden: true }, [
      element('button', { type: 'button' }),
    ]);
    expect(figureHtml([node])).toBe(
      '<div class="a b" data-name="X" hidden><button type="button"></button></div>',
    );
  });

  it('writes every inline node a caption can hold', () => {
    const children = parseInline('A `code` **strong *em*** [link](/a?b=1&c=2)') as FigureNode[];
    const paragraph = {
      type: 'paragraph',
      data: { hProperties: { className: ['mermaid-caption'] } },
      children,
    };
    expect(figureHtml([paragraph])).toBe(
      '<p class="mermaid-caption">A <code>code</code> <strong>strong <em>em</em></strong> ' +
        '<a href="/a?b=1&#x26;c=2">link</a></p>',
    );
  });

  it("keeps a link's own attributes next to its href", () => {
    const link = {
      type: 'link',
      url: 'https://example.com/',
      data: { hProperties: { target: '_blank' } },
      children: [{ type: 'text', value: 'x' }],
    };
    expect(figureHtml([link])).toBe('<a href="https://example.com/" target="_blank">x</a>');
  });

  it('percent-encodes a link target as remark-rehype does, keeping what is encoded already', () => {
    const [link] = parseInline('[menu](/café/%20)') as FigureNode[];
    expect(figureHtml([link!])).toBe('<a href="/caf%C3%A9/%20">menu</a>');
  });

  it('keeps the whitespace of the diagram source', () => {
    const value = '\nmindmap\n  root\n\t  tabbed  \n\n';
    const html = figureHtml([
      element('div', { 'data-diagram': value }, [{ type: 'mermaid-source', value }]),
    ]);
    const div = select('div', fromHtml(html, { fragment: true }))!;
    expect(div.properties.dataDiagram).toBe(value);
    expect(toString(div)).toBe(value);
  });

  it('escapes text and attribute values', () => {
    const value = `<script>alert("1")</script> & '--> {{ x }}`;
    const html = figureHtml([element('p', { title: value }, [{ type: 'text', value }])]);
    const tree = fromHtml(html, { fragment: true });
    expect(tree.children).toHaveLength(1);
    expect(select('script', tree)).toBeUndefined();
    expect(select('p', tree)!.properties.title).toBe(value);
    expect(toString(tree)).toBe(value);
  });

  it('writes a mermaid-html node as it is', () => {
    const html = '<pre class="shiki"><code><span>a</span></code></pre>';
    expect(figureHtml([element('div', {}, [{ type: 'mermaid-html', value: html }])])).toBe(
      `<div>${html}</div>`,
    );
  });

  it('throws on a node type it does not know, at any depth', () => {
    expect(() => figureHtml([{ type: 'code', value: 'x' }])).toThrow(/"code"/);
    expect(() => figureHtml([element('div', {}, [{ type: 'html', value: '<b>' }])])).toThrow(
      /"html"/,
    );
  });
});
