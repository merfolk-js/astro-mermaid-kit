import { markdownItMermaid } from '@merfolk-js/astro-mermaid-kit/markdown-it';
import MarkdownIt from 'markdown-it';
import { buildSite } from '../shared/plain/build.mjs';

const md = new MarkdownIt().use(markdownItMermaid);

await buildSite(import.meta.dirname, (markdown) => md.render(markdown));
