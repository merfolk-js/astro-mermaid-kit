import { fromHtml } from 'hast-util-from-html';
import { select } from 'hast-util-select';
import { remarkMermaid } from '@merfolk-js/mermaid-kit/remark';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { expect, it } from 'vitest';

// Imported by the package's name, as a site does, so it runs the built files through `exports`.
it('a plain unified pipeline, without Astro, gives a working figure', async () => {
  const source = 'flowchart LR\n  A["<b>"] --> B';
  const html = String(
    await unified()
      .use(remarkParse)
      .use(remarkMermaid)
      .use(remarkRehype)
      .use(rehypeStringify)
      .process(`# Title\n\n\`\`\`mermaid caption="Login flow"\n${source}\n\`\`\`\n\nAfter\n`),
  );
  const tree = fromHtml(html, { fragment: true });
  const text = (selector: string) => {
    const read = (node: unknown): string => {
      const { value, children } = node as { value?: string; children?: unknown[] };
      return value ?? children?.map(read).join('') ?? '';
    };
    return read(select(selector, tree));
  };

  // What the browser runtime reads, then the parts its lightbox and stylesheet expect.
  const pre = select('div.mermaid-figure > pre.mermaid', tree)!;
  expect(pre.properties.dataDiagram).toBe(source);
  expect(pre.properties.dataName).toBe('Login flow, flowchart');
  expect(text('pre.mermaid')).toBe(source);
  expect(select('div.mermaid-figure > button.mermaid-enlarge', tree)).toBeDefined();
  expect(select('div.mermaid-figure > div.mermaid-source', tree)?.properties.hidden).toBe(true);
  expect(text('div.mermaid-source code').trim()).toBe(source);
  expect(text('div.mermaid-figure + p.mermaid-caption')).toBe('A Mermaid flowchart: Login flow');
  expect(text('p.mermaid-caption + p')).toBe('After');
});
