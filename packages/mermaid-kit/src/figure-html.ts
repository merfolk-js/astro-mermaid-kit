// The figure as an HTML string, for a pipeline that renders strings and has no Markdown tree to put
// nodes in, such as markdown-it. The nodes become hast, and hast-util-to-html escapes every text
// and attribute value.
import type { ElementContent, Properties } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { normalizeUri } from 'micromark-util-sanitize-uri';
import type { FigureNode } from './figure.js';

/** The inline and block nodes that have a tag of their own. */
const TAGS: Record<string, string> = {
  paragraph: 'p',
  strong: 'strong',
  emphasis: 'em',
};

/** One node as hast: what remark-rehype makes of it, so the adapters give the same HTML. */
function toHast(node: FigureNode): ElementContent {
  const { hName, hProperties } = (node.data ?? {}) as { hName?: string; hProperties?: Properties };
  const element = (
    tagName: string,
    properties: Properties = {},
    children = ((node.children ?? []) as FigureNode[]).map(toHast),
  ): ElementContent => ({
    type: 'element',
    tagName,
    properties: { ...properties, ...hProperties },
    children,
  });
  const value = node.value as string;

  if (hName !== undefined) return element(hName);
  const tag = TAGS[node.type];
  if (tag !== undefined) return element(tag);
  switch (node.type) {
    case 'text':
    case 'mermaid-source':
      return { type: 'text', value };
    case 'inlineCode':
      return element('code', {}, [{ type: 'text', value }]);
    case 'link':
      return element('a', { href: normalizeUri(node.url as string) });
    case 'mermaid-html':
      // hast has no type for HTML that is ready to write out; `raw` is hast-util-to-html's own.
      return { type: 'raw', value } as unknown as ElementContent;
    default:
      throw new Error(`astro-mermaid-kit: cannot write a "${node.type}" node as HTML`);
  }
}

/**
 * The nodes `buildFigure` returns, as HTML. A `mermaid-html` node's `value` is written as it is:
 * it is for a site's own highlighter output, never for text from the page. Throws on a node type it
 * does not know.
 */
export function figureHtml(nodes: FigureNode[]): string {
  // Only `mermaid-html` becomes a `raw` node, so nothing else gets past the escaping.
  return toHtml(nodes.map(toHast), { allowDangerousHtml: true });
}
