import { describe, expect, it } from 'vitest';
import { layoutAttributes } from './layout.js';

describe('layoutAttributes', () => {
  it('is empty without a width or a side', () => {
    expect(layoutAttributes({})).toEqual({});
    expect(layoutAttributes({ width: undefined, align: undefined })).toEqual({});
  });

  it.each([
    [400, '400px'],
    ['400', '400px'],
    [' 400 ', '400px'],
    ['400px', '400px'],
    ['30rem', '30rem'],
    ['22.5em', '22.5em'],
    ['60%', '60%'],
    ['48ch', '48ch'],
    ['50vw', '50vw'],
    ['.5rem', '.5rem'],
  ])('reads width %j as %s, centred', (width, length) => {
    expect(layoutAttributes({ width })).toEqual({
      style: `--mermaid-width:${length}`,
      'data-align': 'center',
    });
  });

  it.each(['left', 'center', 'right'])('keeps align %s, with or without a width', (align) => {
    expect(layoutAttributes({ align })).toEqual({ 'data-align': align });
    expect(layoutAttributes({ align, width: 240 })).toEqual({
      style: '--mermaid-width:240px',
      'data-align': align,
    });
  });

  it.each(['wide', '', '0', '-10', '10 px', '400px;color:red', 'calc(1px)', '1e3', '40pt', NaN])(
    'throws on width %j',
    (width) => {
      expect(() => layoutAttributes({ width })).toThrow(/astro-mermaid-kit: width=.* on a diagram/);
    },
  );

  it.each(['centre', 'Left', 'justify', ''])('throws on align %j', (align) => {
    expect(() => layoutAttributes({ align })).toThrow(
      /astro-mermaid-kit: align=.* must be left, center or right/,
    );
  });
});
