import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { astroBuild } from './build.js';
import { CONTENT_ROUTES, FIXTURES, page } from './fixtures.js';

/** The fixtures whose other integrations add to the Markdown processor or the highlighter. */
const ORDERED = FIXTURES.filter((fixture) =>
  ['satteri-ec', 'starlight-satteri', 'starlight-unified'].includes(fixture.name),
);
const ORDERS = ['first', 'last'] as const;
type Order = (typeof ORDERS)[number];

/** Every page with a diagram, or that should have none. */
const ROUTES = [...CONTENT_ROUTES, 'component', 'mdx-page'];

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-order-'));
const outDir = (name: string, order: Order) => join(root, name, order);
/** Each build's console output, by fixture name and order. */
const logs = new Map<string, string>();

beforeAll(async () => {
  // Every build side by side, each with its own cache, where the kit keeps its state.
  await Promise.all(
    ORDERED.flatMap((fixture) =>
      ORDERS.map(async (order) => {
        const { stdout, stderr } = await astroBuild({
          cwd: fixture.dir,
          env: {
            ...process.env,
            MERMAID_KIT_ORDER: order,
            MERMAID_KIT_OUT: outDir(fixture.name, order),
            MERMAID_KIT_CACHE: join(root, fixture.name, `${order}-cache`),
          },
          maxBuffer: 64 * 1024 * 1024,
        });
        logs.set(`${fixture.name}:${order}`, stdout + stderr);
      }),
    ),
  );
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe.each(ORDERED)('mermaidKit() first or last on $name', (fixture) => {
  it.each(ROUTES)('builds the same %s page', (route) => {
    const first = page(fixture, route, outDir(fixture.name, 'first'));
    const last = page(fixture, route, outDir(fixture.name, 'last'));
    expect(last).toBe(first);
  });

  if (fixture.validate) {
    it.each(ORDERS)('logs one warning per broken diagram when listed %s', (order) => {
      const warnings = logs
        .get(`${fixture.name}:${order}`)!
        .split('\n')
        .filter((line) => line.includes('invalid mermaid diagram'));
      // The broken content page and the broken MDX page (validation-lines.test.ts).
      expect(warnings).toHaveLength(2);
      expect(warnings.join('\n')).toMatch(/shared\/content\/broken\.md:\d+; left as a code block/);
      expect(warnings.join('\n')).toMatch(/shared\/pages\/broken\.mdx:\d+; left as a code block/);
    });
  }
});
