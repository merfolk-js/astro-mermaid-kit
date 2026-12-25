// Draws the diagrams the feed links to, after the build. Ported from the blog's
// render-diagram-images script: serve the build output, open each page the feed helper named in
// headless Chromium, let the site's own runtime draw the diagrams in light mode, and save each
// one where the feed points.
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON_PACK_ERROR } from '../icon-packs.js';
import { readManifest, readState } from '../state.js';
import type { FeedImageEntry } from '../state.js';
import { findChromium } from './chromium.js';
import { normaliseBase } from './image-path.js';
import type { FeedBrowser, FeedPage } from './chromium.js';

/** What the renderer reports with. Astro's integration logger is one, and so is `console`. */
export interface FeedLogger {
  info(message: string): void;
  warn(message: string): void;
}

const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * The file a URL path names in `dist`: the file itself, `index.html` in a folder, or
 * `<path>.html` as a site built with `build.format: 'file'` writes its pages. Undefined
 * when there is none.
 */
function fileFor(dist: string, relative: string): string | undefined {
  const file = join(dist, relative);
  if (existsSync(file)) {
    if (!statSync(file).isDirectory()) return file;
    const index = join(file, 'index.html');
    if (existsSync(index)) return index;
  }
  const trimmed = file.replace(/[\\/]+$/, '');
  // The site's root has no `<path>.html`: `dist.html` would be outside the build output.
  if (trimmed === dist) return undefined;
  const page = `${trimmed}.html`;
  return existsSync(page) && statSync(page).isFile() ? page : undefined;
}

/**
 * Serves `dist` the way the live site does: under the site's base, with `index.html` for
 * folder URLs and `<path>.html` for pages built as files. Astro writes files to the root of
 * `dist` while their URLs carry the base.
 */
async function serve(dist: string, base: string): Promise<{ server: Server; origin: string }> {
  const server = createServer((request, response) => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      return void response.writeHead(400).end();
    }
    if (!pathname.startsWith(base)) return void response.writeHead(404).end();
    const relative = pathname.slice(base.length);
    const target = join(dist, relative);
    if (target !== dist && !target.startsWith(dist + sep)) {
      return void response.writeHead(403).end();
    }
    const file = fileFor(dist, relative);
    if (file === undefined) return void response.writeHead(404).end();
    const stream = createReadStream(file);
    stream.on('open', () => {
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      });
      stream.pipe(response);
    });
    stream.on('error', () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(500).end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return { server, origin: `http://127.0.0.1:${port}` };
}

/** Stops the server and drops any connection a browser kept open. */
function stop(server: Server): void {
  server.closeAllConnections();
  server.close();
}

/** The pages to open, each with the images it still needs, in manifest order. */
function pendingByPage(entries: FeedImageEntry[], dist: string) {
  const pages = new Map<string, FeedImageEntry[]>();
  const seen = new Set<string>();
  let reused = 0;
  for (const entry of entries) {
    // The same diagram on two pages is one file: draw it once.
    if (seen.has(entry.path)) continue;
    seen.add(entry.path);
    if (existsSync(join(dist, entry.path))) {
      reused++;
      continue;
    }
    const pathname = new URL(entry.page).pathname;
    let page = pages.get(pathname);
    if (!page) pages.set(pathname, (page = []));
    // A list, not a map by source: the same diagram can be wanted in two formats.
    page.push(entry);
  }
  return { pages, reused };
}

/** Draws the page's wanted diagrams to their files. Returns how many it wrote. */
async function renderPage(
  page: FeedPage,
  url: string,
  pathname: string,
  wanted: FeedImageEntry[],
  dist: string,
  darkSelector: string,
): Promise<number> {
  const response = await page.goto(url);
  if (response && !response.ok()) {
    throw new Error(
      `astro-mermaid-kit: the feed links ${pathname} to diagram images, but the build output ` +
        `answered ${response.status()} for it. Is the feed's url under the site's base?`,
    );
  }
  const dark = await page.evaluate(
    (selector) => document.documentElement.matches(selector),
    darkSelector,
  );
  if (dark) {
    throw new Error(
      `astro-mermaid-kit: ${pathname} opened in dark mode (it matches "${darkSelector}"), ` +
        'so its feed images would not be light',
    );
  }
  const diagrams = page.locator('pre.mermaid');
  const total = await diagrams.count();
  const done = new Set<string>();
  for (let i = 0; i < total; i++) {
    const diagram = diagrams.nth(i);
    const source = await diagram.getAttribute('data-diagram');
    const entries = wanted.filter((entry) => entry.source === source && !done.has(entry.path));
    if (!entries.length) continue;
    await diagram.locator(':scope > svg').waitFor({ state: 'visible', timeout: 15_000 });
    // A screenshot only shows the diagram's box, so a diagram wider or taller than its box
    // would be cut off in the image. Fail the build instead of shipping half a diagram.
    const fit = await diagram.evaluate((pre) => {
      const box = pre.getBoundingClientRect();
      const svg = pre.querySelector(':scope > svg')?.getBoundingClientRect();
      return {
        overflows: pre.scrollWidth > pre.clientWidth || pre.scrollHeight > pre.clientHeight,
        outside:
          !svg ||
          svg.left < box.left - 1 ||
          svg.right > box.right + 1 ||
          svg.top < box.top - 1 ||
          svg.bottom > box.bottom + 1,
      };
    });
    if (fit.overflows || fit.outside) {
      throw new Error(
        `astro-mermaid-kit: diagram ${i + 1} on ${pathname} doesn't fit its box, so its feed ` +
          'image would be cut off',
      );
    }
    for (const entry of entries) {
      const file = join(dist, entry.path);
      mkdirSync(dirname(file), { recursive: true });
      const svg = diagram.locator(':scope > svg');
      if (extname(file) === '.svg') {
        // Sized in px from the drawn diagram, in place of Mermaid's `width="100%"`, so the file
        // has a size of its own when a reader shows it as an image.
        const markup = await svg.evaluate((element) => {
          const { width, height } = element.getBoundingClientRect();
          const copy = element.cloneNode(true) as Element;
          copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          copy.setAttribute('width', String(Math.ceil(width)));
          copy.setAttribute('height', String(Math.ceil(height)));
          return new XMLSerializer().serializeToString(copy);
        });
        writeFileSync(file, markup);
      } else {
        // The drawn diagram and 16 px of the page around it, not the whole width of its box.
        // Everything else is hidden while the picture is taken, so text near the diagram, such
        // as its caption, does not show in the margin.
        const clip = await svg.evaluate((element) => {
          const padding = 16;
          element.closest('pre')?.setAttribute('data-mermaid-kit-feed', '');
          const style = document.createElement('style');
          style.id = 'mermaid-kit-feed-style';
          style.textContent =
            'body * { visibility: hidden !important; } ' +
            'pre[data-mermaid-kit-feed], pre[data-mermaid-kit-feed] * ' +
            '{ visibility: visible !important; }';
          document.head.append(style);
          const rect = element.getBoundingClientRect();
          const root = document.documentElement;
          const left = Math.max(0, rect.left + window.scrollX - padding);
          const top = Math.max(0, rect.top + window.scrollY - padding);
          const right = Math.min(root.scrollWidth, rect.right + window.scrollX + padding);
          const bottom = Math.min(root.scrollHeight, rect.bottom + window.scrollY + padding);
          return { x: left, y: top, width: right - left, height: bottom - top };
        });
        try {
          await page.screenshot({ path: file, clip, fullPage: true, animations: 'disabled' });
        } finally {
          await page.evaluate(() => {
            document.getElementById('mermaid-kit-feed-style')?.remove();
            document
              .querySelector('[data-mermaid-kit-feed]')
              ?.removeAttribute('data-mermaid-kit-feed');
          }, null);
        }
      }
      done.add(entry.path);
    }
  }
  const missing = wanted.filter((entry) => !done.has(entry.path));
  if (missing.length) {
    throw new Error(
      `astro-mermaid-kit: ${missing.length} diagram(s) the feed links to were not found on ` +
        `${pathname}: ${missing.map((entry) => entry.path).join(', ')}`,
    );
  }
  return done.size;
}

const PREFIX = 'astro-mermaid-kit: ';

/**
 * An error thrown while drawing a page, with the kit's prefix and the page's own errors added:
 * a script error that stops Mermaid drawing otherwise shows up only as a timeout.
 */
function withPageErrors(error: unknown, pathname: string, errors: string[]): unknown {
  const raw = error instanceof Error ? error.message : String(error);
  if (!errors.length && raw.startsWith(PREFIX)) return error;
  // Playwright's own errors ("Timeout 15000ms exceeded") lack the kit's prefix.
  let message = raw.startsWith(PREFIX) ? raw : PREFIX + raw;
  if (errors.length) message += `\nErrors on ${pathname} while drawing:\n${errors.join('\n')}`;
  return new Error(message, { cause: error });
}

/**
 * Draws every image the feed helper recorded during this build into `dir`, the build output.
 * Images already there are kept. Does nothing, and loads no browser, when the feed named no
 * image. A diagram that cannot be drawn, or an error on the page, fails the build: the feed
 * already links to the image.
 */
export async function renderFeedImages(args: {
  dir: URL;
  logger: FeedLogger;
}): Promise<{ rendered: number; reused: number }> {
  const entries = readManifest();
  if (!entries.length) return { rendered: 0, reused: 0 };

  const dist = fileURLToPath(args.dir).replace(/[\\/]+$/, '');
  const { pages, reused } = pendingByPage(entries, dist);
  let rendered = 0;
  if (pages.size) {
    const chromium = await findChromium();
    if (!chromium) {
      throw new Error(
        'astro-mermaid-kit: the feed links to diagram images, but Playwright Chromium was not ' +
          'found to draw them. Run: pnpm exec playwright install chromium',
      );
    }
    const state = readState();
    const scale = state.options.feed ? state.options.feed.scale : 2;
    const base = normaliseBase(state.base);
    let server: Server | undefined;
    let browser: FeedBrowser | undefined;
    try {
      const served = await serve(dist, base);
      server = served.server;
      browser = await chromium.launch();
      const context = await browser.newContext({
        colorScheme: 'light',
        deviceScaleFactor: scale,
        viewport: { width: 1280, height: 800 },
        // An image is a still: with the `motion` option the page draws the diagram as it
        // does for a reader who asked for reduced motion, and not a moment of its motion.
        ...(state.options.motion ? { reducedMotion: 'reduce' as const } : {}),
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      // A pack that fails to load leaves "?" placeholders, which the image must not show.
      page.on('console', (message) => {
        if (message.type() === 'error' && message.text().startsWith(ICON_PACK_ERROR)) {
          errors.push(message.text());
        }
      });
      for (const [pathname, wanted] of pages) {
        errors.length = 0;
        try {
          rendered += await renderPage(
            page,
            served.origin + pathname,
            pathname,
            wanted,
            dist,
            state.options.darkSelector,
          );
        } catch (error) {
          throw withPageErrors(error, pathname, errors);
        }
        if (errors.length) {
          throw new Error(
            `astro-mermaid-kit: errors on ${pathname} while drawing feed images:\n` +
              errors.join('\n'),
          );
        }
      }
    } finally {
      try {
        await browser?.close();
      } catch (error) {
        args.logger.warn(`could not close the browser that drew feed images: ${String(error)}`);
      } finally {
        if (server) stop(server);
      }
    }
  }
  args.logger.info(`feed images: ${rendered} rendered, ${reused} reused`);
  return { rendered, reused };
}
