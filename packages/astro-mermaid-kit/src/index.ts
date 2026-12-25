import { mermaidKit } from './integration.js';

export { mermaidKit };
export { resolveMermaidConfig } from './options.js';
export type {
  CaptionGenerated,
  CaptionOptions,
  CaptionOrder,
  CaptionTypeOptions,
} from './captions.js';
export type { IconifyIconSet, IconPackOption } from './icon-packs.js';
export type { FeedMode, FeedOnUnavailable, MermaidKitOptions } from './options.js';
export type { MermaidKitWrapper } from './wrapper.js';
export type { MermaidPalette, Mode, PaletteOption } from './palettes/index.js';
export default mermaidKit;
