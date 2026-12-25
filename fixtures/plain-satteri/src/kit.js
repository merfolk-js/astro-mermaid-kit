import { resolveAssets } from '@merfolk-js/astro-mermaid-kit/setup';

// Read by the build script, for the palette CSS, and by the browser entry, for the config. Not the
// default selector, so the tests see that both follow it.
export const kit = resolveAssets({ darkSelector: 'html.dark' });
