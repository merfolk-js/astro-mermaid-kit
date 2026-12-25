/**
 * Map a mermaid diagram's leading keyword to:
 * - `label`: a spoken name for the diagram ("kanban board"), used for the
 *   Enlarge button's accessible name;
 * - `before` / `after`: words placed around the keyword in the caption, so the
 *   exact keyword shows as code while the caption stays descriptive
 *   ("A Mermaid `kanban` board", "A Mermaid user `journey`");
 * - `slug`: its Mermaid syntax-reference page (https://mermaid.js.org/syntax/<slug>.html).
 *
 * Shared by the Markdown adapters (through `buildFigure` in figure.ts) and the
 * `<MermaidDiagram>` component (MermaidDiagram.astro in the Astro package), so both produce
 * identical captions.
 */
interface DiagramType {
  label: string;
  slug: string;
  before?: string;
  after?: string;
  /** Override "A"/"An" when the first letter misleads ("user", "xychart"). */
  article?: 'A' | 'An';
  /** The same for the spoken label ("user journey", "XY chart"). */
  labelArticle?: 'A' | 'An';
}

const DIAGRAM_TYPES: Record<string, DiagramType> = {
  flowchart: { label: 'flowchart', slug: 'flowchart' },
  graph: { label: 'flowchart', slug: 'flowchart', after: ' flowchart' },
  sequencediagram: { label: 'sequence diagram', slug: 'sequenceDiagram' },
  classdiagram: { label: 'class diagram', slug: 'classDiagram' },
  statediagram: { label: 'state diagram', slug: 'stateDiagram' },
  erdiagram: { label: 'entity-relationship diagram', slug: 'entityRelationshipDiagram' },
  journey: {
    label: 'user journey',
    slug: 'userJourney',
    before: 'user ',
    article: 'A',
    labelArticle: 'A',
  },
  gantt: { label: 'Gantt chart', slug: 'gantt', after: ' chart' },
  pie: { label: 'pie chart', slug: 'pie', after: ' chart' },
  quadrantchart: { label: 'quadrant chart', slug: 'quadrantChart' },
  requirementdiagram: { label: 'requirement diagram', slug: 'requirementDiagram' },
  gitgraph: { label: 'Git graph', slug: 'gitgraph' },
  c4context: { label: 'C4 diagram', slug: 'c4', after: ' diagram' },
  c4container: { label: 'C4 diagram', slug: 'c4', after: ' diagram' },
  c4component: { label: 'C4 diagram', slug: 'c4', after: ' diagram' },
  c4dynamic: { label: 'C4 diagram', slug: 'c4', after: ' diagram' },
  c4deployment: { label: 'C4 diagram', slug: 'c4', after: ' diagram' },
  mindmap: { label: 'mindmap', slug: 'mindmap' },
  timeline: { label: 'timeline', slug: 'timeline' },
  zenuml: { label: 'ZenUML sequence diagram', slug: 'zenuml', after: ' sequence diagram' },
  sankey: { label: 'Sankey diagram', slug: 'sankey', after: ' diagram' },
  xychart: {
    label: 'XY chart',
    slug: 'xyChart',
    after: ' chart',
    article: 'An',
    labelArticle: 'An',
  },
  block: { label: 'block diagram', slug: 'block', after: ' diagram' },
  packet: { label: 'packet diagram', slug: 'packet', after: ' diagram' },
  kanban: { label: 'kanban board', slug: 'kanban', after: ' board' },
  architecture: { label: 'architecture diagram', slug: 'architecture', after: ' diagram' },
  radar: { label: 'radar chart', slug: 'radar', after: ' chart' },
  treemap: { label: 'treemap', slug: 'treemap' },
  agentflow: { label: 'agent flow diagram', slug: 'agentflow', after: ' diagram' },
  cynefin: { label: 'Cynefin diagram', slug: 'cynefin', after: ' diagram' },
  eventmodeling: { label: 'event modeling diagram', slug: 'eventmodeling', after: ' diagram' },
  ishikawa: { label: 'Ishikawa diagram', slug: 'ishikawa', after: ' diagram' },
  json: { label: 'JSON diagram', slug: 'json', after: ' diagram' },
  // Drawn by the same diagram as `json`, and documented on its page.
  yaml: { label: 'YAML diagram', slug: 'json', after: ' diagram' },
  // Also `railroad-ebnf`, `railroad-abnf` and `railroad-peg`: the key is the part before the `-`.
  railroad: { label: 'railroad diagram', slug: 'railroad', after: ' diagram' },
  treeview: { label: 'tree view', slug: 'treeView', after: ' diagram' },
  usecase: {
    label: 'use case diagram',
    slug: 'usecase',
    after: ' diagram',
    article: 'A',
    labelArticle: 'A',
  },
  venn: { label: 'Venn diagram', slug: 'venn', after: ' diagram' },
  wardley: { label: 'Wardley map', slug: 'wardley', after: ' map' },
};

/** "An" before a vowel, else "A". */
export function articleFor(word: string): 'A' | 'An' {
  return /^[aeiou]/i.test(word) ? 'An' : 'A';
}

export const SYNTAX_REFERENCE_URL = 'https://mermaid.js.org/intro/syntax-reference.html';

/**
 * One diagram type's wording, as the figure, the component and the feed use it. The built-in
 * table below, merged with a site's `captions.types`, is a `Record<string, CaptionType>` keyed by
 * the keyword's base name. Plain data, so it can travel in the build-state file.
 */
export interface CaptionType {
  /** Spoken name: the Enlarge button's label and the feed's alt text. */
  label: string;
  docUrl: string;
  before?: string;
  after?: string;
  /** The caption's "A"/"An"; chosen from the words before the keyword when unset. */
  article?: 'A' | 'An';
  /** The spoken label's "A"/"An", for the feed's alt and link text. Always set when resolved. */
  labelArticle: 'A' | 'An';
}

export type CaptionTypes = Record<string, CaptionType>;

/** The kit's own table, keyed as `typeKey` keys a keyword. */
export const BUILT_IN_TYPES: CaptionTypes = Object.fromEntries(
  Object.entries(DIAGRAM_TYPES).map(([name, { slug, labelArticle, ...type }]) => [
    name,
    {
      ...type,
      docUrl: `https://mermaid.js.org/syntax/${slug}.html`,
      labelArticle: labelArticle ?? articleFor(type.label),
    },
  ]),
);

/**
 * The table key for a keyword: its base name, lower case, without a `-beta` or `-v2` suffix
 * (`stateDiagram-v2` is `statediagram`).
 */
export function typeKey(keyword: string): string {
  return keyword.split('-')[0]?.toLowerCase() ?? '';
}

export interface DiagramMeta {
  /** Spoken name, for the Enlarge button. */
  label: string;
  docUrl: string;
  /** "A" or "An", for the caption's first visible word when it leaves out "Mermaid". */
  article: 'A' | 'An';
  /** "A" or "An" before the spoken label, for feed alt and link text. */
  labelArticle: 'A' | 'An';
  /** Caption words before the keyword, e.g. "user ". */
  before: string;
  /** The exact keyword from the source (shown as code), or "" for an unknown type. */
  keyword: string;
  /** Caption words after the keyword, e.g. " board". */
  after: string;
}

const UNKNOWN: DiagramMeta = {
  label: 'diagram',
  docUrl: SYNTAX_REFERENCE_URL,
  article: 'A',
  labelArticle: 'A',
  before: '',
  keyword: '',
  after: '',
};

/**
 * The source's lines after a leading YAML frontmatter block (`---` ... `---`), which Mermaid
 * reads as config. Undefined when the block is never closed.
 */
function linesAfterFrontmatter(source: string): string[] | undefined {
  const lines = source.split('\n');
  const first = lines.findIndex((line) => line.trim() !== '');
  if (first === -1 || lines[first]!.trim() !== '---') return lines;
  const close = lines.findIndex((line, i) => i > first && line.trim() === '---');
  return close === -1 ? undefined : lines.slice(close + 1);
}

/**
 * Resolve caption parts and the doc URL from mermaid source's first real line, from `types`:
 * the kit's own table by default, or the site's merged table (`captionWording.types`).
 */
export function diagramMeta(source: string, types: CaptionTypes = BUILT_IN_TYPES): DiagramMeta {
  const lines = linesAfterFrontmatter(source);
  if (!lines) return UNKNOWN;
  for (const raw of lines) {
    const line = raw.trim();
    // Skip blank lines and `%%{init}%%` directives / `%%` comments.
    if (!line || line.startsWith('%%')) continue;
    // The keyword as written (`stateDiagram-v2`, `xychart-beta`), and its base
    // name for the lookup (`statediagram`, `xychart`).
    const keyword = line.split(/[\s({:;]/)[0] ?? '';
    const name = typeKey(keyword);
    // Own keys only: `constructor` or `__proto__` must not find Object.prototype's members.
    if (!Object.hasOwn(types, name)) return UNKNOWN;
    const type = types[name]!;
    const before = type.before ?? '';
    return {
      label: type.label,
      docUrl: type.docUrl,
      article: type.article ?? articleFor(before || keyword),
      labelArticle: type.labelArticle,
      before,
      keyword,
      after: type.after ?? '',
    };
  }
  return UNKNOWN;
}

/**
 * Attributes of the button that opens a diagram in the lightbox (see src/client/lightbox.ts),
 * named after the diagram's type. The button sits in the diagram's top-right corner and stays
 * hidden until Mermaid has drawn the diagram; its icon comes from CSS. Plain attribute names,
 * so `buildFigure` can pass them to the Markdown processors as `hProperties` and the
 * `<MermaidDiagram>` component can spread them onto a `<button>`. Both escape the values
 * themselves.
 */
export function enlargeButtonAttributes(label: string): Record<string, string> {
  return {
    type: 'button',
    class: 'mermaid-enlarge',
    'aria-haspopup': 'dialog',
    'data-label': label,
    'aria-label': `Enlarge ${label}`,
  };
}

/**
 * The diagram named in words, with its article: "A sequence diagram", "An XY chart", "A
 * diagram". For feed alt text and link text, where the keyword cannot be shown as code.
 */
export function spokenText(meta: DiagramMeta): string {
  return `${meta.labelArticle} ${meta.label}`;
}

/**
 * Accessible name and description declared in the source with `accTitle:` and
 * `accDescr:` (single line, or a `{ ... }` block), joined with ". ".
 * Returns undefined when the source declares neither.
 */
export function accessibleText(source: string): string | undefined {
  const title = /^\s*accTitle\s*:(.*)$/m.exec(source)?.[1];
  const description =
    /^\s*accDescr\s*\{([^}]*)\}/m.exec(source)?.[1] ?? /^\s*accDescr\s*:(.*)$/m.exec(source)?.[1];
  const parts = [title, description]
    .map((part) => part?.replace(/\s+/g, ' ').trim())
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join('. ') : undefined;
}

/**
 * The accessible name the browser runtime gives a drawn diagram whose source has no `accTitle`
 * (see `nameDiagram` in src/client/render.ts). The figure carries it on `pre.mermaid` as
 * `data-name`. It is the diagram's type, capitalised ("Sequence diagram"), after the written
 * caption when one shows ("Login flow, sequence diagram"), so the name says both what the
 * diagram is about and what kind of picture it is.
 */
export function diagramName(label: string, written = ''): string {
  const caption = written.replace(/\s+/g, ' ').trim();
  const capitalised = label.charAt(0).toUpperCase() + label.slice(1);
  if (!caption) return capitalised;
  // After a sentence the type starts a new one; after other punctuation a comma would double it.
  if (/[.!?]$/.test(caption)) return `${caption} ${capitalised}`;
  let end = caption.length;
  while (end > 0 && ',;: '.includes(caption[end - 1]!)) end--;
  return `${caption.slice(0, end)}, ${label}`;
}
