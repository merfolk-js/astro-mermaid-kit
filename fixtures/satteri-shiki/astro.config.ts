import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { kitOptions, placeKit, shared } from '../shared/fixture-config';

// Astro's defaults: the Sätteri processor and Shiki. The inject-off build sets `inject: false`,
// and the own-look build sets `palette: 'mermaid'` and `fences: 'marked'`.
export default defineConfig({
  ...shared,
  integrations: placeKit(mermaidKit(kitOptions()), [mdx()]),
});
