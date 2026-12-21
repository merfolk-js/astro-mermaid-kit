import { describe, expect, it } from 'vitest';
import { htmlText, inlineHtml, inlineText, parseInline } from './inline-markdown.js';

const html = (text: string) => inlineHtml(parseInline(text));

describe('parseInline', () => {
  it('keeps plain text as one text node', () => {
    expect(parseInline('Login flow')).toEqual([{ type: 'text', value: 'Login flow' }]);
    expect(parseInline('')).toEqual([]);
  });

  it('builds mdast nodes for links, strong, emphasis and code', () => {
    expect(parseInline('See [the **spec**](/spec), *now* with `code`')).toEqual([
      { type: 'text', value: 'See ' },
      {
        type: 'link',
        url: '/spec',
        children: [
          { type: 'text', value: 'the ' },
          { type: 'strong', children: [{ type: 'text', value: 'spec' }] },
        ],
      },
      { type: 'text', value: ', ' },
      { type: 'emphasis', children: [{ type: 'text', value: 'now' }] },
      { type: 'text', value: ' with ' },
      { type: 'inlineCode', value: 'code' },
    ]);
  });

  it.each([
    ['**bold** and __bold__', '<strong>bold</strong> and <strong>bold</strong>'],
    ['in__word__s and __open', 'in__word__s and __open'],
    ['*one* and _two_', '<em>one</em> and <em>two</em>'],
    ['***both***', '<strong><em>both</em></strong>'],
    ['**bold *and em***', '<strong>bold <em>and em</em></strong>'],
    ['snake_case_name stays', 'snake_case_name stays'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['a * b* c', 'a * b* c'],
    ['an *unclosed run', 'an *unclosed run'],
    ['`**not bold**`', '<code>**not bold**</code>'],
    ['an `unclosed tick', 'an `unclosed tick'],
    ['\\*not em\\* and \\[not a link\\](x)', '*not em* and [not a link](x)'],
    ['a \\ backslash and C:\\dir', 'a \\ backslash and C:\\dir'],
    ['[docs](https://example.test/a_(b))', '<a href="https://example.test/a_(b)">docs</a>'],
    ['[a [nested] label](/x)', '<a href="/x">a [nested] label</a>'],
    ['[`code` link](#frag)', '<a href="#frag"><code>code</code> link</a>'],
    ['[mail](mailto:a@example.test)', '<a href="mailto:a@example.test">mail</a>'],
    ['[no target]', '[no target]'],
    ['[empty]() and [](/x)', '[empty]() and [](/x)'],
    ['[spaced](/a b)', '[spaced](/a b)'],
  ])('%s', (text, expected) => {
    expect(html(text)).toBe(expected);
  });

  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x'])(
    'leaves a link to %s as text',
    (url) => {
      expect(parseInline(`[click](${url})`)).toEqual([{ type: 'text', value: `[click](${url})` }]);
    },
  );
});

describe('a link target with a control character', () => {
  // Browsers strip leading control characters, and tabs and line breaks anywhere, before they
  // read a URL's scheme.
  it.each([
    '\u0001javascript:alert(1)',
    '\u0000javascript:alert(1)',
    '\u001fjavascript:alert(1)',
    'java\u0000script:alert(1)',
    '\u007fjavascript:alert(1)',
    '\u0085javascript:alert(1)',
    '/path\u0001',
  ])('leaves %j as text', (url) => {
    const text = `[click](${url})`;
    expect(parseInline(text)).toEqual([{ type: 'text', value: text }]);
    expect(html(text)).not.toContain('<a');
  });
});

describe('inlineHtml', () => {
  it('escapes text, code and link targets', () => {
    expect(html('<b>x</b> & "q" `<i>` [a](/x?a=1&b="2")')).toBe(
      '&lt;b&gt;x&lt;/b&gt; &amp; &quot;q&quot; <code>&lt;i&gt;</code> ' +
        '<a href="/x?a=1&amp;b=&quot;2&quot;">a</a>',
    );
  });
});

describe('inlineText', () => {
  it('is the text without markup', () => {
    expect(inlineText(parseInline('The [auth **spec**](/s), `v2`!'))).toBe('The auth spec, v2!');
  });
});

describe('htmlText', () => {
  it('drops tags and reads character references back', () => {
    expect(htmlText('<a href="/x">Log &amp; <em>sign</em></a> &lt;in&gt; &#39;now&#x27;')).toBe(
      "Log & sign <in> 'now'",
    );
  });

  it('reads escaped markup back as text, which callers escape again', () => {
    expect(htmlText('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('<script>alert(1)</script>');
  });

  it('keeps an unclosed < and what follows it as text', () => {
    expect(htmlText('1 <b>and</b> 2 < 3')).toBe('1 and 2 < 3');
    expect(htmlText('a <b')).toBe('a <b');
    expect(htmlText('<<b>>')).toBe('>');
  });

  it('takes linear time on long runs of <', () => {
    const start = performance.now();
    expect(htmlText('<'.repeat(100_000))).toBe('<'.repeat(100_000));
    expect(htmlText('<a'.repeat(50_000) + '>')).toBe('');
    expect(performance.now() - start).toBeLessThan(200);
  });

  it('leaves unknown or invalid references as written', () => {
    expect(htmlText('&copy; &#0; &#x110000;')).toBe('&copy; &#0; &#x110000;');
  });
});
