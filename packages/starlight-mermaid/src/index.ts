import type { StarlightPlugin, StarlightUserConfig } from '@astrojs/starlight/types';
import type { ShikiConfig } from 'astro';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import type { MermaidKitOptions } from '@merfolk-js/astro-mermaid-kit';
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/astro-mermaid-kit/grammar';

/** The same options as `mermaidKit()`. */
export type StarlightMermaidOptions = MermaidKitOptions;

type ExpressiveCode = StarlightUserConfig['expressiveCode'];

type Languages = NonNullable<ShikiConfig['langs']>;

/**
 * The site's Expressive Code settings with the kit's grammars added, or `undefined` when there is
 * nothing to add them to: Expressive Code, or its Shiki plugin, is turned off.
 *
 * `astroLangs` are the languages in Astro's own `markdown.shikiConfig`. Expressive Code uses them only
 * while `shiki.langs` is not set, which it always is from here on, so they are passed along.
 */
function withGrammars(expressiveCode: ExpressiveCode, astroLangs: Languages = []): ExpressiveCode {
  if (expressiveCode === false) return undefined;
  const settings = typeof expressiveCode === 'object' ? expressiveCode : {};
  if (settings.shiki === false) return undefined;
  const shiki = typeof settings.shiki === 'object' ? settings.shiki : {};
  return {
    ...settings,
    // The site's own languages last: Shiki keeps the last grammar given for a name.
    shiki: { ...shiki, langs: [mermaidGrammar, mermaidInMarkdown, ...(shiki.langs ?? astroLangs)] },
  };
}

/**
 * The Starlight plugin: adds `mermaidKit()` to the site with the options given, and the kit's
 * Mermaid grammars to Starlight's Expressive Code, which an Astro integration cannot change.
 */
export function starlightMermaid(options: StarlightMermaidOptions = {}): StarlightPlugin {
  return {
    name: 'starlight-mermaid',
    hooks: {
      'config:setup'({ config, astroConfig, updateConfig, addIntegration }) {
        // Starlight puts it right after itself in the site's integrations, so its setup runs next.
        addIntegration(mermaidKit(options, { wrappedBy: '@merfolk-js/starlight-mermaid' }));
        const expressiveCode = withGrammars(
          config.expressiveCode,
          astroConfig.markdown?.shikiConfig?.langs,
        );
        if (expressiveCode !== undefined) updateConfig({ expressiveCode });
      },
    },
  };
}

export default starlightMermaid;
