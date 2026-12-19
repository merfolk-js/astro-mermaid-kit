// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerIconPacks } from './icons.js';
import type { IconPackRegistry } from './icons.js';

const ICONS = { prefix: 'other', icons: { box: { body: '<rect/>' } } };

type Loader = { name: string; loader?: () => Promise<unknown>; icons?: unknown };

function fakeMermaid() {
  const registerIconPacksMock = vi.fn<(packs: Loader[]) => void>();
  const registerPlugins = vi.fn<(plugins: { id: string }[]) => Promise<void>>(async () => {});
  const mermaid = {
    registerIconPacks: registerIconPacksMock,
    registerPlugins,
  } as unknown as IconPackRegistry;
  return { mermaid, calls: registerIconPacksMock.mock.calls, plugins: registerPlugins.mock.calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('registerIconPacks', () => {
  it('does nothing without packs', async () => {
    const { mermaid, calls, plugins } = fakeMermaid();
    await registerIconPacks(mermaid, undefined);
    await registerIconPacks(mermaid, []);
    expect(calls).toEqual([]);
    expect(plugins).toEqual([]);
  });

  it('registers inline packs under their name, and only once per Mermaid', async () => {
    const { mermaid, calls } = fakeMermaid();
    await registerIconPacks(mermaid, [{ name: 'kit', icons: ICONS }]);
    await registerIconPacks(mermaid, [{ name: 'kit', icons: ICONS }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]![0]).toEqual([{ name: 'kit', icons: { ...ICONS, prefix: 'kit' } }]);
  });

  it("registers Mermaid's icons extension with the packs: Mermaid 13 draws no icon without it", async () => {
    const { mermaid, plugins } = fakeMermaid();
    await registerIconPacks(mermaid, [{ name: 'kit', icons: ICONS }]);
    await registerIconPacks(mermaid, [{ name: 'kit', icons: ICONS }]);
    expect(plugins).toHaveLength(1);
    expect(plugins[0]![0]).toEqual([expect.objectContaining({ id: 'icons' })]);
  });

  it('registers a url pack as a loader that fetches it once, on first use', async () => {
    const fetch = vi.fn(async () => Response.json(ICONS));
    vi.stubGlobal('fetch', fetch);
    const { mermaid, calls } = fakeMermaid();
    await registerIconPacks(mermaid, [{ name: 'remote', url: '/icons/remote.json' }]);
    expect(fetch).not.toHaveBeenCalled();
    const [pack] = calls[0]![0];
    expect(pack!.name).toBe('remote');
    await expect(pack!.loader!()).resolves.toEqual(ICONS);
    await expect(pack!.loader!()).resolves.toEqual(ICONS);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/icons/remote.json');
  });

  it.each([
    ['a 404', async () => new Response('missing', { status: 404 }), /HTTP 404/],
    [
      'a network error',
      async () => Promise.reject(new TypeError('Failed to fetch')),
      /Failed to fetch/,
    ],
    ['JSON that is not an icon set', async () => Response.json({ nope: true }), /not Iconify JSON/],
  ])(
    'logs one error with the kit prefix after %s, and does not fetch again',
    async (_, answer, cause) => {
      const fetch = vi.fn(answer);
      vi.stubGlobal('fetch', fetch);
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { mermaid, calls } = fakeMermaid();
      await registerIconPacks(mermaid, [{ name: 'remote', url: '/icons/remote.json' }]);
      const loader = calls[0]![0][0]!.loader!;
      // Mermaid calls the loader for each icon it draws from the pack.
      await expect(loader()).rejects.toThrow(cause);
      await expect(loader()).rejects.toThrow(cause);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.mock.calls[0]![0])).toBe(
        '[astro-mermaid-kit] Icon pack "remote" failed to load from /icons/remote.json.',
      );
    },
  );

  it('logs, and does not throw, when Mermaid refuses the packs', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mermaid = {
      registerPlugins: async () => {},
      registerIconPacks: () => {
        throw new Error('Invalid icon loader');
      },
    } as unknown as IconPackRegistry;
    await expect(
      registerIconPacks(mermaid, [{ name: 'kit', icons: ICONS }]),
    ).resolves.toBeUndefined();
    expect(String(error.mock.calls[0]![0])).toMatch(/^\[astro-mermaid-kit\] Icon packs could not/);
  });
});
