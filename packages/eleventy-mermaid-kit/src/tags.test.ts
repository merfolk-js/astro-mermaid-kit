import { describe, expect, it } from 'vitest';
import { assetTags, injectTags, normaliseAssetsPath } from './tags.js';

const TAGS = assetTags('/_mermaid-kit/');
const FIGURE = '<div class="mermaid-figure"><pre class="mermaid">graph TD</pre></div>';

describe('normaliseAssetsPath', () => {
  it.each([
    ['/_mermaid-kit/', '/_mermaid-kit/'],
    ['/assets/kit', '/assets/kit/'],
    ['/', '/'],
  ])('%s is %s', (given, expected) => {
    expect(normaliseAssetsPath(given)).toBe(expected);
  });

  it.each(['assets/', '', '/../out/', '/a/../../b/', '//cdn.test/kit/', '/a?b', '/a b/', '/a\\b/'])(
    'refuses %j',
    (given) => {
      expect(() => normaliseAssetsPath(given)).toThrow(/assetsPath/);
    },
  );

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

describe('injectTags', () => {
  it('puts the tags at the end of the head', () => {
    expect(injectTags(`<head><title>x</title></head><body>${FIGURE}</body>`, TAGS)).toBe(
      `<head><title>x</title>${TAGS}</head><body>${FIGURE}</body>`,
    );
  });

  it('puts them before the body when the page leaves out </head>', () => {
    expect(injectTags(`<!doctype html><title>x</title><body>${FIGURE}`, TAGS)).toBe(
      `<!doctype html><title>x</title>${TAGS}<body>${FIGURE}`,
    );
  });

  it('puts them after the doctype and <html> when the page has neither', () => {
    expect(injectTags(`<!doctype html>\n<html lang="en">${FIGURE}`, TAGS)).toBe(
      `<!doctype html>\n<html lang="en">${TAGS}${FIGURE}`,
    );
    expect(injectTags(FIGURE, TAGS)).toBe(TAGS + FIGURE);
  });

  it('finds a figure with more classes, and one a minifier took the quotes from', () => {
    for (const div of ['<div class="mermaid-figure prose">', '<div id=a class=mermaid-figure>']) {
      expect(injectTags(`<head></head>${div}`, TAGS)).toBe(`<head>${TAGS}</head>${div}`);
    }
  });

  it('leaves a page without a figure alone, also when its text names the class', () => {
    for (const html of [
      '<head></head><p>Hello</p>',
      '<head></head><code>&lt;div class="mermaid-figure"&gt;</code>',
      '<head></head><div class="my-mermaid-figure-list"></div>',
    ]) {
      expect(injectTags(html, TAGS)).toBe(html);
    }
  });

  it('adds nothing to a page that has the tags', () => {
    const html = `<head>${TAGS}</head>${FIGURE}`;
    expect(injectTags(html, TAGS)).toBe(html);
  });

  it('writes `$` in the tags as it is', () => {
    const tags = assetTags('/$&/');
    expect(injectTags(`<head></head>${FIGURE}`, tags)).toContain('href="/$&/styles.css"');
  });
});
