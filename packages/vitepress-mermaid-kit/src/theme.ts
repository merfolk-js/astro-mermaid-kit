// `@merfolk-js/vitepress-mermaid-kit/theme`: the browser side, for `.vitepress/theme/index.ts`.
import { inBrowser, onContentUpdated } from 'vitepress';
import type { EnhanceAppContext } from 'vitepress';
import { draw } from './draw.js';

/**
 * Draws the site's diagrams. Call it from the theme's `enhanceApp`. It does nothing in the server
 * build.
 */
export function enhanceAppWithMermaidKit({ app }: EnhanceAppContext): void {
  if (!inBrowser) return;
  // VitePress calls back once the page's content is in the document: after hydration on the first
  // page, so the drawings are not a mismatch, then after each navigation and each edit in dev.
  // Not `router.onAfterRouteChange`: it runs before the first page is mounted, and it holds one
  // function, which the site may need. onContentUpdated has to be called while a component is being
  // set up, hence the mixin; the root component is there on every page. Mixins are part of Vue's
  // Options API: a site built with `__VUE_OPTIONS_API__: false` ignores this one.
  app.mixin({
    created() {
      if (this.$parent === null) onContentUpdated(draw);
    },
  });
}
