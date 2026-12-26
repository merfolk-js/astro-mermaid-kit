import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import type { FeedMode } from '@merfolk-js/astro-mermaid-kit';
import { mermaidGrammar } from '@merfolk-js/astro-mermaid-kit/grammar';
import { placeKit, shared } from '../shared/fixture-config';
import { fixtureIconPacks } from '../shared/icon-packs';

// The feed tests build this fixture with these switches. They also set the kit's own
// MERMAID_KIT_NO_PLAYWRIGHT, to behave as if Playwright were not installed: it is, at the
// workspace root.
const env = process.env;

// Sätteri with Expressive Code. The site registers the kit's grammar with Expressive Code.
export default defineConfig({
  ...shared,
  site: 'https://example.test',
  ...(env.MERMAID_KIT_BASE ? { base: env.MERMAID_KIT_BASE } : {}),
  integrations: placeKit(
    mermaidKit({
      iconPacks:
        env.MERMAID_KIT_BROKEN_ICON_PACK === '1'
          ? [fixtureIconPacks()[0]!, { name: 'kitremote', url: '/icons/missing.json' }]
          : fixtureIconPacks(env.MERMAID_KIT_BASE),
      // The ELK tests build with the layout set for the whole site.
      ...(env.MERMAID_KIT_LAYOUT ? { mermaidConfig: { layout: env.MERMAID_KIT_LAYOUT } } : {}),
      feed: {
        ...(env.MERMAID_KIT_FEED_MODE ? { mode: env.MERMAID_KIT_FEED_MODE as FeedMode } : {}),
        ...(env.MERMAID_KIT_FEED_FORMAT
          ? { format: env.MERMAID_KIT_FEED_FORMAT as 'png' | 'svg' }
          : {}),
        ...(env.MERMAID_KIT_FEED_UNAVAILABLE
          ? { onUnavailable: env.MERMAID_KIT_FEED_UNAVAILABLE as 'source' | 'error' }
          : {}),
      },
    }),
    [expressiveCode({ shiki: { langs: [mermaidGrammar] } }), mdx()],
  ),
});
