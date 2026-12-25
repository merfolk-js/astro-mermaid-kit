// Playwright is an optional peer: it is only ever loaded here, with a dynamic import, so a
// site without it still builds.
import { existsSync } from 'node:fs';

/** Set to `1` to behave as if Playwright were not installed. The fixtures use it. */
export const NO_PLAYWRIGHT_ENV = 'ASTRO_MERMAID_KIT_NO_PLAYWRIGHT';

// The parts of Playwright's API the kit uses, written out here so the published types do not
// name a package the site may not have.

/** A Playwright `Locator`. */
export interface FeedLocator {
  count(): Promise<number>;
  nth(index: number): FeedLocator;
  locator(selector: string): FeedLocator;
  waitFor(options: { state: 'visible'; timeout: number }): Promise<void>;
  getAttribute(name: string): Promise<string | null>;
  evaluate<R>(fn: (element: Element) => R): Promise<R>;
}

/** A region of the page, in CSS pixels from its top left corner. */
export interface PageRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A Playwright `Page`. */
export interface FeedPage {
  on(event: 'pageerror', listener: (error: Error) => void): unknown;
  on(event: 'console', listener: (message: { type(): string; text(): string }) => void): unknown;
  /** `null` when the navigation stays in the same document. */
  goto(url: string): Promise<{ ok(): boolean; status(): number } | null>;
  locator(selector: string): FeedLocator;
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<R>;
  screenshot(options: {
    path: string;
    clip: PageRegion;
    fullPage: true;
    animations: 'disabled';
  }): Promise<unknown>;
}

/** A Playwright `Browser`. */
export interface FeedBrowser {
  newContext(options: {
    colorScheme: 'light';
    deviceScaleFactor: number;
    viewport: { width: number; height: number };
    reducedMotion?: 'reduce';
  }): Promise<{ newPage(): Promise<FeedPage> }>;
  close(): Promise<void>;
}

/** The part of Playwright's `chromium` the kit uses. */
export interface ChromiumLauncher {
  launch(options?: object): Promise<FeedBrowser>;
}

interface PlaywrightModule {
  chromium?: ChromiumLauncher & { executablePath: () => string };
}

const PACKAGES = ['playwright', '@playwright/test'];

let cached: Promise<ChromiumLauncher | null> | undefined;

async function locate(): Promise<ChromiumLauncher | null> {
  for (const name of PACKAGES) {
    let chromium: PlaywrightModule['chromium'];
    try {
      // A variable specifier keeps TypeScript and bundlers from resolving the package.
      chromium = ((await import(/* @vite-ignore */ name)) as PlaywrightModule).chromium;
    } catch {
      continue;
    }
    if (!chromium) continue;
    // Playwright can be installed without the Chromium build it expects.
    let path: string;
    try {
      path = chromium.executablePath();
    } catch {
      return null;
    }
    return existsSync(path) ? chromium : null;
  }
  return null;
}

/**
 * Playwright's Chromium, from `playwright` or else `@playwright/test`, or `null` when
 * neither imports or its browser is not on disk. Checked once per process.
 */
export function findChromium(): Promise<ChromiumLauncher | null> {
  if (process.env[NO_PLAYWRIGHT_ENV] === '1') return Promise.resolve(null);
  cached ??= locate();
  return cached;
}

/** For tests: forget the cached answer. */
export function resetChromiumCache(): void {
  cached = undefined;
}
