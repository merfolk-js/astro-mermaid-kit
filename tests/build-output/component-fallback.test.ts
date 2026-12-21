import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { astroBuild } from './build.js';
import { COMPONENT_ROUTES, FIXTURES, page, parse } from './fixtures.js';

// Two sites where `<MermaidDiagram>` has no Expressive Code component to use, and what it does.

/** This process's environment without the variables Vitest sets for Vite (see feed.test.ts). */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      // Not the state of a build this process ran earlier: the kit-less build must find none.
      key !== 'ASTRO_MERMAID_KIT_STATE_DIR' &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-fallback-'));

/** Builds a fixture into its own folder under `root`. Resolves with the log, pass or fail. */
async function build(fixtureName: string, name: string, env: Record<string, string>) {
  const fixture = FIXTURES.find((f) => f.name === fixtureName)!;
  const outDir = join(root, name, 'dist');
  const options = {
    cwd: fixture.dir,
    env: {
      ...buildEnv,
      ...env,
      MERMAID_KIT_OUT: outDir,
      MERMAID_KIT_CACHE: join(root, name, 'cache'),
    },
    maxBuffer: 64 * 1024 * 1024,
  };
  try {
    const { stdout, stderr } = await astroBuild(options);
    return { fixture, outDir, ok: true, log: stdout + stderr };
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    return { fixture, outDir, ok: false, log: stdout + stderr };
  }
}

type Build = Awaited<ReturnType<typeof build>>;
let withoutKit: Build;
let expressiveCodeOff: Build;

beforeAll(async () => {
  // One at a time, as in component-settings.test.ts.
  withoutKit = await build('satteri-shiki', 'without-kit', { MERMAID_KIT_ABSENT: '1' });
  expressiveCodeOff = await build('starlight-satteri', 'ec-off', {
    MERMAID_KIT_STARLIGHT_EC: 'false',
  });
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('<MermaidDiagram> on a site without mermaidKit() in integrations', () => {
  it("fails the build with the kit's own message", () => {
    expect(withoutKit.ok).toBe(false);
    expect(withoutKit.log).toContain('mermaidKit() is missing from integrations');
  });

  it('does not fail on an import nothing can resolve', () => {
    expect(withoutKit.log).not.toMatch(/failed to resolve|could not resolve|expressive-code/i);
  });
});

describe('<MermaidDiagram> on Starlight with expressiveCode: false', () => {
  it('builds, and says the component uses Shiki', () => {
    expect(expressiveCodeOff.ok, expressiveCodeOff.log).toBe(true);
    expect(expressiveCodeOff.log).toContain('Expressive Code is not enabled on this site');
    expect(expressiveCodeOff.log).toContain("sourceView: 'shiki'");
  });

  it.each(COMPONENT_ROUTES)("highlights the %s source with Astro's <Code>", (route) => {
    const component = parse(page(expressiveCodeOff.fixture, 'component', expressiveCodeOff.outDir));
    const source = component.querySelector(
      `#${route} .mermaid-source > pre.astro-code[data-language="mermaid"]`,
    );
    expect(source).not.toBeNull();
    expect(source!.querySelector('span[style]')).not.toBeNull();
    expect(component.querySelector('.expressive-code')).toBeNull();
  });
});
