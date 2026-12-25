import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAGRAM_ROUTES, FIXTURES, page, parse } from './fixtures.js';

/** Every HTML file a fixture built, relative to its `dist/`: `flowchart/index.html`, `404.html`. */
function builtPages(dir: string): string[] {
  return readdirSync(join(dir, 'dist'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .sort();
}

describe.each(FIXTURES)('the source view on $name', (fixture) => {
  const highlighted =
    fixture.highlighter === 'shiki'
      ? '.mermaid-source > pre.astro-code[data-language="mermaid"]'
      : '.mermaid-source > .expressive-code pre[data-language="mermaid"]';

  it.each(DIAGRAM_ROUTES)(`is highlighted by ${fixture.highlighter} on %s`, (route) => {
    const doc = parse(page(fixture, route));
    const pre = doc.querySelector(highlighted);
    expect(pre).not.toBeNull();
    // Coloured: the highlighter ran with a grammar for the language.
    expect(pre!.querySelector('span[style]')).not.toBeNull();
  });

  it('leaves no diagram as a code block outside the figure', () => {
    const pages = builtPages(fixture.dir);
    expect(pages.length).toBeGreaterThan(DIAGRAM_ROUTES.length);
    // A fence that failed validation is left as a code block on purpose (validation.test.ts).
    const skip = fixture.validate ? ['broken/index.html', 'broken-mdx/index.html'] : [];
    // So is a fence with `code` after its language, on the two pages that have one
    // (fence-flags.test.ts, feed.test.ts). Each of those fences has one of these words in its
    // source; any other block on those pages, and every block on another page, is a stray.
    const leftAsCode: Record<string, RegExp> = {
      'fence-flags/index.html': /AsCode|Unfinished/,
      'blog/second-post/index.html': /AsCode/,
    };
    const stray = pages
      .filter((file) => !skip.includes(file))
      .flatMap((file) => {
        const doc = parse(readFileSync(join(fixture.dir, 'dist', file), 'utf8'));
        return [...doc.querySelectorAll('pre[data-language="mermaid"], code.language-mermaid')]
          .filter((block) => block.closest('.mermaid-source') === null)
          .filter((block) => !leftAsCode[file]?.test(block.textContent))
          .map(() => file);
      });
    expect(stray).toEqual([]);
  });
});
