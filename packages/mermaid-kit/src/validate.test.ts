import { describe, expect, it, vi } from 'vitest';

describe('createValidator', () => {
  it('returns the ok flag of validateWithMermaidJS', async () => {
    vi.resetModules();
    const validateWithMermaidJS = vi.fn(async (source: string) => ({
      ok: !source.includes('broken'),
    }));
    vi.doMock('@mermaid-lint/core', () => ({ validateWithMermaidJS }));
    const { createValidator } = await import('./validate.js');
    const isValid = await createValidator();
    expect(await isValid('flowchart LR\n  A --> B')).toBe(true);
    expect(await isValid('broken')).toBe(false);
    expect(validateWithMermaidJS).toHaveBeenCalledWith('broken');
    vi.doUnmock('@mermaid-lint/core');
  });

  it('rejects with the install message when the import fails', async () => {
    vi.resetModules();
    vi.doMock('@mermaid-lint/core', () => {
      throw new Error('Cannot find module');
    });
    const { createValidator } = await import('./validate.js');
    await expect(createValidator()).rejects.toThrow(
      'astro-mermaid-kit: validate needs @mermaid-lint/core. Install it: pnpm add -D @mermaid-lint/core',
    );
    vi.doUnmock('@mermaid-lint/core');
  });
});
