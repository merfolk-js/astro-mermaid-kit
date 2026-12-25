// Not public API: what our framework packages need in the build, around the pages
// (`@merfolk-js/mermaid-kit/internal/build`). Apart from `./internal.ts`, so that a page does not
// load the feed renderer and its HTTP server.
export { describeFence } from './adapters/shared.js';
export type { ResolvedAdapterInput } from './adapters/shared.js';
export type {
  CaptionGenerated,
  CaptionOptions,
  CaptionOrder,
  CaptionTypeOptions,
  CaptionWording,
} from './captions.js';
export { isResolvedWording } from './captions.js';
export { renderFeedImages } from './feed/render.js';
export type { FeedLogger } from './feed/render.js';
export type { IconifyIconSet, IconPackOption } from './icon-packs.js';
export { resolveOptions } from './options.js';
export type {
  FeedMode,
  FeedOnUnavailable,
  MermaidKitOptions,
  ResolvedOptions,
  SiteEnv,
} from './options.js';
export {
  STATE_ENV,
  initState,
  paletteCssPath,
  readManifest,
  recordFeedImage,
  recordShikiThemes,
  resetManifest,
} from './state.js';
export { createValidator } from './validate.js';
