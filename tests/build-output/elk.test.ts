import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { chromium as playwright } from '@playwright/test';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findChromium } from '../../packages/astro-mermaid-kit/src/feed/chromium.js';
import { FIXTURES, page, pageScripts, parse } from './fixtures.js';

const run = promisify(execFile);

// The ELK layout for a whole site: `mermaidConfig: { layout: 'elk' }`. The kit pins no layout, so
// without it Mermaid uses its own `layered` engine. satteri-ec is built with ELK
// (MERMAID_KIT_LAYOUT=elk) and with SVG feed images, and compared with its own `dist/`, which
// keeps Mermaid's layout. One diagram asking for ELK in its frontmatter is checked in the browser
// tests (tests/e2e/elk.spec.ts).
const fixture = FIXTURES.find((f) => f.name === 'satteri-ec')!;
const POST = 'blog/first-post';

const chromium = await findChromium();
const NEEDS_CHROMIUM = chromium
  ? ''
  : ' (skipped: Playwright Chromium is not installed; run pnpm exec playwright install chromium)';

/** This process's environment without the variables Vitest sets for Vite (see feed.test.ts). */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-elk-'));
const elkDist = join(root, 'dist');
const layeredDist = join(fixture.dir, 'dist');

beforeAll(async () => {
  await run('pnpm', ['exec', 'astro', 'build', '--force'], {
    cwd: fixture.dir,
    env: {
      ...buildEnv,
      MERMAID_KIT_LAYOUT: 'elk',
      MERMAID_KIT_FEED_FORMAT: 'svg',
      MERMAID_KIT_OUT: elkDist,
      MERMAID_KIT_CACHE: join(root, 'cache'),
    },
    maxBuffer: 64 * 1024 * 1024,
  });
}, 240_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

interface Drawing {
  /** The path of every file the page asked for. */
  requests: string[];
  errors: string[];
  /** The first node's fill and stroke, as computed. */
  fill: string;
  stroke: string;
  /** Each edge's path data, in document order. */
  edges: string[];
}

/** Opens a route of a built site in Chromium, served from `dist`, and reads its first diagram. */
async function draw(dist: string, route: string): Promise<Drawing> {
  const browser = await playwright.launch();
  try {
    const context = await browser.newContext({
      colorScheme: 'light',
      viewport: { width: 1280, height: 900 },
    });
    const tab = await context.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    tab.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    tab.on('pageerror', (error) => errors.push(error.message));
    await tab.route('**/*', (handler) => {
      const { pathname } = new URL(handler.request().url());
      requests.push(pathname);
      let file = join(dist, decodeURIComponent(pathname));
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) return handler.fulfill({ status: 404, body: '' });
      return handler.fulfill({
        status: 200,
        contentType: TYPES[extname(file)] ?? 'application/octet-stream',
        body: readFileSync(file),
      });
    });
    await tab.goto(`http://site.test/${route}/`);
    await tab.locator('pre.mermaid > svg').first().waitFor({ state: 'visible', timeout: 30_000 });
    const drawn = await tab.evaluate(() => {
      const svg = document.querySelector('pre.mermaid > svg')!;
      const node = svg.querySelector('.node rect')!;
      const style = getComputedStyle(node);
      return {
        fill: style.fill,
        stroke: style.stroke,
        edges: [...svg.querySelectorAll('.flowchart-link > path:not(.marker)')].map((path) =>
          path.getAttribute('d')!,
        ),
      };
    });
    return { requests, errors, ...drawn };
  } finally {
    await browser.close();
  }
}

const asked = (drawing: Drawing, chunk: RegExp) =>
  drawing.requests.filter((path) => chunk.test(path)).length;
// The chunk that carries elkjs: `adapter.js` of @mermaid-js/layout-elk, which the package loads
// only when a diagram is laid out with ELK.
const ELK_CHUNK = /\/_astro\/adapter[-.][^/]*\.js$/;

/** The feed image of the first post, the same diagram as its page. */
function feedImage(dist: string): string {
  const xml = new JSDOM(readFileSync(join(dist, 'rss.xml'), 'utf8'), { contentType: 'text/xml' });
  const items = [...xml.window.document.getElementsByTagName('item')];
  const first = items.find((item) => item.textContent?.includes('First post'))!;
  const html = parse(first.getElementsByTagName('content:encoded')[0]!.textContent ?? '');
  const src = html.querySelector('img')!.getAttribute('src')!;
  return readFileSync(join(dist, new URL(src).pathname), 'utf8');
}

describe('the ELK layout for a whole site, through mermaidConfig', () => {
  it('reaches the runtime config in both modes; without it the config names no layout', () => {
    const config = (dist: string) => pageScripts(dist, parse(page(fixture, POST, dist))).join('\n');
    // The bundler writes the config as an object literal, in whichever quotes it picks.
    const layout = (name: string) => new RegExp(`layout["']?:["'\`]${name}["'\`]`, 'g');
    expect(config(elkDist).match(layout('elk'))).toHaveLength(2);
    expect(config(layeredDist)).not.toMatch(layout('[a-z.]+'));
    // The kit's pinned settings stay.
    for (const dist of [elkDist, layeredDist]) {
      expect(config(dist).match(/theme["']?:["'`]base["'`]/g)).toHaveLength(2);
    }
  });

  it(`draws with ELK, in the palette's colours${NEEDS_CHROMIUM}`, async (context) => {
    if (!chromium) return context.skip();
    const elk = await draw(elkDist, POST);
    const layered = await draw(layeredDist, POST);

    expect(elk.errors).toEqual([]);
    expect(layered.errors).toEqual([]);
    expect(asked(elk, ELK_CHUNK)).toBeGreaterThan(0);
    // A site that does not ask for ELK never downloads it.
    expect(asked(layered, ELK_CHUNK)).toBe(0);

    // The same diagram in the same colours. Its edges are not compared: ELK and Mermaid 13's own
    // layout, both layered, draw this three-node chain alike. The chunk above is the proof that
    // ELK drew it, as Mermaid loads it only for a diagram it lays out with ELK.
    expect(elk.edges).toHaveLength(layered.edges.length);
    expect(elk.edges.length).toBeGreaterThan(0);
    expect({ fill: elk.fill, stroke: elk.stroke }).toEqual({
      fill: layered.fill,
      stroke: layered.stroke,
    });
  }, 120_000);

  it(`draws the feed image with ELK too, as the page draws it${NEEDS_CHROMIUM}`, async (context) => {
    if (!chromium) return context.skip();
    const svg = new JSDOM(feedImage(elkDist), { contentType: 'image/svg+xml' }).window.document;
    const edges = [...svg.querySelectorAll('.flowchart-link > path:not(.marker)')].map((path) =>
      path.getAttribute('d'),
    );
    const onPage = await draw(elkDist, POST);
    expect(edges.length).toBeGreaterThan(0);
    expect(edges).toEqual(onPage.edges);
  }, 120_000);
});
