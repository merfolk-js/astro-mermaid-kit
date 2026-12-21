import { diagramMeta, diagramName, enlargeButtonAttributes } from './diagram-meta.js';
import { separatorAfter } from './captions.js';
import type { CaptionWording } from './captions.js';
import type { FenceMeta } from './fence-meta.js';
import { inlineText, parseInline } from './inline-markdown.js';
import { layoutAttributes } from './layout.js';
import type { ResolvedOptions } from './options.js';

/** A Markdown-tree node. `data.hName` / `data.hProperties` turn it into HTML. */
export interface FigureNode {
  type: string;
  [key: string]: unknown;
}

/** The parts of the figure that depend on the pipeline (Sätteri or remark) and highlighter. */
export interface FigureSlots {
  /** The text inside `pre.mermaid`. */
  diagramSource(source: string): FigureNode;
  /** The children of `div.mermaid-source`. */
  sourceView(source: string): FigureNode[];
}

export type FigureOptions = Pick<
  ResolvedOptions,
  'captions' | 'captionWording' | 'lightbox' | 'sourceView' | 'figureClasses'
>;

/** A node that renders as `<tag ...properties>` around its children. */
const element = (
  tag: string,
  properties: Record<string, unknown>,
  children: FigureNode[],
): FigureNode => ({
  type: `mermaid-${tag}`,
  data: { hName: tag, hProperties: properties },
  children,
});

const text = (value: string): FigureNode => ({ type: 'text', value });

const externalLink = (url: string, children: FigureNode[]): FigureNode => ({
  type: 'link',
  url,
  data: { hProperties: { target: '_blank', rel: 'noreferrer noopener' } },
  children,
});

/** The generated part: "A `flowchart` in Mermaid", with its links. */
function generatedCaption(source: string, wording: CaptionWording): FigureNode[] {
  const { label, docUrl, article, before, keyword, after } = diagramMeta(source, wording.types);
  // "A user `journey`", "A `kanban` board": the exact keyword is code, the words around it
  // keep the caption descriptive. Unknown types read "A diagram".
  const typeText: FigureNode[] = keyword
    ? [
        ...(before ? [text(before)] : []),
        { type: 'inlineCode', value: keyword },
        ...(after ? [text(after)] : []),
      ]
    : [text(label)];
  return [
    text(`${article} `),
    externalLink(docUrl, typeText),
    ...(wording.mermaidLink
      ? [text(' in '), externalLink('https://mermaid.js.org/intro/', [text('Mermaid')])]
      : []),
  ];
}

const span = (name: string, children: FigureNode[]): FigureNode =>
  element('span', { className: [`mermaid-caption-${name}`] }, children);

/**
 * The caption paragraph, or nothing. Without a written caption it is the generated one, as it
 * always was. With one, each part is in a span of its own (`mermaid-caption-text`,
 * `mermaid-caption-separator`, `mermaid-caption-type`), so a site's CSS can restyle or break
 * them; `wording` says which parts show and in what order.
 */
function buildCaption(
  source: string,
  figureClasses: string[],
  wording: CaptionWording,
  written: string | undefined,
  layout: Record<string, string>,
): FigureNode | undefined {
  const authored = written?.trim() ? parseInline(written.trim()) : [];
  const showGenerated =
    wording.generated === 'always' || (wording.generated !== 'never' && authored.length === 0);
  let children: FigureNode[];
  if (authored.length === 0) {
    if (!showGenerated) return undefined;
    children = generatedCaption(source, wording);
  } else if (!showGenerated) {
    children = [span('text', authored)];
  } else {
    const writtenFirst = wording.order === 'written-first';
    const separator = writtenFirst
      ? separatorAfter(inlineText(authored), wording.separator)
      : wording.separator;
    const parts = [span('text', authored), span('type', generatedCaption(source, wording))];
    if (!writtenFirst) parts.reverse();
    children = [parts[0]!, ...(separator ? [span('separator', [text(separator)])] : []), parts[1]!];
  }
  return {
    type: 'paragraph',
    data: { hProperties: { className: ['mermaid-caption', ...figureClasses], ...layout } },
    children,
  };
}

/**
 * The nodes that replace a `mermaid` fence: a `div.mermaid-figure` holding the diagram, its
 * Enlarge button and a hidden copy of the source, then a caption paragraph. Each part the
 * options turn off is left out. `meta` is what the fence line set for this diagram. The markup is
 * built from nodes, never an HTML string, so the pipeline escapes the source and the caption.
 */
export function buildFigure(
  source: string,
  options: FigureOptions,
  slots: FigureSlots,
  meta: FenceMeta = {},
): FigureNode[] {
  const { label } = diagramMeta(source, options.captionWording.types);
  // The figure and its caption share the width and the side, so they stay together.
  const layout = layoutAttributes(meta);
  // The written caption shows whenever captions are on, whatever `generated` says.
  const written = options.captions && meta.caption?.trim() ? parseInline(meta.caption.trim()) : [];
  const children: FigureNode[] = [
    element(
      'pre',
      {
        className: ['mermaid'],
        'data-diagram': source,
        'data-name': diagramName(label, inlineText(written)),
      },
      [slots.diagramSource(source)],
    ),
  ];
  if (options.lightbox) children.push(element('button', enlargeButtonAttributes(label), []));
  // Only the lightbox's </> button shows the source view, so it goes with the lightbox.
  if (options.lightbox && options.sourceView !== false) {
    children.push(
      element('div', { className: ['mermaid-source'], hidden: true }, slots.sourceView(source)),
    );
  }
  const figure = element(
    'div',
    { className: ['mermaid-figure', ...options.figureClasses], ...layout },
    children,
  );
  const caption = options.captions
    ? buildCaption(source, options.figureClasses, options.captionWording, meta.caption, layout)
    : undefined;
  return caption ? [figure, caption] : [figure];
}
