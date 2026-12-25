// Not public API. The `.astro` component ships as source, so it reaches compiled modules through
// this one entry point (`@merfolk-js/astro-mermaid-kit/internal`), the core's among them: under
// pnpm a site cannot resolve the core by name.
export { mermaidAssets } from './assets.js';
export { codeThemeProps } from './source-themes.js';
export {
  diagramMeta,
  diagramName,
  enlargeButtonAttributes,
  htmlText,
  inlineHtml,
  inlineText,
  layoutAttributes,
  parseInline,
  readState,
  separatorAfter,
} from '@merfolk-js/mermaid-kit/internal';
