import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetWarnings, warnOnce } from './warnings.js';

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resetWarnings();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

describe('warnOnce', () => {
  it('warns once per key, on a line of its own, with the kit prefix', () => {
    warnOnce('a', 'first');
    warnOnce('a', 'first again');
    warnOnce('b', 'second');
    // The warnings come while Astro is rendering a page, after it has written the route's
    // name without ending the line.
    expect(warn.mock.calls).toEqual([
      ['\n[astro-mermaid-kit] first'],
      ['\n[astro-mermaid-kit] second'],
    ]);
  });

  it('warns again after resetWarnings', () => {
    warnOnce('a', 'first');
    resetWarnings();
    warnOnce('a', 'first');
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
