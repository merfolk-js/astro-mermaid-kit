import { test as base, expect, type Locator, type Page } from '@playwright/test';
import type { Fixture } from '../build-output/fixtures.js';

export { expect };

export interface FixtureOptions {
  /** The fixture site this project runs against, set per project in `playwright.config.ts`. */
  fixture: Fixture;
  /** A light pass on this fixture: render.spec.ts draws only some routes (see playwright.config.ts). */
  light: boolean;
}

export const test = base.extend<FixtureOptions>({
  // Overridden by every project; the placeholder only satisfies the type.
  fixture: [undefined as unknown as Fixture, { option: true }],
  light: [false, { option: true }],
});

/** Collects console errors and uncaught exceptions, so a test can assert there were none. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Waits until every `pre.mermaid` on the page holds a drawn, visible `<svg>`. */
export async function expectDiagramsRendered(page: Page): Promise<void> {
  const diagrams = page.locator('pre.mermaid');
  const count = await diagrams.count();
  expect(count, 'page has diagrams').toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await expect(diagrams.nth(i).locator(':scope > svg')).toBeVisible({ timeout: 15_000 });
  }
}

/**
 * Puts the page in `mode` the way a visitor would: Starlight's theme select on Starlight
 * pages, the fixture layout's `#toggle` button elsewhere.
 */
export async function setMode(page: Page, fixture: Fixture, mode: 'light' | 'dark') {
  const root = page.locator('html');
  if (fixture.starlight) {
    await page
      .getByRole('combobox', { name: 'Select theme' })
      .filter({ visible: true })
      .selectOption(mode);
  } else if ((await root.getAttribute('data-theme')) !== mode) {
    await page.locator('#toggle').click();
  }
  await expect(root).toHaveAttribute('data-theme', mode);
}

/** `#262a31` as the `rgb(38, 42, 49)` a computed style reports. */
export function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** A pulse the `motion` option draws on an `animate` edge. */
export const PULSE = '.mermaid-motion-pulse';

/**
 * Stops the diagram's clock at `fraction` of the loop of the animation inside `selector`, and
 * returns the loop's length in seconds.
 */
export function freeze(svg: Locator, selector: string, fraction: number) {
  return svg.evaluate(
    (root, [selector, fraction]) => {
      const seconds = Number(root.querySelector(selector)!.getAttribute('dur'));
      (root as SVGSVGElement).pauseAnimations();
      (root as SVGSVGElement).setCurrentTime(seconds * fraction);
      return seconds;
    },
    [selector, fraction] as const,
  );
}

/** Where the centre of each pulse of `edge` is on the page. */
export function pulseCentres(svg: Locator, edge: string) {
  return svg.locator(`g.edge[data-id="${edge}"] > ${PULSE}`).evaluateAll((pulses) =>
    pulses.map((pulse) => {
      const box = pulse.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }),
  );
}

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
