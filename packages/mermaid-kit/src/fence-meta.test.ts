import { describe, expect, it } from 'vitest';
import { parseFenceMeta } from './fence-meta.js';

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
