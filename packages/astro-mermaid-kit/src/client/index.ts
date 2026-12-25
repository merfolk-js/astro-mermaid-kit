// The browser runtime: renders the page's Mermaid diagrams, re-renders them when the
// colour mode changes, and adds the lightbox. It receives a ready config and runs in the
// browser only, so it imports no Node module and none of the kit's palette code.
import type { ResolvedIconPack } from '../icon-packs.js';
import { holdHashPosition } from './hash-position.js';
import { createLightbox } from './lightbox.js';
import { onReducedMotionChange } from './motion.js';
import { createRenderer, currentMode } from './render.js';

export interface ClientConfig {
  darkSelector: string;
  lightbox: boolean;
  /** `mermaidInitConfig(o, 'light')` */
  light: Record<string, unknown>;
  /** `mermaidInitConfig(o, 'dark')` */
  dark: Record<string, unknown>;
  /** Registered with Mermaid before the first render. Absent when the site has none. */
  iconPacks?: ResolvedIconPack[];
  /** The `motion` option. Absent when it is off. */
  motion?: true;
}

let started = false;

export function start(config: ClientConfig): void {
  if (started) return;
  started = true;

  const lightbox = createLightbox(config.lightbox);
  const restoreHashPosition = holdHashPosition();
  const renderer = createRenderer(config, () => {
    restoreHashPosition();
    return lightbox.enhance();
  });

  let requestedMode = currentMode(config.darkSelector);
  void renderer.render(requestedMode);

  // Re-render whenever the page's mode changes, whatever changed it: the toggle, an OS
  // theme change or a bfcache restore. The dark selector may match on an attribute or a
  // class, so every attribute of <html> is watched, and the selector decides whether the
  // mode changed. That gives one render per change, and none when the mode is unchanged.
  new MutationObserver(() => {
    const mode = currentMode(config.darkSelector);
    if (mode === requestedMode) return;
    requestedMode = mode;
    // The open dialog holds a copy of the diagram in the old mode's colours.
    lightbox.close();
    void renderer.render(mode);
  }).observe(document.documentElement, { attributes: true });

  // With motion on, what a diagram shows depends on the reader's reduced-motion setting, so a
  // change to it draws the page again, in the same mode.
  if (config.motion) {
    onReducedMotionChange(() => {
      lightbox.close();
      void renderer.redraw(requestedMode);
    });
  }

  // Astro's view transitions swap the page without reloading it.
  document.addEventListener('astro:page-load', () => {
    requestedMode = currentMode(config.darkSelector);
    void renderer.refresh(requestedMode);
  });
}
