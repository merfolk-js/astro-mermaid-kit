import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { kitModules, throughWrapper } from './wrapper.js';

const CLIENT = '@merfolk-js/astro-mermaid-kit/client';

describe('kitModules', () => {
  /** Runs `resolveId` on a site where only the importers in `seenFrom` can see the kit. */
  async function resolveId(source: string, seenFrom: (importer?: string) => boolean) {
    const resolve = vi.fn(async (id: string, importer?: string) =>
      seenFrom(importer) ? { id: `${importer}:${id}` } : null,
    );
    const result = await kitModules().resolveId.call({ resolve }, source, '/site/page.js');
    return { result, resolve };
  }

  it('finds the kit as the site does when the site can see it', async () => {
    const { result, resolve } = await resolveId(CLIENT, () => true);
    expect(result).toEqual({ id: `/site/page.js:${CLIENT}` });
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('finds it from the kit itself when the site cannot', async () => {
    const { result, resolve } = await resolveId(CLIENT, (from) => from !== '/site/page.js');
    expect(result).not.toBeNull();
    const importer = resolve.mock.calls[1]![1]!;
    expect(existsSync(importer)).toBe(true);
    expect(importer).toContain('astro-mermaid-kit');
  });

  it.each(['mermaid', '@merfolk-js/astro-mermaid-kit-extra', '@merfolk-js/mermaid-lightbox'])(
    'leaves %s to the other resolvers',
    async (source) => {
      const { result, resolve } = await resolveId(source, () => true);
      expect(result).toBeNull();
      expect(resolve).not.toHaveBeenCalled();
    },
  );
});

describe('throughWrapper', () => {
  it('names each entry through the wrapping package', () => {
    expect(throughWrapper([CLIENT, 'a > b'], { wrappedBy: 'wrapper' })).toEqual([
      `wrapper > ${CLIENT}`,
      'wrapper > a > b',
    ]);
  });

  it('changes nothing without one', () => {
    expect(throughWrapper([CLIENT], {})).toEqual([CLIENT]);
  });
});
