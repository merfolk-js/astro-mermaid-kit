import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findChromium } from '../../packages/mermaid-kit/src/feed/chromium.js';
import { ELEVENTY, page, pageScripts, parse } from './fixtures.js';

const DIST = join(ELEVENTY.dir, 'dist');
const POSTS = { login: 1, requests: 2 };
const DIAGRAMS = 3;

/** Image tests need Playwright's Chromium on this machine; without it they are skipped. */
const chromium = await findChromium();
const NEEDS_CHROMIUM = chromium
  ? ''
  : ' (skipped: Playwright Chromium is not installed; run pnpm exec playwright install chromium)';

/** The bodies of the post's `mermaid` fences, as written. */
const sourcesOf = (post: string) =>
  [
    ...readFileSync(join(ELEVENTY.dir, 'src/posts', `${post}.md`), 'utf8').matchAll(
      /```mermaid.*\n([^]*?)\n```/g,
    ),
  ].map((match) => match[1]!);

const root = mkdtempSync(join(tmpdir(), 'eleventy-mermaid-kit-build-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Builds the site again. Any number of builds can run at once: each keeps its own state. */
function build(name: string, env: Record<string, string> = {}, args: string[] = []) {
  const outDir = join(root, name);
  return new Promise<{ outDir: string; code: unknown; output: string }>((resolve) => {
    execFile(
      'pnpm',
      ['exec', 'eleventy', ...args],
      { cwd: ELEVENTY.dir, env: { ...process.env, ...env, MERMAID_KIT_OUT: outDir } },
      (error, stdout, stderr) =>
        resolve({ outDir, code: error?.code ?? 0, output: stdout + stderr }),
    );
  });
}

/** The HTML content of each entry in the feed, parsed. */
function feedEntries(outDir: string): Document[] {
  const xml = new JSDOM(readFileSync(join(outDir, 'feed.xml'), 'utf8'), {
    contentType: 'text/xml',
  });
  return [...xml.window.document.getElementsByTagName('content')].map((node) =>
    parse(node.textContent ?? ''),
  );
}

const images = (outDir: string) =>
  feedEntries(outDir).flatMap((doc) => [...doc.querySelectorAll('img')].map((img) => img.src));

/** What a page's tags for the kit's assets point at. */
function assetUrls(doc: Document) {
  return {
    styles: [...doc.querySelectorAll('head > link[rel="stylesheet"]')].map((el) =>
      el.getAttribute('href'),
    ),
    scripts: [...doc.querySelectorAll('head > script[type="module"]')].map((el) =>
      el.getAttribute('src'),
    ),
  };
}
const ASSETS = { styles: ['/_mermaid-kit/styles.css'], scripts: ['/_mermaid-kit/main.js'] };

describe('the Eleventy site', () => {
  it.each(Object.entries(POSTS))('has %s with its full figures (%i)', (post, count) => {
    const doc = parse(page(ELEVENTY, `posts/${post}`));
    const sources = sourcesOf(post);
    expect(sources).toHaveLength(count);
    const pres = [...doc.querySelectorAll('div.mermaid-figure > pre.mermaid')];
    expect(pres.map((pre) => pre.getAttribute('data-diagram'))).toEqual(sources);
    expect(pres.map((pre) => pre.textContent)).toEqual(sources);
    for (const [i, pre] of pres.entries()) {
      const figure = pre.parentElement!;
      expect(figure.querySelector(':scope > button.mermaid-enlarge')).not.toBeNull();
      const view = figure.querySelector(':scope > div.mermaid-source')!;
      expect(view.hasAttribute('hidden')).toBe(true);
      expect(view.textContent).toBe(sources[i]);
      // Highlighted by the site's own highlighter, Eleventy's Prism plugin.
      expect(view.querySelector('pre.language-mermaid .token')).not.toBeNull();
      expect(figure.nextElementSibling!.matches('p.mermaid-caption')).toBe(true);
    }
  });

  it('loads the assets on a page with a diagram and not on one without', () => {
    expect(assetUrls(parse(page(ELEVENTY, 'posts/login')))).toEqual(ASSETS);
    for (const route of ['.', 'posts/no-diagram']) {
      expect(page(ELEVENTY, route)).not.toContain('_mermaid-kit');
    }
  });

  it('leaves a mermaid fence with code a code block, on a page that then has no diagram', () => {
    const doc = parse(page(ELEVENTY, 'posts/no-diagram'));
    expect(sourcesOf('no-diagram')).toEqual(['flowchart LR\n  Shown --> AsCode']);
    expect(doc.querySelector('.mermaid-figure, pre.mermaid, .mermaid-caption')).toBeNull();
    const block = doc.querySelector('pre.language-mermaid')!;
    expect(block.textContent).toBe('flowchart LR\n  Shown --> AsCode');
    // Highlighted by Eleventy's Prism plugin, like any other fence.
    expect(block.querySelector('.token')).not.toBeNull();
    // Not a diagram in the feed either.
    const entry = feedEntries(DIST).find((entry) => entry.body.textContent!.includes('AsCode'))!;
    expect(entry.querySelector('img, pre.mermaid')).toBeNull();
    expect(entry.querySelector('pre.language-mermaid')).not.toBeNull();
  });

  it('has the assets, and does not load Mermaid with the page', () => {
    const css = readFileSync(join(DIST, ASSETS.styles[0]!), 'utf8');
    expect(css).toContain('.mermaid-enlarge');
    expect(css).toMatch(/:root\{--mermaid-page:/);
    expect(css).toMatch(/html\.dark\{--mermaid-page:/);

    const loaded = pageScripts(DIST, parse(page(ELEVENTY, 'posts/login'))).join('');
    // Guards the check: the kit's runtime is in there.
    expect(loaded).toContain('data-diagram');
    expect(loaded.length).toBeLessThan(50_000);
  });

  it('with inject: false, has the tags on the pages whose layout has the shortcode', () => {
    const outDir = join(ELEVENTY.dir, ELEVENTY.injectOffDir);
    // Every page here, with a diagram or not, uses the layout.
    for (const route of ['posts/login', 'posts/no-diagram']) {
      expect(assetUrls(parse(page(ELEVENTY, route, outDir)))).toEqual(ASSETS);
    }
    expect(existsSync(join(outDir, ASSETS.scripts[0]!))).toBe(true);
  });
});

describe(`the Eleventy feed's images${NEEDS_CHROMIUM}`, () => {
  it.skipIf(!chromium)('has an absolute image for each diagram, and each image exists', () => {
    const srcs = images(DIST);
    expect(srcs).toHaveLength(DIAGRAMS);
    expect(new Set(srcs).size).toBe(DIAGRAMS);
    for (const src of srcs) {
      expect(src).toMatch(/^https:\/\/example\.test\/_mermaid\/[0-9a-f]{16}\.png$/);
      const png = readFileSync(join(DIST, new URL(src).pathname));
      expect(png.length).toBeGreaterThan(1024);
      expect(png.toString('latin1', 1, 4)).toBe('PNG');
    }
    expect(readFileSync(join(DIST, 'feed.xml'), 'utf8')).not.toContain('mermaid-figure');
  });

  // The images are drawn from the pages served under the prefix, so this also shows that the
  // assets load there.
  it.skipIf(!chromium)(
    'draws them under a pathPrefix',
    async () => {
      const { outDir, code, output } = await build('prefix', {}, ['--pathprefix=/docs/']);
      expect(code, output).toBe(0);
      expect(assetUrls(parse(page(ELEVENTY, 'posts/login', outDir)))).toEqual({
        styles: ['/docs/_mermaid-kit/styles.css'],
        scripts: ['/docs/_mermaid-kit/main.js'],
      });
      const srcs = images(outDir);
      expect(srcs).toHaveLength(DIAGRAMS);
      for (const src of srcs) {
        expect(src).toMatch(/^https:\/\/example\.test\/docs\/_mermaid\/[0-9a-f]{16}\.png$/);
        expect(existsSync(join(outDir, new URL(src).pathname.slice('/docs'.length)))).toBe(true);
      }
    },
    60_000,
  );
});

describe(`an output folder kept between Eleventy builds${NEEDS_CHROMIUM}`, () => {
  it.skipIf(!chromium)(
    "gets every image drawn again, and keeps the site's own files",
    async () => {
      const first = await build('kept');
      expect(first.code, first.output).toBe(0);
      const dir = join(first.outDir, '_mermaid');
      const names = readdirSync(dir).sort();
      expect(names).toHaveLength(DIAGRAMS);

      // As an earlier version of Mermaid drew it, and an image nothing links to any more.
      for (const name of [...names, '0123456789abcdef.png']) {
        writeFileSync(join(dir, name), 'stale');
      }
      writeFileSync(join(dir, 'notes.txt'), 'mine');
      const second = await build('kept');
      expect(second.code, second.output).toBe(0);
      expect(readdirSync(dir).sort()).toEqual([...names, 'notes.txt'].sort());
      for (const name of names) {
        expect(readFileSync(join(dir, name)).toString('latin1', 1, 4)).toBe('PNG');
      }

      // An incremental build may leave the feed alone, which still links to them.
      const incremental = await build('kept', {}, ['--incremental']);
      expect(incremental.code, incremental.output).toBe(0);
      expect(incremental.output).toContain('0 rendered, 3 reused');
    },
    60_000,
  );
});

describe('an Eleventy config in CommonJS', () => {
  it('gets the plugin from require()', async () => {
    const { outDir, code, output } = await build(
      'commonjs',
      { ASTRO_MERMAID_KIT_NO_PLAYWRIGHT: '1' },
      ['--config=commonjs.config.cjs'],
    );
    expect(code, output).toBe(0);
    expect(assetUrls(parse(page(ELEVENTY, 'posts/login', outDir)))).toEqual(ASSETS);
  }, 60_000);
});

describe('the Eleventy feed without Playwright', () => {
  const NO_PLAYWRIGHT = { ASTRO_MERMAID_KIT_NO_PLAYWRIGHT: '1' };
  const MISSING = 'pnpm exec playwright install chromium';
  let fallback: Awaited<ReturnType<typeof build>>;
  let required: Awaited<ReturnType<typeof build>>;
  beforeAll(async () => {
    [fallback, required] = await Promise.all([
      build('fallback', NO_PLAYWRIGHT),
      build('required', { ...NO_PLAYWRIGHT, MERMAID_KIT_FEED_UNAVAILABLE: 'error' }),
    ]);
  }, 60_000);

  it('has the source, and the build says how to get images', () => {
    expect(fallback.code, fallback.output).toBe(0);
    expect(fallback.output.split(MISSING)).toHaveLength(2);
    const all = feedEntries(fallback.outDir).flatMap((doc) => [
      ...doc.querySelectorAll('code.language-mermaid'),
    ]);
    // A block from the site's highlighter, a `pre.language-mermaid`, is a fence that was never a
    // figure. The feed has one: the fence left as code in the post without a diagram. A diagram
    // that reached the feed that way would be a second.
    const highlighted = all.filter((code) => code.parentElement!.matches('pre.language-mermaid'));
    expect(highlighted.map((code) => code.textContent.trimEnd())).toEqual(sourcesOf('no-diagram'));
    // The others are the feed's own source blocks, one for each diagram.
    const blocks = all.filter((code) => !highlighted.includes(code));
    expect(blocks.map((code) => code.textContent)).toEqual(
      Object.keys(POSTS).flatMap((post) => sourcesOf(post)),
    );
    expect(existsSync(join(fallback.outDir, '_mermaid'))).toBe(false);
  });

  it("fails the build with onUnavailable: 'error'", () => {
    expect(required.code).toBe(1);
    expect(required.output).toContain(MISSING);
  });
});
