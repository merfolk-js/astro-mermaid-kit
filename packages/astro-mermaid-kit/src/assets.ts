// What `<MermaidAssets>` writes into a page: the parts the integration was told not to inject
// that cannot come from a static file, because they are made from the site's config.
import {
  clientConfig,
  hasState,
  paletteCss,
  readState,
  warnOnce,
} from '@merfolk-js/mermaid-kit/internal';

export interface MermaidAssetsParts {
  /** The palette's custom properties, for an inline `<style>`. Set when they are not injected. */
  paletteCss?: string;
  /** The runtime's config as JSON, for the component's script. Set when it is not injected. */
  clientConfigJson?: string;
}

/**
 * The parts `<MermaidAssets>` emits, escaped so they cannot close the element they are
 * written into. Empty when the integration injects both, and on a page rendered on demand,
 * where the build state is not there: that page gets a warning, once, instead of an error.
 */
export function mermaidAssets(): MermaidAssetsParts {
  if (!hasState()) {
    warnOnce(
      'mermaid-assets-state',
      '<MermaidAssets> rendered on a page without the build state, so it emitted nothing. It ' +
        'needs a prerendered page to emit the palette variables or the runtime.',
    );
    return {};
  }
  const { options } = readState();
  const parts: MermaidAssetsParts = {};
  if (!options.inject.palette) {
    // `<` is only valid in CSS inside a string, where `\3c ` means the same.
    parts.paletteCss = paletteCss(options.palette, options.darkSelector).replaceAll('<', '\\3c ');
  }
  if (!options.inject.runtime) {
    parts.clientConfigJson = JSON.stringify(clientConfig(options)).replaceAll('<', '\\u003c');
  }
  return parts;
}
