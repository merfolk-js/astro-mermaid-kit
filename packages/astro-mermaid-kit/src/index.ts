import { mermaidKit } from './integration.js';

export { mermaidKit };
export { resolveMermaidConfig } from '@merfolk-js/mermaid-kit/mermaid-config';
export type {
  CaptionGenerated,
  CaptionOptions,
  CaptionOrder,
  CaptionTypeOptions,
  FeedMode,
  FeedOnUnavailable,
  IconifyIconSet,
  IconPackOption,
  MermaidKitOptions,
} from '@merfolk-js/mermaid-kit/internal/build';
export type { MermaidKitWrapper } from './wrapper.js';
export type { MermaidPalette, Mode, PaletteOption } from '@merfolk-js/mermaid-kit/palettes';
export default mermaidKit;
