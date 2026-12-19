// Registers the site's icon packs with Mermaid, once per page load, and with them Mermaid's icons
// extension: Mermaid 13 keeps the packs but draws no icon without `@mermaid-js/plugin-icons`. The
// extension is loaded only on a site that has packs. A URL pack is fetched only when a diagram
// first uses one of its icons. A pack that fails to load logs one error and leaves Mermaid's "?"
// placeholder in place of its icons; other icons and diagrams still draw.
import type { Mermaid } from 'mermaid';
import { ICON_PACK_ERROR } from '../icon-packs.js';
import type { IconifyIconSet, ResolvedIconPack } from '../icon-packs.js';

/** The part of Mermaid's API this module uses. */
export type IconPackRegistry = Pick<Mermaid, 'registerIconPacks' | 'registerPlugins'>;
type IconLoaders = Parameters<IconPackRegistry['registerIconPacks']>[0];

const registered = new WeakSet<IconPackRegistry>();

/** Fetches a pack's JSON at most once, whether it succeeds or fails. */
function urlLoader(name: string, url: string): () => Promise<IconifyIconSet> {
  let loading: Promise<IconifyIconSet> | undefined;
  return () =>
    (loading ??= (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as unknown;
        if (typeof json !== 'object' || json === null || !('icons' in json)) {
          throw new Error('the response is not Iconify JSON');
        }
        return json as IconifyIconSet;
      } catch (error) {
        console.error(`${ICON_PACK_ERROR} "${name}" failed to load from ${url}.`, error);
        throw error;
      }
    })());
}

/**
 * Registers the icons extension and `packs` with `mermaid`, the first time it is called for that
 * Mermaid instance. Safe to call before every render.
 */
export async function registerIconPacks(
  mermaid: IconPackRegistry,
  packs: ResolvedIconPack[] = [],
): Promise<void> {
  if (!packs.length || registered.has(mermaid)) return;
  registered.add(mermaid);
  try {
    const { icons } = await import('@mermaid-js/plugin-icons');
    await mermaid.registerPlugins([icons]);
    mermaid.registerIconPacks(
      packs.map((pack) =>
        'url' in pack
          ? { name: pack.name, loader: urlLoader(pack.name, pack.url) }
          : // Mermaid reads icons by the prefix it was registered under.
            { name: pack.name, icons: { ...pack.icons, prefix: pack.name } },
      ) as IconLoaders,
    );
  } catch (error) {
    // Diagrams without icons still draw; icons show Mermaid's placeholder.
    console.error(`${ICON_PACK_ERROR}s could not be registered.`, error);
  }
}
