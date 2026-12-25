import { describe, expect, it } from 'vitest';
import { resolveLangs } from './langs.js';

describe('resolveLangs', () => {
  it("defaults to ['mermaid'], as a fresh array", () => {
    expect(resolveLangs(undefined)).toEqual(['mermaid']);
    expect(resolveLangs(undefined)).not.toBe(resolveLangs(undefined));
  });

  it('keeps the given list, without duplicates', () => {
    expect(resolveLangs(['mermaid', 'mmd', 'mmd'])).toEqual(['mermaid', 'mmd']);
    expect(resolveLangs(['mmd'])).toEqual(['mmd']);
  });

  it.each([[[]], ['mermaid'], [null], [{ 0: 'mermaid' }]])('rejects %j as the list', (option) => {
    expect(() => resolveLangs(option)).toThrow(/astro-mermaid-kit: langs must be an array/);
  });

  it.each([[''], ['two words'], ['tab\tbed'], [1], [null]])('rejects %j as a name', (lang) => {
    expect(() => resolveLangs(['mermaid', lang])).toThrow(/astro-mermaid-kit: langs holds/);
  });
});
