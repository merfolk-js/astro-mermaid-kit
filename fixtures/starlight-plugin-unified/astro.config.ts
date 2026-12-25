import { unified } from '@astrojs/markdown-remark';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import starlightMermaid from '@merfolk-js/starlight-mermaid';
import { definePalette } from '@merfolk-js/starlight-mermaid/palettes';
import {
  alsoListKit,
  pluginExpressiveCode,
  shared,
  starlightExpressiveCode,
  tides,
} from '../shared/fixture-config';
import { fixtureIconPacks } from '../shared/icon-packs';

// The Starlight plugin on the unified processor, with validation on. The kit is not in this site's
// dependencies: the plugin brings it.
const options = {
  palette: definePalette('neutral'),
  validate: 'mermaid-lint',
  iconPacks: fixtureIconPacks(),
} as const;

export default defineConfig({
  ...shared,
  markdown: { processor: unified(), shikiConfig: { langs: [tides] } },
  integrations: await alsoListKit(options, [
    starlight({
      title: 'starlight-plugin-unified',
      expressiveCode: starlightExpressiveCode(pluginExpressiveCode),
      plugins: [starlightMermaid(options)],
    }),
  ]),
});
