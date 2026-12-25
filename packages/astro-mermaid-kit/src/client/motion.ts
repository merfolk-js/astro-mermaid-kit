// Registers the kit's motion extension with Mermaid, once per page load, on a site with the
// `motion` option on. The extension itself (motion-extension.ts) is a chunk of its own that only
// such a site loads, and only on a page with a diagram.
import type { Mermaid } from 'mermaid';

/** The part of Mermaid's API this module uses. */
export type MotionRegistry = Pick<Mermaid, 'registerPlugins'>;

const registered = new WeakSet<MotionRegistry>();

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** The reader's reduced-motion setting, or undefined where there is no `matchMedia`. */
function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof matchMedia === 'function' ? matchMedia(REDUCED_MOTION) : undefined;
}

/** Whether the reader asked for reduced motion. */
export function prefersReducedMotion(): boolean {
  return reducedMotionQuery()?.matches ?? false;
}

/** Calls `listener` whenever the reader's reduced-motion setting changes. */
export function onReducedMotionChange(listener: () => void): void {
  reducedMotionQuery()?.addEventListener('change', listener);
}

/**
 * Registers the motion extension with `mermaid`, the first time it is called for that Mermaid
 * instance with `enabled`. Safe to call before every render.
 */
export async function registerMotion(mermaid: MotionRegistry, enabled = false): Promise<void> {
  if (!enabled || registered.has(mermaid)) return;
  registered.add(mermaid);
  try {
    const { motionExtension } = await import('./motion-extension.js');
    await mermaid.registerPlugins([motionExtension({ reducedMotion: prefersReducedMotion })]);
  } catch (error) {
    // Every diagram still draws, with Mermaid's own motion.
    console.error('[astro-mermaid-kit] The motion extension could not be registered.', error);
  }
}
