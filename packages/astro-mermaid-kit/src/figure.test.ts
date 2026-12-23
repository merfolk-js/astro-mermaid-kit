import { describe, expect, it } from 'vitest';
import { resolveCaptions } from './captions.js';
import { buildFigure } from './figure.js';
import type { FigureNode, FigureOptions, FigureSlots } from './figure.js';

interface El {
  type: string;
  data?: { hName?: string; hProperties?: Record<string, unknown> };
  children?: El[];
  url?: string;
  value?: string;
}

const slots: FigureSlots = {
  diagramSource: () => ({ type: 'SRC' }),
  sourceView: () => [{ type: 'VIEW' }],
};
const all: FigureOptions = {
  ...resolveCaptions(true),
  lightbox: true,
  sourceView: 'shiki',
  figureClasses: [],
};
const build = (source: string, options: FigureOptions = all) =>
  buildFigure(source, options, slots) as unknown as El[];
const links = (node: El): El[] => (node.children ?? []).filter((c) => c.type === 'link');

describe('buildFigure', () => {
  it('builds the figure, the enlarge button, the source view and the caption', () => {
    const [figure, caption] = build('kanban\n  todo') as [El, El];
    expect(figure.data).toEqual({ hName: 'div', hProperties: { className: ['mermaid-figure'] } });
    const [pre, button, view] = figure.children as [El, El, El];
    expect(pre.data?.hName).toBe('pre');
    expect(pre.data?.hProperties).toEqual({
      className: ['mermaid'],
      'data-diagram': 'kanban\n  todo',
      'data-name': 'Kanban board',
    });
    expect(pre.children).toEqual([{ type: 'SRC' }]);
    expect(button.data?.hName).toBe('button');
    expect(button.data?.hProperties?.['aria-label']).toBe('Enlarge kanban board');
    expect(view.data?.hName).toBe('div');
    expect(view.data?.hProperties).toEqual({ className: ['mermaid-source'], hidden: true });
    expect(view.children).toEqual([{ type: 'VIEW' }]);
    expect(caption.type).toBe('paragraph');
    expect(caption.data?.hProperties?.className).toEqual(['mermaid-caption']);
  });

  it('writes a caption with the keyword as code, linking to the docs', () => {
    const [, caption] = build('kanban\n  todo') as [El, El];
    expect(caption.children?.[0]).toEqual({ type: 'text', value: 'A Mermaid ' });
    expect(links(caption)).toHaveLength(1);
    const [docs] = links(caption) as [El];
    expect(docs.url).toBe('https://mermaid.js.org/syntax/kanban.html');
    expect(docs.children).toEqual([
      { type: 'inlineCode', value: 'kanban' },
      { type: 'text', value: ' board' },
    ]);
  });

  it('opens the caption link in a new tab safely', () => {
    const [, caption] = build('kanban\n  todo') as [El, El];
    expect(links(caption)).toHaveLength(1);
    expect(
      links(caption).every(
        (l) =>
          l.data?.hProperties?.target === '_blank' &&
          l.data?.hProperties?.rel === 'noreferrer noopener',
      ),
    ).toBe(true);
  });

  it('puts the words before the keyword in the caption', () => {
    const [, caption] = build('journey\n  title x') as [El, El];
    expect(caption.children?.[0]).toEqual({ type: 'text', value: 'A Mermaid ' });
    expect(links(caption)[0]?.children).toEqual([
      { type: 'text', value: 'user ' },
      { type: 'inlineCode', value: 'journey' },
    ]);
  });

  it('omits the button and the source view when lightbox is false', () => {
    // The source view is shown only by the lightbox's </> button, so without the lightbox
    // nothing could show it.
    const [figure] = build('kanban', { ...all, lightbox: false }) as [El];
    const hNames = figure.children?.map((c) => c.data?.hName);
    expect(hNames).toEqual(['pre']);
  });

  it('omits the source view when sourceView is false', () => {
    const [figure] = build('kanban', { ...all, sourceView: false }) as [El];
    expect(figure.children?.map((c) => c.data?.hName)).toEqual(['pre', 'button']);
  });

  it("names the diagram after the written caption and the type, for the runtime's aria-label", () => {
    const named = (meta: Parameters<typeof buildFigure>[3], options = all) =>
      (buildFigure('sequenceDiagram\n  A->>B: hi', options, slots, meta) as unknown as El[])[0]!
        .children![0]!.data?.hProperties?.['data-name'];
    expect(named({})).toBe('Sequence diagram');
    expect(named({ caption: 'The **login** `flow`' })).toBe('The login flow, sequence diagram');
    // A caption that does not show is not in the name.
    expect(named({ caption: 'Login flow' }, { ...all, captions: false })).toBe('Sequence diagram');
  });

  it('omits the caption when captions is false', () => {
    expect(build('kanban', { ...all, captions: false })).toHaveLength(1);
  });

  describe('a written caption', () => {
    const source = 'kanban\n  todo';
    const written = (meta: { caption?: string }, captions: unknown = true) =>
      buildFigure(source, { ...all, ...resolveCaptions(captions) }, slots, meta) as unknown as El[];
    const parts = (caption: El) =>
      (caption.children ?? []).map((part) => [
        (part.data?.hProperties?.className as string[] | undefined)?.[0],
        part.data?.hName,
      ]);
    const [, generated] = build(source) as [El, El];

    it('goes after the generated caption and the separator, each in a span', () => {
      const [, caption] = written({ caption: 'Sprint **board**' }) as [El, El];
      expect(caption.data?.hProperties?.className).toEqual(['mermaid-caption']);
      expect(parts(caption)).toEqual([
        ['mermaid-caption-type', 'span'],
        ['mermaid-caption-separator', 'span'],
        ['mermaid-caption-text', 'span'],
      ]);
      const [type, separator, text] = caption.children as [El, El, El];
      expect(text.children).toEqual([
        { type: 'text', value: 'Sprint ' },
        { type: 'strong', children: [{ type: 'text', value: 'board' }] },
      ]);
      expect(separator.children).toEqual([{ type: 'text', value: ': ' }]);
      expect(type.children).toEqual(generated.children);
    });

    it('leaves the generated caption as it was without one, or with an empty one', () => {
      for (const meta of [{}, { caption: '' }, { caption: '   ' }]) {
        expect(written(meta)[1]).toEqual(generated);
      }
    });

    it("drops the separator's punctuation after a caption that ends in its own", () => {
      const [, caption] = written(
        { caption: 'Is the [board](/b) done?' },
        { order: 'written-first' },
      ) as [El, El];
      expect(caption.children?.[1]?.children).toEqual([{ type: 'text', value: ' ' }]);
    });

    it('goes first with order: written-first, before a full stop', () => {
      const [, caption] = written({ caption: 'Board' }, { order: 'written-first' }) as [El, El];
      expect(parts(caption).map(([name]) => name)).toEqual([
        'mermaid-caption-text',
        'mermaid-caption-separator',
        'mermaid-caption-type',
      ]);
      expect(caption.children?.[1]?.children).toEqual([{ type: 'text', value: '. ' }]);
    });

    it('keeps the separator whole before a caption that ends in punctuation', () => {
      const [, caption] = written({ caption: 'Done?' }) as [El, El];
      expect(caption.children?.[1]?.children).toEqual([{ type: 'text', value: ': ' }]);
    });

    it('has no separator span with an empty separator', () => {
      const [, caption] = written({ caption: 'Board' }, { separator: '' }) as [El, El];
      expect(parts(caption).map(([name]) => name)).toEqual([
        'mermaid-caption-type',
        'mermaid-caption-text',
      ]);
    });

    it("stands alone with generated: 'unless-written', which still captions other diagrams", () => {
      const [, caption] = written({ caption: 'Board' }, { generated: 'unless-written' }) as [
        El,
        El,
      ];
      expect(parts(caption)).toEqual([['mermaid-caption-text', 'span']]);
      expect(written({}, { generated: 'unless-written' })[1]).toEqual(generated);
    });

    it("is the only caption with generated: 'never'", () => {
      const [, caption] = written({ caption: 'Board' }, { generated: 'never' }) as [El, El];
      expect(parts(caption)).toEqual([['mermaid-caption-text', 'span']]);
      expect(written({}, { generated: 'never' })).toHaveLength(1);
    });

    it('does not show with captions: false', () => {
      expect(written({ caption: 'Board' }, false)).toHaveLength(1);
    });

    it('takes the figure classes, and leaves the Enlarge label to the diagram type', () => {
      const [figure, caption] = buildFigure(
        source,
        { ...all, figureClasses: ['not-prose'] },
        slots,
        { caption: 'Board' },
      ) as unknown as [El, El];
      expect(caption.data?.hProperties?.className).toEqual(['mermaid-caption', 'not-prose']);
      expect(figure.children?.[1]?.data?.hProperties?.['aria-label']).toBe('Enlarge kanban board');
    });
  });

  describe('a width and a side', () => {
    const laidOut = (meta: { width?: string; align?: string; caption?: string }) =>
      buildFigure('kanban\n  todo', all, slots, meta) as unknown as [El, El];

    it('go on the figure and on its caption', () => {
      const [figure, caption] = laidOut({ width: '400', align: 'left' });
      const layout = { style: '--mermaid-width:400px', 'data-align': 'left' };
      expect(figure.data?.hProperties).toEqual({ className: ['mermaid-figure'], ...layout });
      expect(caption.data?.hProperties).toEqual({ className: ['mermaid-caption'], ...layout });
    });

    it('go on a written caption too', () => {
      const [, caption] = laidOut({ align: 'right', caption: 'Board' });
      expect(caption.data?.hProperties?.['data-align']).toBe('right');
    });

    it('add nothing when the fence sets neither', () => {
      const [figure, caption] = laidOut({});
      expect(figure.data?.hProperties).toEqual({ className: ['mermaid-figure'] });
      expect(caption.data?.hProperties).toEqual({ className: ['mermaid-caption'] });
    });

    it('throw on a value that is not a width or a side', () => {
      expect(() => laidOut({ width: 'wide' })).toThrow(/width="wide"/);
      expect(() => laidOut({ align: 'middle' })).toThrow(/align="middle"/);
    });
  });

  it('words the caption and the Enlarge label from a site table', () => {
    const wording = resolveCaptions({
      types: { kanban: { label: 'task board', before: 'task ', after: '' } },
    });
    const [figure, caption] = build('kanban\n  todo', { ...all, ...wording }) as [El, El];
    const button = figure.children!.find((c) => c.data?.hName === 'button')!;
    expect(button.data?.hProperties?.['aria-label']).toBe('Enlarge task board');
    expect(links(caption)[0]?.children).toEqual([
      { type: 'text', value: 'task ' },
      { type: 'inlineCode', value: 'kanban' },
    ]);
  });

  it('leaves out "Mermaid" with mermaid: false', () => {
    const [, caption] = build('flowchart LR', {
      ...all,
      ...resolveCaptions({ mermaid: false }),
    }) as [El, El];
    expect(caption.children?.map((c) => c.type)).toEqual(['text', 'link']);
    expect(caption.children?.[0]).toEqual({ type: 'text', value: 'A ' });
    expect(links(caption)).toHaveLength(1);
    expect(links(caption)[0]!.url).toBe('https://mermaid.js.org/syntax/flowchart.html');
  });

  it('adds figureClasses to the figure and the caption', () => {
    const [figure, caption] = build('kanban', { ...all, figureClasses: ['not-prose'] }) as [El, El];
    expect(figure.data?.hProperties?.className).toEqual(['mermaid-figure', 'not-prose']);
    expect(caption.data?.hProperties?.className).toEqual(['mermaid-caption', 'not-prose']);
  });

  it('copes with empty source: generic label and caption', () => {
    const [figure, caption] = build('') as [El, El];
    const button = figure.children?.[1];
    expect(button?.data?.hProperties?.['aria-label']).toBe('Enlarge diagram');
    expect(caption.children?.[0]).toEqual({ type: 'text', value: 'A Mermaid ' });
    expect(links(caption)[0]?.children).toEqual([{ type: 'text', value: 'diagram' }]);
  });

  it('passes the source to both slots', () => {
    const seen: string[] = [];
    const spy: FigureSlots = {
      diagramSource: (s) => (seen.push(`src:${s}`), { type: 'SRC' }),
      sourceView: (s) => (seen.push(`view:${s}`), [{ type: 'VIEW' }]),
    };
    const nodes: FigureNode[] = buildFigure('pie\n  "a": 1', all, spy);
    expect(nodes).toHaveLength(2);
    expect(seen).toEqual(['src:pie\n  "a": 1', 'view:pie\n  "a": 1']);
  });
});
