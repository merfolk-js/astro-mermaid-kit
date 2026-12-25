// Never loaded by a page. `astro dev` names this module for Vite's dependency optimiser (see the
// Astro package's integration.ts), so that Mermaid and its icons and ELK packages are pre-bundled
// as chunks this module imports statically, not as optimiser entries of their own.
//
// Why: the client imports all three on demand, and Mermaid 13 in turn imports every diagram on
// demand. When Vite finds a new dependency after the first page (Astro's view transitions, say) it
// bundles again, and the chunks' hashed names can change. Vite 8 reloads the page only when the
// static imports of an entry changed; it does not look at dynamic ones. With `mermaid` as an entry
// nothing static changes, the page keeps the old `mermaid.js`, and the diagram chunks it asks for
// are gone (504 Outdated Optimize Dep) until the dev server restarts. Through this module the
// change reaches an entry's static imports, and Vite reloads the page as it should.
export { default as mermaid } from 'mermaid';
export { icons } from '@mermaid-js/plugin-icons';
export { elkLayouts } from '@mermaid-js/layout-elk';
