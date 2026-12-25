/** The part of the optional `@mermaid-lint/core` peer that `createValidator` uses. */
declare module '@mermaid-lint/core' {
  export function validateWithMermaidJS(source: string): Promise<{ ok: boolean }>;
}
