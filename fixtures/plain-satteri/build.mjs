// Builds the site into dist/ without Astro: Vite bundles the browser entry, and Sätteri compiles
// each Markdown file into a page that links the bundle.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { satteriMermaid } from '@merfolk-js/astro-mermaid-kit/satteri';
import { markdownToHtml } from 'satteri';
import { build } from 'vite';
import { kit } from './src/kit.js';

const root = import.meta.dirname;
const content = join(root, 'content');
const dist = join(root, 'dist');

await build({
  root,
  build: {
    // Mermaid's diagram chunks are over Vite's 500 kB warning.
    chunkSizeWarningLimit: 5000,
    rolldownOptions: {
      input: join(root, 'src', 'main.js'),
      // Fixed names, for the pages below to link.
      output: { entryFileNames: 'assets/main.js', assetFileNames: 'assets/[name][extname]' },
    },
  },
});

for (const file of readdirSync(content)) {
  const route = file.replace(/\.md$/, '');
  const markdown = readFileSync(join(content, file), 'utf8');
  const { html } = markdownToHtml(markdown, { mdastPlugins: [satteriMermaid()] });
  mkdirSync(join(dist, route), { recursive: true });
  writeFileSync(join(dist, route, 'index.html'), page(route, html));
}

function page(title, body) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <link rel="icon" href="data:," />
    <style>${kit.paletteCss}</style>
    <link rel="stylesheet" href="/assets/main.css" />
    <script type="module" src="/assets/main.js"></script>
  </head>
  <body>
    <button id="toggle" type="button">Toggle dark mode</button>
    <button id="swap" type="button">Swap in the sequence diagram</button>
    <main>
${body}
    </main>
  </body>
</html>
`;
}
