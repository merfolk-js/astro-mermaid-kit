import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import starlightMermaid from '@merfolk-js/starlight-mermaid';
import {
  alsoListKit,
  pluginExpressiveCode,
  shared,
  starlightExpressiveCode,
  tides,
} from '../shared/fixture-config';
import { fixtureIconPacks } from '../shared/icon-packs';

// The Starlight plugin on Astro's default Sätteri processor, with validation on. The kit is not in
// this site's dependencies: the plugin brings it.
const options = { validate: 'mermaid-lint', iconPacks: fixtureIconPacks() } as const;

export default defineConfig({
  ...shared,
  integrations: await alsoListKit(options, [
    starlight({
      title: 'starlight-plugin-satteri',
      expressiveCode: starlightExpressiveCode({
        ...pluginExpressiveCode,
        shiki: { ...pluginExpressiveCode.shiki, langs: [tides] },
      }),
      plugins: [starlightMermaid(options)],
    }),
  ]),
});
