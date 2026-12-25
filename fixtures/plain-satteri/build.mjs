import { satteriMermaid } from '@merfolk-js/astro-mermaid-kit/satteri';
import { markdownToHtml } from 'satteri';
import { buildSite } from '../shared/plain/build.mjs';

await buildSite(
  import.meta.dirname,
  (markdown) => markdownToHtml(markdown, { mdastPlugins: [satteriMermaid()] }).html,
);
