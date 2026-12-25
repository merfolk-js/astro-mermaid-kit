import type { Locator } from '@playwright/test';
import { contrast, neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import { expect, expectDiagramsRendered, rgb, setMode, test } from './helpers.js';

// `/flowchart-steps/` sets `flowchart.stepNumbers`, so each edge with a `step` has a badge with
// its number. Steps 1 and 2 are on edges in the line colour. Step 3's edge has a stroke of its
// own, and Mermaid picks that number's colour itself.
const THEMED_STEPS = ['1', '2'];
const STEPS = [...THEMED_STEPS, '3'];

/**
 * Each badge's fill and its number's under `scope`, as `#rrggbb` and an alpha. A canvas reads
 * them, since a computed `fill` may be `rgb()`, `rgba()` or `color(srgb …)`.
 */
function badgeColours(scope: Locator) {
  return scope.locator('g.edge-step-badge').evaluateAll((badges) => {
    const context = document
      .createElement('canvas')
      .getContext('2d', { willReadFrequently: true })!;
    const colour = (element: Element) => {
      context.clearRect(0, 0, 1, 1);
      // A value the canvas can't read leaves this one, which fails the alpha check.
      context.fillStyle = 'transparent';
      context.fillStyle = getComputedStyle(element).fill;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
      const hex = [r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('');
      return { hex: `#${hex}`, alpha: a / 255 };
    };
    return badges.map((badge) => ({
      step: badge.getAttribute('data-step'),
      badge: colour(badge.firstElementChild!),
      number: colour(badge.querySelector('text')!),
    }));
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/flowchart-steps/');
  await expectDiagramsRendered(page);
});

test('a step badge shows its number in both modes', async ({ page, fixture }) => {
  const diagram = page.locator('pre.mermaid > svg');
  // The page starts in light mode.
  for (const mode of ['light', 'dark'] as const) {
    if (mode === 'dark') await setMode(page, fixture, 'dark');
    // Wait for the drawing in this mode: the first node has its colour.
    await expect(diagram.locator('g.node rect').first()).toHaveCSS('fill', rgb(neutral[mode].node));

    const badges = await badgeColours(diagram);
    expect(badges.map(({ step }) => step)).toEqual(STEPS);
    for (const { step, badge, number } of badges) {
      expect(badge.alpha, `${mode} badge ${step}`).toBe(1);
      expect(number.alpha, `${mode} number ${step}`).toBe(1);
      expect(
        contrast(number.hex, badge.hex),
        `${mode} number ${step} on its badge`,
      ).toBeGreaterThan(4.5);
      if (THEMED_STEPS.includes(step!)) {
        expect(badge.hex, `${mode} badge ${step}`).toBe(neutral[mode].line);
        expect(number.hex, `${mode} number ${step}`).toBe(neutral[mode].page);
      }
    }
  }
});

test('the enlarged diagram shows the numbers too', async ({ page }) => {
  await page.locator('.mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const badges = await badgeColours(dialog);
  expect(badges.map(({ step }) => step)).toEqual(STEPS);
  for (const { step, badge, number } of badges) {
    expect(number.alpha, `number ${step}`).toBe(1);
    expect(contrast(number.hex, badge.hex), `number ${step} on its badge`).toBeGreaterThan(4.5);
  }
});
