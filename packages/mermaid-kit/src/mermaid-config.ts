// `@merfolk-js/mermaid-kit/mermaid-config`: the Mermaid config the kit draws with, for code that runs
// in the browser, such as a playground that calls `mermaid.render()` itself. Nothing this module
// loads imports from Node or reaches the integration, the build state, the feed code or the
// adapters; mermaid-config.test.ts checks that.
export { resolveMermaidConfig } from './options.js';
export type { MermaidKitOptions } from './options.js';
export {
  PRESETS,
  definePalette,
  neutral,
  resolvePalette,
  roseTeal,
  themeVariables,
} from './palettes/index.js';
export type {
  MermaidPalette,
  Mode,
  PaletteOption,
  PalettePair,
  PresetName,
  ThemeVariables,
} from './palettes/index.js';
