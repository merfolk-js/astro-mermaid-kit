import { describe, expect, it } from 'vitest';
import { parseFenceMeta, planFence, resolveFences } from './fence-meta.js';

describe('parseFenceMeta', () => {
  it.each([undefined, null, '', '   '])('finds nothing in %j', (meta) => {
    expect(parseFenceMeta(meta)).toEqual({});
  });

  it.each([
    ['caption="Login flow"', 'Login flow'],
    ["caption='Login flow'", 'Login flow'],
    ['caption=Login', 'Login'],
    ['caption="Say \\"hi\\" to [Bob](/bob)"', 'Say "hi" to [Bob](/bob)'],
    ["caption='It\\'s done'", "It's done"],
    ['caption=\'A "quoted" word\'', 'A "quoted" word'],
    ['caption="back\\\\slash"', 'back\\slash'],
    ['caption=""', ''],
  ])('reads %s', (meta, caption) => {
    expect(parseFenceMeta(meta)).toEqual({ caption });
  });

  it("leaves a highlighter's meta alone, wherever the caption sits", () => {
    expect(
      parseFenceMeta('title="diagram.mmd" {1,3} caption="Login flow" showLineNumbers'),
    ).toEqual({
      caption: 'Login flow',
    });
    expect(parseFenceMeta('title="diagram.mmd" {1,3}')).toEqual({});
  });

  it('reads width and align beside a caption, in any order', () => {
    expect(parseFenceMeta('align=left caption="Login flow" width="30rem"')).toEqual({
      caption: 'Login flow',
      width: '30rem',
      align: 'left',
    });
    expect(parseFenceMeta('width=400')).toEqual({ width: '400' });
  });

  it('takes the first of a repeated key', () => {
    expect(parseFenceMeta('caption="One" caption="Two"')).toEqual({ caption: 'One' });
  });

  it('reads a key only at the start of a word, and only with a value', () => {
    expect(parseFenceMeta('nocaption="x" data-caption="y"')).toEqual({});
    expect(parseFenceMeta('caption')).toEqual({});
    expect(parseFenceMeta('caption="unclosed')).toEqual({});
  });

  it('does not read a key from inside another value', () => {
    expect(parseFenceMeta('title="x caption=y"')).toEqual({});
  });
});

describe('resolveFences', () => {
  it("is 'all' when left out, and keeps either mode", () => {
    expect(resolveFences(undefined)).toBe('all');
    expect(resolveFences('all')).toBe('all');
    expect(resolveFences('marked')).toBe('marked');
  });

  it.each([true, 'none', 'Marked', ['marked'], null])('throws on %j', (option) => {
    expect(() => resolveFences(option)).toThrow(
      /^astro-mermaid-kit: fences must be 'all' or 'marked'/,
    );
  });
});

describe('planFence', () => {
  describe("with fences: 'all'", () => {
    it.each([undefined, null, '', '  ', 'caption="Login flow"', '{1,3} title="a.mmd"'])(
      'draws a fence with the meta %j, and leaves the meta as it is',
      (meta) => {
        expect(planFence(meta, 'all')).toEqual({ draw: true, meta: meta ?? '', changed: false });
      },
    );

    it('leaves a fence with code a code block', () => {
      expect(planFence('code', 'all')).toEqual({ draw: false, meta: '', changed: true });
    });

    it('draws a fence with diagram, as it would without it', () => {
      expect(planFence('diagram', 'all')).toEqual({ draw: true, meta: '', changed: true });
    });
  });

  describe("with fences: 'marked'", () => {
    it('draws only a fence with diagram', () => {
      expect(planFence('diagram', 'marked')).toEqual({ draw: true, meta: '', changed: true });
      expect(planFence('', 'marked')).toEqual({ draw: false, meta: '', changed: false });
      expect(planFence('caption="Login flow"', 'marked')).toEqual({
        draw: false,
        meta: 'caption="Login flow"',
        changed: false,
      });
    });

    it('leaves a fence with code a code block', () => {
      expect(planFence('code', 'marked')).toEqual({ draw: false, meta: '', changed: true });
    });
  });

  it("takes the word out and keeps the rest of the line, for the highlighter or the fence's settings", () => {
    expect(planFence('code title="flow.mmd" {1,3}', 'all').meta).toBe('title="flow.mmd" {1,3}');
    expect(planFence('title="flow.mmd" code {1,3}', 'all').meta).toBe('title="flow.mmd" {1,3}');
    expect(planFence('  {1,3}\tcode  ', 'all').meta).toBe('{1,3}');
    const drawn = planFence('caption="Login flow" diagram width=400', 'marked');
    expect(drawn).toEqual({ draw: true, meta: 'caption="Login flow" width=400', changed: true });
    expect(parseFenceMeta(drawn.meta)).toEqual({ caption: 'Login flow', width: '400' });
  });

  it('takes a repeated word out every time', () => {
    expect(planFence('code code wrap', 'all')).toEqual({
      draw: false,
      meta: 'wrap',
      changed: true,
    });
  });

  it.each([
    'title="Source code"',
    "title='the diagram'",
    'caption="say \\"hi\\" in code"',
    'code=1',
    'lang=code',
    'code-block',
    'diagram-source',
    'Code',
    'DIAGRAM',
    '{code}',
    'ins={1, code}',
    '/code review/',
    'mark=/a diagram/',
    '"code"',
    // VitePress reads a code block's title from square brackets.
    '[login code path]',
    '[the diagram as text]',
    '[a code sample] {1,3}',
    'title=[code]',
  ])('does not read %s as one of its words', (meta) => {
    expect(planFence(meta, 'all')).toEqual({ draw: true, meta, changed: false });
    expect(planFence(meta, 'marked')).toEqual({ draw: false, meta, changed: false });
  });

  it('takes the word from beside a title in square brackets, and keeps the title whole', () => {
    expect(planFence('code [login  code path]', 'all')).toEqual({
      draw: false,
      meta: '[login  code path]',
      changed: true,
    });
    // Both words are inside the title, so the fence has neither.
    expect(planFence('[code or diagram]', 'all')).toEqual({
      draw: true,
      meta: '[code or diagram]',
      changed: false,
    });
    // Never closed, so the bracket is an ordinary character.
    expect(planFence('[open code', 'all').draw).toBe(false);
  });

  it('reads the word after an unquoted caption, which ends at the first space', () => {
    // `caption=Source code` is the caption "Source" and the word `code`: quote such a caption.
    expect(planFence('caption=Source code', 'all')).toEqual({
      draw: false,
      meta: 'caption=Source',
      changed: true,
    });
    expect(planFence('caption="Source code"', 'all').draw).toBe(true);
  });

  it('joins the words that stay with one space each', () => {
    expect(planFence('  title="a  b"   code    {1,3}  ', 'all').meta).toBe('title="a  b" {1,3}');
  });

  it('reads a word after a quote, a brace or a slash that is never closed', () => {
    expect(planFence('title="open code', 'all')).toEqual({
      draw: false,
      meta: 'title="open',
      changed: true,
    });
    expect(planFence('{1,3 code', 'all').draw).toBe(false);
    expect(planFence('/open code', 'all').draw).toBe(false);
  });

  it.each(['code diagram', 'diagram code', 'diagram caption="Flow" code'])(
    'throws on a fence with both words: %s',
    (meta) => {
      for (const fences of ['all', 'marked'] as const) {
        expect(() => planFence(meta, fences)).toThrow(
          /^astro-mermaid-kit: a fence has both code and diagram after its language/,
        );
      }
    },
  );
});
