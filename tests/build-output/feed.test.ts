import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findChromium } from '../../packages/mermaid-kit/src/feed/chromium.js';
import { KIT_ICON_COLOUR, KITREMOTE_ICON_COLOUR } from '../../fixtures/shared/icon-packs.js';
import { astroBuild } from './build.js';
import { FIXTURES, parse } from './fixtures.js';

// Only satteri-ec has a blog and a feed: three posts, two of which share one diagram.
const fixture = FIXTURES.find((f) => f.name === 'satteri-ec')!;
const POSTS = 3;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WARNING = 'Playwright Chromium was not found';

/** Image tests need Playwright's Chromium on this machine; without it they are skipped. */
const chromium = await findChromium();
const NEEDS_CHROMIUM = chromium
  ? ''
  : ' (skipped: Playwright Chromium is not installed; run pnpm exec playwright install chromium)';

/** The builds besides the fixture's own `dist/`, each with the env switches it sets. */
const VARIANTS = {
  again: {},
  source: { MERMAID_KIT_FEED_MODE: 'source' },
  base: { MERMAID_KIT_BASE: '/docs/' },
  noPlaywright: { MERMAID_KIT_NO_PLAYWRIGHT: '1' },
  svg: { MERMAID_KIT_FEED_FORMAT: 'svg' },
  required: { MERMAID_KIT_FEED_UNAVAILABLE: 'error' },
  notRequired: { MERMAID_KIT_NO_PLAYWRIGHT: '1', MERMAID_KIT_FEED_UNAVAILABLE: 'source' },
} satisfies Record<string, Record<string, string>>;
type Variant = keyof typeof VARIANTS;
const WITHOUT_CHROMIUM: Variant[] = ['source', 'noPlaywright', 'notRequired'];

/** A build that has to fail: images required, and no Playwright to draw them. */
const REQUIRED_WITHOUT_PLAYWRIGHT = {
  MERMAID_KIT_NO_PLAYWRIGHT: '1',
  MERMAID_KIT_FEED_UNAVAILABLE: 'error',
};
const UNAVAILABLE =
  "astro-mermaid-kit: feed images need Playwright's Chromium, and feed.onUnavailable is " +
  "'error'. Install it: pnpm exec playwright install chromium";

/**
 * This process's environment without the variables Vitest sets for Vite. A build started from
 * here would otherwise read them: `BASE_URL=/` would hide the fixture's `base`.
 */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-feed-'));
const outDir = (variant: Variant) => join(root, variant, 'dist');
/** Each build's console output. */
const logs = new Map<Variant, string>();
/** How the build that has to fail ended. */
let failed: { code: unknown; output: string } | undefined;
const failedOut = join(root, 'failed', 'dist');

beforeAll(async () => {
  const variants = (Object.keys(VARIANTS) as Variant[]).filter(
    (variant) => chromium || WITHOUT_CHROMIUM.includes(variant),
  );
  // Every build side by side, each with its own cache, where the kit keeps its state and feed
  // manifest.
  const fail = async () => {
    try {
      await astroBuild({
        cwd: fixture.dir,
        env: {
          ...buildEnv,
          ...REQUIRED_WITHOUT_PLAYWRIGHT,
          MERMAID_KIT_OUT: failedOut,
          MERMAID_KIT_CACHE: join(root, 'failed', 'cache'),
        },
        maxBuffer: 64 * 1024 * 1024,
      });
    } catch (error) {
      const { code, stdout, stderr } = error as {
        code?: unknown;
        stdout?: string;
        stderr?: string;
      };
      failed = { code, output: `${stdout ?? ''}${stderr ?? ''}` };
    }
  };
  await Promise.all([
    ...variants.map(async (variant) => {
      const { stdout, stderr } = await astroBuild({
        cwd: fixture.dir,
        env: {
          ...buildEnv,
          ...VARIANTS[variant],
          MERMAID_KIT_OUT: outDir(variant),
          MERMAID_KIT_CACHE: join(root, variant, 'cache'),
        },
        maxBuffer: 64 * 1024 * 1024,
      });
      logs.set(variant, stdout + stderr);
    }),
    fail(),
  ]);
}, 480_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Each feed item's HTML content, parsed. */
function feedItems(dist: string): Document[] {
  const xml = new JSDOM(readFileSync(join(dist, 'rss.xml'), 'utf8'), { contentType: 'text/xml' });
  return [...xml.window.document.getElementsByTagName('content:encoded')].map((node) =>
    parse(node.textContent ?? ''),
  );
}

/** The third post's diagram is the one drawn with icons from both packs. */
const iconImage = (dist: string) => {
  const items = feedItems(dist);
  const src = items[2]!.querySelector('img')!.src;
  return join(dist, new URL(src).pathname.replace(/^\/docs\//, '/'));
};

/** How many pixels of each icon colour a PNG has, counted in Chromium. */
async function iconPixels(file: string): Promise<{ inline: number; url: number }> {
  const browser = await chromium!.launch();
  try {
    const page = await (
      await browser.newContext({
        colorScheme: 'light',
        deviceScaleFactor: 1,
        viewport: { width: 800, height: 600 },
      })
    ).newPage();
    await page.goto('about:blank');
    const data = `data:image/png;base64,${readFileSync(file).toString('base64')}`;
    return await page.evaluate(
      async ([src, colours]) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const context = canvas.getContext('2d')!;
        context.drawImage(img, 0, 0);
        const { data: px } = context.getImageData(0, 0, canvas.width, canvas.height);
        const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        const [a, b] = colours.map(rgb);
        const near = (i: number, c: number[]) =>
          Math.abs(px[i]! - c[0]!) < 8 &&
          Math.abs(px[i + 1]! - c[1]!) < 8 &&
          Math.abs(px[i + 2]! - c[2]!) < 8;
        let inline = 0;
        let url = 0;
        for (let i = 0; i < px.length; i += 4) {
          if (near(i, a!)) inline++;
          if (near(i, b!)) url++;
        }
        return { inline, url };
      },
      [data, [KIT_ICON_COLOUR, KITREMOTE_ICON_COLOUR]] as const,
    );
  } finally {
    await browser.close();
  }
}

const images = (items: Document[]) =>
  items.flatMap((doc) => [...doc.querySelectorAll('img')].map((img) => img.src));

const imageFiles = (dist: string) => readdirSync(join(dist, '_mermaid')).sort();

describe(`feed images on satteri-ec${NEEDS_CHROMIUM}`, () => {
  const dist = join(fixture.dir, 'dist');

  it.skipIf(!chromium)('links each post to an image that exists, with no diagram left', () => {
    const items = feedItems(dist);
    expect(items).toHaveLength(POSTS);
    for (const item of items) {
      expect(item.querySelector('pre.mermaid')).toBeNull();
      expect(item.querySelector('a > img')).not.toBeNull();
    }
    for (const src of images(items)) {
      const { pathname } = new URL(src);
      expect(pathname).toMatch(/^\/_mermaid\/[0-9a-f]{16}\.png$/);
      expect(existsSync(join(dist, pathname))).toBe(true);
    }
    expect(readFileSync(join(dist, 'rss.xml'), 'utf8')).not.toContain('pre class="mermaid"');
  });

  it.skipIf(!chromium)('leaves a fence with code a code block, with no image of it', () => {
    const item = feedItems(dist).find((item) => item.body.textContent!.includes('AsCode'))!;
    // The post's diagram, and nothing for the fence left as code.
    expect(item.querySelectorAll('img')).toHaveLength(1);
    const blocks = [...item.querySelectorAll('pre')];
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.getAttribute('data-language')).toBe('mermaid');
    expect(blocks[0]!.textContent).toContain('Shown --> AsCode');
  });

  it.skipIf(!chromium)('writes one PNG per distinct diagram', () => {
    const files = imageFiles(dist);
    expect(files).toHaveLength(2);
    for (const file of files) {
      expect(file).toMatch(/\.png$/);
      const bytes = readFileSync(join(dist, '_mermaid', file));
      expect(bytes.length).toBeGreaterThan(1024);
      expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
      // Cropped to the diagram: the page's full width would be 2528 px at scale 2.
      expect(bytes.readUInt32BE(16)).toBeLessThan(2000);
    }
  });

  it.skipIf(!chromium)(
    'draws the icons from both packs, inline and by URL, into the image',
    async () => {
      for (const dist of [join(fixture.dir, 'dist'), outDir('base')]) {
        const { inline, url } = await iconPixels(iconImage(dist));
        // Each icon is about 80 px square at scale 2; a placeholder would have none of either.
        expect(inline).toBeGreaterThan(1000);
        expect(url).toBeGreaterThan(1000);
      }
    },
    30_000,
  );

  it.skipIf(!chromium)('names the images the same way in every build', () => {
    expect(imageFiles(outDir('again'))).toEqual(imageFiles(dist));
    expect(images(feedItems(outDir('again')))).toEqual(images(feedItems(dist)));
    // Astro empties the output folder first, so a second build draws the images again.
    expect(logs.get('again')).toContain('feed images: 2 rendered, 0 reused');
  });

  it.skipIf(!chromium)('serves images under the base, from the root of the output', () => {
    const dist = outDir('base');
    const srcs = images(feedItems(dist));
    expect(srcs).toHaveLength(POSTS);
    for (const src of srcs) {
      const { pathname } = new URL(src);
      expect(pathname).toMatch(/^\/docs\/_mermaid\/[0-9a-f]{16}\.png$/);
      expect(statSync(join(dist, pathname.slice('/docs'.length))).size).toBeGreaterThan(1024);
    }
  });

  it.skipIf(!chromium)('feedImagePath gives the paths the feed links to', () => {
    for (const dist of [join(fixture.dir, 'dist'), outDir('base'), outDir('svg')]) {
      const fromFeed = [...new Set(images(feedItems(dist)).map((src) => new URL(src).pathname))];
      const fromHelper = JSON.parse(readFileSync(join(dist, 'feed-image-paths.json'), 'utf8'));
      expect(fromHelper).toEqual(fromFeed.sort());
    }
  });

  it.skipIf(!chromium)(
    'the README redirects example writes _redirects to images that exist',
    () => {
      // fixtures/satteri-ec/src/pages/[file].ts, from src/published-diagrams.json.
      for (const [dist, base] of [
        [join(fixture.dir, 'dist'), '/'],
        [outDir('base'), '/docs/'],
      ] as const) {
        const lines = readFileSync(join(dist, '_redirects'), 'utf8').trim().split('\n');
        expect(lines).toHaveLength(1);
        const [from, to, status] = lines[0]!.split(' ');
        expect(from).toBe('/blog/first-post/diagrams/0123456789abcdef.png');
        expect(status).toBe('301');
        expect(to).toMatch(new RegExp(`^${base}_mermaid/[0-9a-f]{16}\\.png$`));
        expect(existsSync(join(dist, to!.slice(base.length)))).toBe(true);
      }
    },
  );

  it.skipIf(!chromium)('writes SVG files when the format is svg', () => {
    const dist = outDir('svg');
    const files = imageFiles(dist);
    expect(files).toHaveLength(2);
    for (const file of files) {
      expect(file).toMatch(/\.svg$/);
      const svg = readFileSync(join(dist, '_mermaid', file), 'utf8');
      expect(svg).toMatch(/^<svg/);
      // A size of its own, in px, so it shows at that size as an <img>.
      const root = new JSDOM(svg, { contentType: 'image/svg+xml' }).window.document.documentElement;
      expect(root.getAttribute('width')).toMatch(/^\d+$/);
      expect(root.getAttribute('height')).toMatch(/^\d+$/);
      expect(root.getAttribute('viewBox')).toBeTruthy();
    }
    for (const src of images(feedItems(dist))) expect(src).toMatch(/\.svg$/);
    const icons = readFileSync(iconImage(dist), 'utf8');
    expect(icons).toContain(`fill="${KIT_ICON_COLOUR}"`);
    expect(icons).toContain(`fill="${KITREMOTE_ICON_COLOUR}"`);
  });

  it.skipIf(!chromium)(
    'fails the build when an icon pack does not load',
    async () => {
      const failure = await astroBuild({
        cwd: fixture.dir,
        env: {
          ...buildEnv,
          MERMAID_KIT_BROKEN_ICON_PACK: '1',
          MERMAID_KIT_OUT: join(root, 'broken-pack', 'dist'),
          MERMAID_KIT_CACHE: join(root, 'broken-pack', 'cache'),
        },
        maxBuffer: 64 * 1024 * 1024,
      }).then(
        () => undefined,
        (error: { stdout: string; stderr: string }) => error.stdout + error.stderr,
      );
      expect(failure).toBeDefined();
      expect(failure).toMatch(
        /errors on \/blog\/third-post\/ while drawing feed images:\n\[astro-mermaid-kit\] Icon pack "kitremote" failed to load from \/icons\/missing\.json/,
      );
    },
    120_000,
  );

  it.skipIf(!chromium)("onUnavailable: 'error' with Chromium: the same images, same names", () => {
    expect(imageFiles(outDir('required'))).toEqual(imageFiles(dist));
    expect(images(feedItems(outDir('required')))).toEqual(images(feedItems(dist)));
    expect(logs.get('required')).not.toContain(WARNING);
  });
});

describe('feeds without images on satteri-ec', () => {
  it('source mode: the feed has the diagram source and no images are drawn', () => {
    const dist = outDir('source');
    const items = feedItems(dist);
    expect(items).toHaveLength(POSTS);
    for (const item of items) {
      expect(item.querySelector('pre > code.language-mermaid')).not.toBeNull();
      expect(item.querySelector('img')).toBeNull();
    }
    expect(existsSync(join(dist, '_mermaid'))).toBe(false);
  });

  it('without Playwright: the build succeeds with one warning and the feed has source', () => {
    const dist = outDir('noPlaywright');
    const warnings = logs
      .get('noPlaywright')!
      .split('\n')
      .filter((line) => line.includes(WARNING));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('pnpm exec playwright install chromium');
    // On a line of its own, not on the end of Astro's line for the route being rendered.
    expect(warnings[0]).toMatch(/^\[astro-mermaid-kit\] /);
    for (const item of feedItems(dist)) {
      expect(item.querySelector('pre > code.language-mermaid')).not.toBeNull();
      expect(item.querySelector('img')).toBeNull();
    }
    expect(existsSync(join(dist, '_mermaid'))).toBe(false);
  });

  it("onUnavailable: 'source' without Playwright: the same as the default", () => {
    const dist = outDir('notRequired');
    const warnings = logs
      .get('notRequired')!
      .split('\n')
      .filter((line) => line.includes(WARNING));
    expect(warnings).toHaveLength(1);
    const items = feedItems(dist);
    expect(items).toHaveLength(POSTS);
    for (const item of items) {
      expect(item.querySelector('pre > code.language-mermaid')).not.toBeNull();
      expect(item.querySelector('img')).toBeNull();
    }
    expect(existsSync(join(dist, '_mermaid'))).toBe(false);
  });

  it("onUnavailable: 'error' without Playwright: the build fails and says how to fix it", () => {
    expect(failed, 'the build succeeded').toBeDefined();
    expect(failed!.code).not.toBe(0);
    expect(failed!.output).toContain(UNAVAILABLE);
    // An error, not the fallback: no warning, and no feed with source in it.
    expect(failed!.output).not.toContain(WARNING);
    expect(existsSync(join(failedOut, 'rss.xml'))).toBe(false);
  });
});
