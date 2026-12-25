import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerLayouts } from './layouts.js';
import type { LayoutRegistry } from './layouts.js';

function fakeMermaid() {
  const registerLayoutLoaders = vi.fn<(loaders: { name: string }[]) => void>();
  const mermaid = { registerLayoutLoaders } as unknown as LayoutRegistry;
  return { mermaid, calls: registerLayoutLoaders.mock.calls };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('registerLayouts', () => {
  it('registers the ELK layouts, and only once per Mermaid', async () => {
    const { mermaid, calls } = fakeMermaid();
    await registerLayouts(mermaid);
    await registerLayouts(mermaid);
    expect(calls).toHaveLength(1);
    const names = calls[0]![0].map((loader) => loader.name);
    // The name a site or a diagram asks for, and one of its algorithms.
    expect(names).toContain('elk');
    expect(names).toContain('elk.stress');
  });

  it('logs, and does not throw, when Mermaid refuses the layouts', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mermaid = {
      registerLayoutLoaders: () => {
        throw new Error('Invalid layout loader');
      },
    } as unknown as LayoutRegistry;
    await expect(registerLayouts(mermaid)).resolves.toBeUndefined();
    expect(String(error.mock.calls[0]![0])).toMatch(/^\[astro-mermaid-kit\] The ELK layouts could/);
  });
});
