// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onReducedMotionChange, prefersReducedMotion, registerMotion } from './motion.js';
import type { MotionRegistry } from './motion.js';

interface Registered {
  id: string;
  needs: (parse: unknown, request: unknown) => boolean;
  load: () => Promise<{ kind: string; id: string }>;
}

function fakeMermaid() {
  const registerPlugins = vi.fn<(plugins: Registered[]) => Promise<void>>(async () => {});
  return { mermaid: { registerPlugins } as unknown as MotionRegistry, registerPlugins };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('registerMotion', () => {
  it('does nothing while the option is off', async () => {
    const { mermaid, registerPlugins } = fakeMermaid();
    await registerMotion(mermaid);
    await registerMotion(mermaid, false);
    expect(registerPlugins).not.toHaveBeenCalled();
  });

  it('registers the motion extension, and only once per Mermaid', async () => {
    const { mermaid, registerPlugins } = fakeMermaid();
    await registerMotion(mermaid, true);
    await registerMotion(mermaid, true);
    expect(registerPlugins).toHaveBeenCalledTimes(1);
    expect(registerPlugins.mock.calls[0]![0]).toEqual([
      expect.objectContaining({ id: 'astro-mermaid-kit-motion' }),
    ]);

    const other = fakeMermaid();
    await registerMotion(other.mermaid, true);
    expect(other.registerPlugins).toHaveBeenCalledTimes(1);
  });

  it('registers it lazily: Mermaid runs it only for a flowchart with an animate or step edge', async () => {
    const { mermaid, registerPlugins } = fakeMermaid();
    await registerMotion(mermaid, true);
    const [extension] = registerPlugins.mock.calls[0]![0];
    const svg = (diagram: string) => ({ diagram, format: 'svg' });
    const animated = { model: { edges: [{ animate: true }] } };
    expect(extension!.needs(animated, svg('flowchart'))).toBe(true);
    expect(extension!.needs({ model: { edges: [{}] } }, svg('flowchart'))).toBe(false);
    expect(extension!.needs(animated, svg('sequence'))).toBe(false);
    await expect(extension!.load()).resolves.toMatchObject({
      kind: 'extension',
      id: 'astro-mermaid-kit-motion',
    });
  });

  it("gives the extension the reader's reduced-motion setting as it is at each drawing", async () => {
    const query = { matches: false, addEventListener: vi.fn() };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => query),
    );
    expect(prefersReducedMotion()).toBe(false);
    query.matches = true;
    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('logs and carries on when Mermaid refuses the extension', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { mermaid, registerPlugins } = fakeMermaid();
    const refused = new Error('no extensions here');
    registerPlugins.mockRejectedValueOnce(refused);
    await expect(registerMotion(mermaid, true)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      '[astro-mermaid-kit] The motion extension could not be registered.',
      refused,
    );
  });
});

describe('the reduced-motion setting', () => {
  it('is "no preference" where there is no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(() => onReducedMotionChange(() => {})).not.toThrow();
  });

  it('calls the listener when the setting changes', () => {
    const query = { matches: false, addEventListener: vi.fn() };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => query),
    );
    const listener = vi.fn();
    onReducedMotionChange(listener);
    expect(query.addEventListener).toHaveBeenCalledWith('change', listener);
  });
});
