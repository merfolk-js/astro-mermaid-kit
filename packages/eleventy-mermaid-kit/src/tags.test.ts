import { describe, expect, it } from 'vitest';
import { assetTags, injectTags, normaliseAssetsPath, removeTags } from './tags.js';

const BASE = '/_mermaid-kit/';
const TAGS = assetTags(BASE);
const FIGURE = '<div class="mermaid-figure"><pre class="mermaid">graph TD</pre></div>';

describe('normaliseAssetsPath', () => {
  it.each([
    ['/_mermaid-kit/', '/_mermaid-kit/'],
    ['/assets/kit', '/assets/kit/'],
    ['/', '/'],
  ])('%s is %s', (given, expected) => {
    expect(normaliseAssetsPath(given)).toBe(expected);
  });

  it.each([
    'assets/',
    '',
    '/../out/',
    '/a/../../b/',
    '//cdn.test/kit/',
    '/a?b',
    '/a b/',
    '/a\\b/',
    '/my%20kit/',
  ])('refuses %j', (given) => {
    expect(() => normaliseAssetsPath(given)).toThrow(/assetsPath/);
  });

  it('refuses a value that is not a string', () => {
    expect(() => normaliseAssetsPath(false as unknown as string)).toThrow(/assetsPath/);
  });
});

describe('assetTags', () => {
  it('links the stylesheet and the module script', () => {
    expect(assetTags('/docs/_mermaid-kit/')).toBe(
      '<link rel="stylesheet" href="/docs/_mermaid-kit/styles.css">\n' +
        '<script type="module" src="/docs/_mermaid-kit/main.js"></script>\n',
    );
  });
});

/** The tags as an HTML minifier, or a filter that makes URLs absolute, may leave them. */
const REWRITTEN = [
  '<link rel=stylesheet href=/_mermaid-kit/styles.css><script type=module src=/_mermaid-kit/main.js></script>',
  "<link href='/_mermaid-kit/styles.css' rel='stylesheet'/>\n<script src='/_mermaid-kit/main.js' type='module'></script>\n",
  assetTags('https://x.test/_mermaid-kit/'),
];

describe('injectTags', () => {
  it('puts the tags at the end of the head', () => {
    expect(injectTags(`<head><title>x</title></head><body>${FIGURE}</body>`, BASE)).toBe(
      `<head><title>x</title>${TAGS}</head><body>${FIGURE}</body>`,
    );
  });

  it('puts them before the body when the page leaves out </head>', () => {
    expect(injectTags(`<!doctype html><title>x</title><body>${FIGURE}`, BASE)).toBe(
      `<!doctype html><title>x</title>${TAGS}<body>${FIGURE}`,
    );
  });

  it('puts them after the doctype and <html> when the page has neither', () => {
    expect(injectTags(`<!doctype html>\n<html lang="en">${FIGURE}`, BASE)).toBe(
      `<!doctype html>\n<html lang="en">${TAGS}${FIGURE}`,
    );
    expect(injectTags(FIGURE, BASE)).toBe(TAGS + FIGURE);
  });

  it('finds a figure with more classes, and one a minifier took the quotes from', () => {
    for (const div of ['<div class="mermaid-figure prose">', '<div id=a class=mermaid-figure>']) {
      expect(injectTags(`<head></head>${div}`, BASE)).toBe(`<head>${TAGS}</head>${div}`);
    }
  });

  it('leaves a page without a figure alone, also when its text names the class', () => {
    for (const html of [
      '<head></head><p>Hello</p>',
      '<head></head><code>&lt;div class="mermaid-figure"&gt;</code>',
      '<head></head><div class="my-mermaid-figure-list"></div>',
    ]) {
      expect(injectTags(html, BASE)).toBe(html);
    }
  });

  it('adds nothing to a page that has the tags', () => {
    const html = `<head>${TAGS}</head>${FIGURE}`;
    expect(injectTags(html, BASE)).toBe(html);
  });

  it.each(REWRITTEN)('adds nothing to a page that has them rewritten: %s', (tags) => {
    const html = `<head>${tags}</head>${FIGURE}`;
    expect(injectTags(html, BASE)).toBe(html);
  });

  it('adds them to a page that has another stylesheet or script with a like name', () => {
    const own =
      '<link rel="stylesheet" href="/theme/_mermaid-kit/styles.css"><script src="/main.js"></script>';
    expect(injectTags(`<head>${own}</head>${FIGURE}`, BASE)).toBe(
      `<head>${own}${TAGS}</head>${FIGURE}`,
    );
  });

  it('writes `$` in the tags as it is', () => {
    expect(injectTags(`<head></head>${FIGURE}`, '/$&/')).toContain('href="/$&/styles.css"');
  });
});

describe('removeTags', () => {
  it.each([TAGS, ...REWRITTEN])('takes the tags out: %s', (tags) => {
    expect(removeTags(`${tags}${FIGURE}`, BASE)).toBe(FIGURE);
  });

  it('leaves every other tag', () => {
    const html =
      '<link rel="stylesheet" href="/styles.css"><script src="/_mermaid-kit/main.js.map"></script>';
    expect(removeTags(html, BASE)).toBe(html);
  });
});
