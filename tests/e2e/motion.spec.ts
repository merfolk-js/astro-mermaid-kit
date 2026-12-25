import type { Locator, Page } from '@playwright/test';
import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import {
  PULSE,
  collectErrors,
  distance,
  expect,
  expectDiagramsRendered,
  freeze,
  pulseCentres,
  rgb,
  setMode,
  test,
} from './helpers.js';

// The `motion` option on /motion/, a flowchart with four `step` edges and two `animate` edges
// (fixtures/shared/content/motion.md). The fixtures that use `kitOptions()` set the option; the
// others leave it off, and there the page must show Mermaid's own motion, untouched.

/** The light on a node of the story: a group that holds a ring, then the outline over a tint. */
const LIT = '.mermaid-motion-lit';
/** A step edge's arrowhead in the colour of its highlight. */
const HEAD = '.mermaid-motion-head';
/** Mermaid's own marching dashes on an `animate` edge. */
const DASHES = 'animate[attributeName="stroke-dashoffset"]';
/** The nodes the step edges join, in the order the story reaches them. */
const STORY_NODES = ['client', 'gateway', 'api', 'rejected', 'db'];

/** A class the motion extension writes, so its code is in the script that has this string. */
const EXTENSION_CODE = 'mermaid-motion-pulse';
/** The most the motion extension's script may weigh, minified and before compression, in bytes. */
const EXTENSION_BUDGET = 12_000;

const diagram = (page: Page) => page.locator('pre.mermaid > svg');
const litOf = (svg: Locator, node: string) => svg.locator(`g.node[data-id="${node}"] > ${LIT}`);

async function open(page: Page) {
  await page.goto('/motion/');
  await expectDiagramsRendered(page);
}

/**
 * Opens `path` and returns the size in bytes of each script the page loaded that holds the motion
 * extension's code: what the option adds to a page's weight.
 */
async function motionScripts(page: Page, path: string): Promise<number[]> {
  const sizes: Promise<number | undefined>[] = [];
  page.on('response', (response) => {
    if (!new URL(response.url()).pathname.endsWith('.js')) return;
    sizes.push(
      response.body().then(
        (body) => (body.includes(EXTENSION_CODE) ? body.length : undefined),
        () => undefined,
      ),
    );
  });
  await page.goto(path);
  if (await page.locator('pre.mermaid').count()) await expectDiagramsRendered(page);
  await page.waitForLoadState('networkidle');
  return (await Promise.all(sizes)).filter((size) => size !== undefined);
}

/** Checks the kit's motion is drawn in `svg`, in the colours of `mode`. */
async function expectMotion(svg: Locator, mode: 'light' | 'dark') {
  const { accent, criticalBorder } = neutral[mode];
  // Two pulses on each of the two `animate` edges, and no marching dashes.
  await expect(svg.locator(PULSE)).toHaveCount(4);
  await expect(svg.locator(DASHES)).toHaveCount(0);
  for (const pulse of await svg.locator(PULSE).all()) {
    await expect(pulse).toHaveAttribute('fill', accent);
  }
  // Mermaid's travelling dot and edge highlight, one of each per step edge.
  for (const dot of await svg.locator('circle.edge-step-dot').all()) {
    await expect(dot).toHaveAttribute('fill', accent);
  }
  for (const highlight of await svg.locator('path.edge-step-highlight').all()) {
    await expect(highlight).toHaveAttribute('stroke', accent);
  }
  await expect(svg.locator('circle.edge-step-dot')).toHaveCount(4);
  // One light per node of the story; the node with the class `fail` in the critical colour.
  await expect(svg.locator(LIT)).toHaveCount(STORY_NODES.length);
  for (const node of STORY_NODES) {
    const colour = node === 'rejected' ? criticalBorder : accent;
    // The ring, then the outline over its tint.
    await expect(litOf(svg, node).locator('> :nth-child(1)')).toHaveAttribute('stroke', colour);
    await expect(litOf(svg, node).locator('> :nth-child(2)')).toHaveAttribute('stroke', colour);
    await expect(litOf(svg, node).locator('> :nth-child(2)')).toHaveAttribute('fill', colour);
  }
  // Each step edge's arrowhead, in the colour of its highlight.
  await expect(svg.locator(HEAD)).toHaveCount(4);
  for (const head of await svg.locator(HEAD).all()) {
    await expect(head).toHaveAttribute('fill', accent);
  }
  // Hard edges: nothing the kit draws is blurred or has a shadow.
  const filters = await svg
    .locator(`${PULSE}, ${LIT}, ${LIT} > *, ${HEAD}, path.edge-step-highlight`)
    .evaluateAll((drawn) => drawn.map((el) => getComputedStyle(el).filter));
  expect(filters.length).toBeGreaterThan(STORY_NODES.length * 3);
  expect(new Set(filters)).toEqual(new Set(['none']));
}

/** Checks `svg` has none of the kit's motion and still has Mermaid's own. */
async function expectMermaidsOwnMotion(svg: Locator) {
  await expect(svg.locator(PULSE)).toHaveCount(0);
  await expect(svg.locator(`${LIT}, ${HEAD}`)).toHaveCount(0);
  await expect(svg.locator(DASHES)).toHaveCount(2);
  await expect(svg.locator('circle.edge-step-dot')).toHaveCount(4);
  await expect(svg.locator('circle.edge-step-dot').first()).toHaveAttribute('fill', /^var\(/);
}

test.describe('with the motion option', () => {
  test.beforeEach(({ fixture }) => {
    test.skip(!fixture.motion, 'this fixture leaves motion off');
  });

  test('draws pulses and lit nodes in the light palette, with no errors', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page);
    await expectMotion(diagram(page), 'light');
    expect(errors).toEqual([]);
  });

  test('draws them again in the dark palette when the mode changes, and back', async ({
    page,
    fixture,
  }) => {
    await open(page);
    await setMode(page, fixture, 'dark');
    await expect(diagram(page).locator(PULSE).first()).toHaveAttribute('fill', neutral.dark.accent);
    await expectMotion(diagram(page), 'dark');

    await setMode(page, fixture, 'light');
    await expect(diagram(page).locator(PULSE).first()).toHaveAttribute(
      'fill',
      neutral.light.accent,
    );
    await expectMotion(diagram(page), 'light');
  });

  test('the two pulses travel the edge half a lap apart', async ({ page }) => {
    await open(page);
    const svg = diagram(page);
    const motion = `g.edge[data-id="e5"] > ${PULSE} > animateMotion`;

    await freeze(svg, motion, 0.25);
    const [firstEarly, secondEarly] = await pulseCentres(svg, 'e5');
    await freeze(svg, motion, 0.75);
    const [firstLate, secondLate] = await pulseCentres(svg, 'e5');

    // The first has moved along the edge, and each is where the other was half a lap ago.
    expect(distance(firstEarly!, firstLate!)).toBeGreaterThan(10);
    expect(distance(firstEarly!, secondLate!)).toBeLessThan(1);
    expect(distance(secondEarly!, firstLate!)).toBeLessThan(1);
    // smoke.spec.ts checks the same in Firefox and WebKit.
  });

  test('each node lights when the story reaches it', async ({ page }) => {
    await open(page);
    const svg = diagram(page);
    const loop = `g.node[data-id="client"] > ${LIT} > animate`;
    const lit = async (fraction: number) => {
      await freeze(svg, loop, fraction);
      const on: string[] = [];
      for (const node of STORY_NODES) {
        const opacity = await litOf(svg, node).evaluate((light) => getComputedStyle(light).opacity);
        if (opacity === '1') on.push(node);
      }
      return on;
    };
    // Three steps, a third of the loop each. A source is lit for the whole of its step, a target
    // for the second half of it.
    expect(await lit(0.05)).toEqual(['client']);
    expect(await lit(0.25)).toEqual(['client', 'gateway']);
    expect(await lit(0.4)).toEqual(['gateway']);
    expect(await lit(0.6)).toEqual(['gateway', 'api', 'rejected']);
    expect(await lit(0.7)).toEqual(['api']);
    expect(await lit(0.9)).toEqual(['api', 'db']);
  });

  test('the enlarged copy in the lightbox has the same motion', async ({ page, fixture }) => {
    await open(page);
    await page.locator('.mermaid-enlarge').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expectMotion(dialog.locator('svg').filter({ has: page.locator('g.node') }), 'light');
    await page.keyboard.press('Escape');

    // And after a mode change has redrawn the diagram.
    await setMode(page, fixture, 'dark');
    await expect(diagram(page).locator(PULSE).first()).toHaveAttribute('fill', neutral.dark.accent);
    await page.locator('.mermaid-enlarge').first().click();
    await expect(dialog).toBeVisible();
    await expectMotion(dialog.locator('svg').filter({ has: page.locator('g.node') }), 'dark');
  });

  test('a reader who asked for reduced motion gets a still diagram, in both modes', async ({
    page,
    fixture,
  }) => {
    const errors = collectErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const svg = diagram(page);
    // The page opens light.
    for (const mode of ['light', 'dark'] as const) {
      if (mode === 'dark') await setMode(page, fixture, mode);
      // Wait for the redraw: a node's border is the mode's accent.
      await expect(svg.locator('g.node[data-id="client"] > rect').first()).toHaveCSS(
        'stroke',
        rgb(neutral[mode].accent),
      );
      await expect(svg.locator(PULSE)).toHaveCount(0);
      await expect(svg.locator(`${LIT}, ${HEAD}`)).toHaveCount(0);
      await expect(svg.locator(DASHES)).toHaveCount(0);
      // Nothing is left that moves: Mermaid's own step dot and highlight are taken out too.
      await expect(svg.locator('circle.edge-step-dot, path.edge-step-highlight')).toHaveCount(0);
      await expect(svg.locator('animate, animateMotion')).toHaveCount(0);
      // Every node and every edge line is drawn.
      await expect(svg.locator('g.node')).toHaveCount(7);
      // (A straight horizontal line has a box with no height, so not `toBeVisible`.)
      const lines = svg.locator('g.edge > path:not([class])');
      await expect(lines).toHaveCount(6);
      expect(
        await lines.evaluateAll((paths) =>
          paths.map((path) => {
            const style = getComputedStyle(path);
            return (
              style.display !== 'none' &&
              style.visibility === 'visible' &&
              style.stroke !== 'none' &&
              (path as SVGPathElement).getTotalLength() > 0
            );
          }),
        ),
      ).toEqual(Array.from({ length: 6 }, () => true));
    }
    expect(errors).toEqual([]);
  });

  test('changing the reduced-motion setting on an open page redraws it', async ({ page }) => {
    await open(page);
    const svg = diagram(page);
    await expect(svg.locator(PULSE)).toHaveCount(4);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(svg.locator(PULSE)).toHaveCount(0);
    await expect(svg.locator(`${LIT}, ${HEAD}`)).toHaveCount(0);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expectMotion(svg, 'light');
  });

  test('the option costs one small script, and only on a page with a diagram', async ({ page }) => {
    const loaded = await motionScripts(page, '/motion/');
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toBeLessThan(EXTENSION_BUDGET);
    // A page without a diagram loads neither Mermaid nor the extension.
    await expect(page.locator('pre.mermaid')).toHaveCount(1);
    expect(await motionScripts(page, '/plain/')).toEqual([]);
    await expect(page.locator('pre.mermaid')).toHaveCount(0);
  });

  test('a flowchart without animate or step edges gets nothing added', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/flowchart/');
    await expectDiagramsRendered(page);
    await expect(diagram(page).locator(`${PULSE}, ${LIT}, ${HEAD}`)).toHaveCount(0);
    await expect(diagram(page).locator('animate, animateMotion')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('without the motion option', () => {
  test.beforeEach(({ fixture }) => {
    test.skip(fixture.motion, 'this fixture turns motion on');
  });

  test("a page never loads the motion extension's script", async ({ page }) => {
    // The option is opt-in: a site that leaves it off pays no request for it, on any page.
    expect(await motionScripts(page, '/motion/')).toEqual([]);
    expect(await motionScripts(page, '/plain/')).toEqual([]);
  });

  test("the diagram keeps Mermaid's own motion, in both modes", async ({ page, fixture }) => {
    const errors = collectErrors(page);
    await open(page);
    await expectMermaidsOwnMotion(diagram(page));

    await setMode(page, fixture, 'dark');
    await expect(diagram(page).locator('g.node[data-id="client"] > rect').first()).toHaveCSS(
      'stroke',
      rgb(neutral.dark.accent),
    );
    await expectMermaidsOwnMotion(diagram(page));
    expect(errors).toEqual([]);
  });

  test('reduced motion changes nothing the kit draws', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await expectMermaidsOwnMotion(diagram(page));
  });
});
