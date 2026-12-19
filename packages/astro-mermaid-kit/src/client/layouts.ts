// Registers the ELK layouts with Mermaid, once per page load. Mermaid 13 moved ELK out of the
// `mermaid` package into `@mermaid-js/layout-elk`; without it a diagram that asks for
// `layout: elk` is drawn with the built-in engine. Registering costs a few kB: the engine itself
// (elkjs, about 1.5 MB) is a chunk of its own that Mermaid loads only for a diagram that names
// an ELK layout.
import type { Mermaid } from 'mermaid';

/** The part of Mermaid's API this module uses. */
export type LayoutRegistry = Pick<Mermaid, 'registerLayoutLoaders'>;
type LayoutLoaders = Parameters<LayoutRegistry['registerLayoutLoaders']>[0];

const registered = new WeakSet<LayoutRegistry>();

/** Registers the ELK layouts with `mermaid`, the first time it is called for that instance. */
export async function registerLayouts(mermaid: LayoutRegistry): Promise<void> {
  if (registered.has(mermaid)) return;
  registered.add(mermaid);
  try {
    const { elkLayouts } = await import('@mermaid-js/layout-elk');
    mermaid.registerLayoutLoaders(elkLayouts as LayoutLoaders);
  } catch (error) {
    // Every diagram still draws; one that asks for ELK is laid out by the built-in engine.
    console.error('[astro-mermaid-kit] The ELK layouts could not be registered.', error);
  }
}
