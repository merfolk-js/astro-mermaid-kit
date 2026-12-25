import { describe, expect, it } from 'vitest';
import { isResolvedWording, resolveCaptions, separatorAfter } from './captions.js';
import { BUILT_IN_TYPES, diagramMeta, spokenText } from './diagram-meta.js';

/** How a written caption and the generated one share the line, by default. */
const LAYOUT = { generated: 'always', order: 'generated-first', separator: ': ' };

describe('resolveCaptions', () => {
  it.each([undefined, true])('%j: captions on, the built-in table, the word Mermaid', (option) => {
    expect(resolveCaptions(option)).toEqual({
      captions: true,
      captionWording: { mermaid: true, types: BUILT_IN_TYPES, ...LAYOUT },
    });
  });

  it('false: captions off, the built-in table still names diagrams', () => {
    expect(resolveCaptions(false)).toEqual({
      captions: false,
      captionWording: { mermaid: true, types: BUILT_IN_TYPES, ...LAYOUT },
    });
  });

  it('an object turns captions on, with mermaid as given', () => {
    const { captions, captionWording } = resolveCaptions({ mermaid: false });
    expect(captions).toBe(true);
    expect(captionWording.mermaid).toBe(false);
    expect(captionWording.types).toEqual(BUILT_IN_TYPES);
  });

  it('keeps generated, order and separator as given', () => {
    const { captionWording } = resolveCaptions({
      generated: 'unless-written',
      order: 'written-first',
      separator: ' / ',
    });
    expect(captionWording).toMatchObject({
      generated: 'unless-written',
      order: 'written-first',
      separator: ' / ',
    });
    expect(resolveCaptions({ separator: '' }).captionWording.separator).toBe('');
  });

  it('separates with a full stop when the written caption comes first, unless told otherwise', () => {
    const separator = (option: object) => resolveCaptions(option).captionWording.separator;
    expect(separator({ order: 'written-first' })).toBe('. ');
    expect(separator({ order: 'generated-first' })).toBe(': ');
    expect(separator({ order: 'written-first', separator: ' / ' })).toBe(' / ');
  });

  it.each([
    [{ generated: 'sometimes' }, /captions\.generated must be/],
    [{ generated: true }, /captions\.generated must be/],
    [{ order: 'first' }, /captions\.order must be/],
    [{ separator: 1 }, /captions\.separator must be a string/],
  ])('throws on %j', (option, message) => {
    expect(() => resolveCaptions(option)).toThrow(message);
  });

  it('overrides only the fields a built-in entry gives, keeping the rest', () => {
    const { types } = resolveCaptions({
      types: { kanban: { label: 'task board' } },
    }).captionWording;
    expect(types.kanban).toEqual({ ...BUILT_IN_TYPES.kanban, label: 'task board' });
    expect(types.flowchart).toEqual(BUILT_IN_TYPES.flowchart);
  });

  it('chooses the label article again when the label changes, unless given', () => {
    const relabel = (given: object) =>
      resolveCaptions({ types: { xychart: given } }).captionWording.types.xychart!;
    expect(BUILT_IN_TYPES.xychart!.labelArticle).toBe('An');
    expect(relabel({ label: 'line chart' }).labelArticle).toBe('A');
    expect(relabel({ label: 'XY plot' }).labelArticle).toBe('A');
    expect(relabel({ label: 'XY plot', labelArticle: 'An' }).labelArticle).toBe('An');
    expect(relabel({ after: ' plot' }).labelArticle).toBe('An');
    // The caption's own article is about the keyword, and stays.
    expect(relabel({ label: 'line chart' }).article).toBe('An');
  });

  it('chooses the caption article again when "before" changes, unless given', () => {
    const caption = (keyword: string, given: object) => {
      const { types } = resolveCaptions({ types: { [keyword]: given } }).captionWording;
      const meta = diagramMeta(`${keyword}\n  x`, types);
      return `${meta.article} ${meta.before}${meta.keyword}${meta.after}`;
    };
    expect(caption('journey', { before: 'event ' })).toBe('An event journey');
    expect(caption('xychart-beta', { before: 'line ' })).toBe('A line xychart-beta chart');
    expect(caption('xychart-beta', { before: 'line ', article: 'An' })).toBe(
      'An line xychart-beta chart',
    );
    expect(caption('journey', { after: ' map' })).toBe('A user journey map');
  });

  it('adds a new type, keyed as the built-in table keys keywords', () => {
    const { types } = resolveCaptions({
      types: { 'Roadmap-Beta': { label: 'Roadmap chart', after: ' chart' } },
    }).captionWording;
    expect(types.roadmap).toEqual({
      label: 'Roadmap chart',
      labelArticle: 'A',
      after: ' chart',
      docUrl: 'https://mermaid.js.org/intro/syntax-reference.html',
    });
  });

  it('marks the wordings it makes, and nothing else', () => {
    const { captionWording } = resolveCaptions({ types: { kanban: { label: 'task board' } } });
    expect(isResolvedWording(captionWording)).toBe(true);
    expect(isResolvedWording(resolveCaptions(false).captionWording)).toBe(true);
    expect(isResolvedWording(JSON.parse(JSON.stringify(captionWording)))).toBe(false);
    expect(isResolvedWording({ mermaid: true, types: {} })).toBe(false);
  });

  it('keeps reserved names as own keys, and a source without an entry stays unknown', () => {
    const { types } = resolveCaptions({
      types: JSON.parse('{"__proto__": {"label": "proto chart"}}'),
    }).captionWording;
    expect(Object.hasOwn(types, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(types)).toBe(Object.prototype);
    expect(diagramMeta('__proto__\n  x', types).label).toBe('proto chart');
    expect(diagramMeta('constructor\n  x', types).label).toBe('diagram');
  });

  it('survives a JSON round trip, as it does in the build-state file', () => {
    const { captionWording } = resolveCaptions({ types: { roadmap: { label: 'Roadmap chart' } } });
    expect(JSON.parse(JSON.stringify(captionWording))).toEqual(captionWording);
  });

  it.each([
    ['null', null, 'astro-mermaid-kit: captions must be a boolean or an object'],
    ['a string', 'yes', 'astro-mermaid-kit: captions must be a boolean or an object'],
    ['mermaid 1', { mermaid: 1 }, 'astro-mermaid-kit: captions.mermaid must be a boolean'],
    [
      'mermaidLink, removed',
      { mermaidLink: false },
      'astro-mermaid-kit: captions.mermaidLink was removed',
    ],
    ['types an array', { types: [] }, 'astro-mermaid-kit: captions.types must be an object'],
    [
      'an entry not an object',
      { types: { kanban: 'x' } },
      'astro-mermaid-kit: captions.types.kanban must be an object',
    ],
    [
      'a new type with no label',
      { types: { roadmap: { after: ' chart' } } },
      'astro-mermaid-kit: captions.types.roadmap.label is required: "roadmap" is not a built-in diagram type, so it is a new one',
    ],
    [
      'an empty label',
      { types: { kanban: { label: '' } } },
      'astro-mermaid-kit: captions.types.kanban.label must be a non-empty string',
    ],
    [
      'before not a string',
      { types: { kanban: { before: 1 } } },
      'astro-mermaid-kit: captions.types.kanban.before must be a string',
    ],
    [
      'a bad article',
      { types: { kanban: { article: 'The' } } },
      "astro-mermaid-kit: captions.types.kanban.article must be 'A' or 'An'",
    ],
    [
      'a relative docUrl',
      { types: { kanban: { docUrl: '/docs/kanban' } } },
      'astro-mermaid-kit: captions.types.kanban.docUrl must be an absolute http(s) URL',
    ],
    [
      'a javascript: docUrl',
      { types: { kanban: { docUrl: 'javascript:alert(1)' } } },
      'astro-mermaid-kit: captions.types.kanban.docUrl must be an absolute http(s) URL',
    ],
    [
      'an empty key',
      { types: { '': { label: 'x' } } },
      'astro-mermaid-kit: captions.types key "" cannot be a diagram keyword',
    ],
    [
      'a key with a space',
      { types: { 'my chart': { label: 'x' } } },
      'astro-mermaid-kit: captions.types key "my chart" cannot be a diagram keyword',
    ],
    [
      'a key with a colon',
      { types: { 'a:b': { label: 'x' } } },
      'astro-mermaid-kit: captions.types key "a:b" cannot be a diagram keyword',
    ],
    [
      'a key that starts with -',
      { types: { '-beta': { label: 'x' } } },
      'astro-mermaid-kit: captions.types key "-beta" has nothing before its first "-"',
    ],
    [
      'an unknown field',
      { types: { kanban: { lable: 'x' } } },
      'astro-mermaid-kit: captions.types.kanban.lable is not an option',
    ],
    [
      'an internal field',
      { types: { kanban: { spokenArticle: 'An' } } },
      'astro-mermaid-kit: captions.types.kanban.spokenArticle is not an option',
    ],
    [
      'a bad labelArticle',
      { types: { kanban: { labelArticle: 'an' } } },
      "astro-mermaid-kit: captions.types.kanban.labelArticle must be 'A' or 'An'",
    ],
    [
      'two keys for one type',
      { types: { Kanban: { label: 'a' }, kanban: { label: 'b' } } },
      'astro-mermaid-kit: captions.types has both "Kanban" and "kanban", which name the same type',
    ],
    [
      'a key and its -beta form',
      { types: { xychart: { label: 'a' }, 'xychart-beta': { label: 'b' } } },
      'astro-mermaid-kit: captions.types has both "xychart" and "xychart-beta", which name the same type',
    ],
  ])('throws for %s', (_name, option, message) => {
    expect(() => resolveCaptions(option)).toThrow(message);
  });
});

describe('diagramMeta and spokenText with a site table', () => {
  const { types } = resolveCaptions({
    types: {
      kanban: {
        label: 'task board',
        before: 'task ',
        after: '',
        docUrl: 'https://example.test/kanban',
      },
      roadmap: { label: 'Roadmap chart', after: ' chart', article: 'A' },
    },
  }).captionWording;

  it('rewords a built-in type', () => {
    expect(diagramMeta('kanban\n  todo', types)).toEqual({
      label: 'task board',
      docUrl: 'https://example.test/kanban',
      article: 'A',
      labelArticle: 'A',
      before: 'task ',
      keyword: 'kanban',
      after: '',
    });
    expect(spokenText(diagramMeta('kanban\n  todo', types))).toBe('A task board');
  });

  it('names a new type', () => {
    const meta = diagramMeta('roadmap-beta\n  x', types);
    expect(meta).toMatchObject({
      label: 'Roadmap chart',
      keyword: 'roadmap-beta',
      after: ' chart',
    });
    expect(spokenText(meta)).toBe('A Roadmap chart');
  });

  it('without a table, uses the built-in one', () => {
    expect(diagramMeta('kanban\n  todo').label).toBe('kanban board');
    expect(diagramMeta('roadmap\n  x').label).toBe('diagram');
  });
});

describe('labelArticle in the feed text', () => {
  it('names a relabelled xychart with the article the site gives', () => {
    const plot = (given: object) => {
      const { types } = resolveCaptions({ types: { xychart: given } }).captionWording;
      return spokenText(diagramMeta('xychart-beta\n  x', types));
    };
    expect(plot({ label: 'XY plot' })).toBe('A XY plot');
    expect(plot({ label: 'XY plot', labelArticle: 'An' })).toBe('An XY plot');
  });
});

describe('separatorAfter', () => {
  it.each([
    ['Login flow', '. ', '. '],
    ['Is it done?', '. ', ' '],
    ['Done. ', '. ', ' '],
    ['Steps:', ': ', ' '],
    ['Login flow.', ' — ', ' — '],
    ['Login flow', '', ''],
  ])('after %j, %j becomes %j', (written, separator, expected) => {
    expect(separatorAfter(written, separator)).toBe(expected);
  });
});
