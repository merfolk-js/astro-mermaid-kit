/**
 * The check behind `validate`: asks mermaid.js, through `@mermaid-lint/core`, whether a diagram
 * parses. The package is an optional peer, so it is imported here and not at the top level.
 */
export async function createValidator(): Promise<(source: string) => Promise<boolean>> {
  let core: typeof import('@mermaid-lint/core');
  try {
    core = await import('@mermaid-lint/core');
  } catch (cause) {
    throw new Error(
      'astro-mermaid-kit: validate needs @mermaid-lint/core. Install it: pnpm add -D @mermaid-lint/core',
      { cause },
    );
  }
  return async (source) => (await core.validateWithMermaidJS(source)).ok;
}
