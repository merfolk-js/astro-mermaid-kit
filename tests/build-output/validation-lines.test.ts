import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { astroBuild } from './build.js';
import { FIXTURES } from './fixtures.js';

// The fixtures with validation on: Starlight on Sätteri and on unified. Each builds a broken
// fence from a content collection's .md file (Astro hands the processor its body without the
// frontmatter) and from an .mdx page (compiled whole). The warning names the file's own line.
const fixtures = FIXTURES.filter((fixture) => fixture.validate);

/** This process's environment without the variables Vitest sets for Vite (see feed.test.ts). */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-lines-'));
const logs = new Map<string, string>();

beforeAll(async () => {
  await Promise.all(
    fixtures.map(async (fixture) => {
      const { stdout, stderr } = await astroBuild({
        cwd: fixture.dir,
        env: {
          ...buildEnv,
          MERMAID_KIT_OUT: join(root, fixture.name, 'dist'),
          MERMAID_KIT_CACHE: join(root, fixture.name, 'cache'),
        },
        maxBuffer: 64 * 1024 * 1024,
      });
      logs.set(fixture.name, stdout + stderr);
    }),
  );
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The line of a file's first `mermaid` fence, counted from 1 at the top of the file. */
function fenceLine(file: string): number {
  return readFileSync(file, 'utf8').split('\n').indexOf('```mermaid') + 1;
}

describe.each(fixtures)('validation warnings on $name', (fixture) => {
  it.each([
    ['a content collection .md file', 'fixtures/shared/content/broken.md'],
    ['an .mdx page', 'fixtures/shared/pages/broken.mdx'],
  ])('give the line in the file for %s', (_name, file) => {
    const line = fenceLine(file);
    expect(line).toBeGreaterThan(4);
    const warnings = logs
      .get(fixture.name)!
      .split('\n')
      .filter((entry) => entry.includes('invalid mermaid diagram') && entry.includes(file));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`${resolve(file)}:${line};`);
  });

  it('do not mention a fence left as code, though it is not a diagram', () => {
    const page = 'fixtures/shared/pages/fence-flags.md';
    // Guards the check: the page has such a fence, and the build wrote it.
    expect(readFileSync(page, 'utf8')).toContain('```mermaid code\nflowchart LR\n  Unfinished -->');
    const log = logs.get(fixture.name)!;
    expect(log).toContain('/fence-flags/index.html');
    expect(log.split('\n').filter((entry) => entry.includes('fence-flags.md'))).toEqual([]);
    // The two it does warn about, and no third.
    expect(
      log.split('\n').filter((entry) => entry.includes('invalid mermaid diagram')),
    ).toHaveLength(2);
  });
});
