import { collectErrors, expect, expectDiagramsRendered, test } from './helpers.js';

// /gantt/ and /kanban/: two types whose drawing the kit adapts for Mermaid 13.

test('a Gantt chart is drawn as wide as its container, not scaled down from 1200 px', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto('/gantt/');
  await expectDiagramsRendered(page);

  const sizes = await page.evaluate(() => {
    const pre = document.querySelector<HTMLElement>('pre.mermaid')!;
    const svg = pre.querySelector('svg')!;
    const style = getComputedStyle(pre);
    return {
      content: pre.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      viewBox: svg.viewBox.baseVal.width,
      drawn: svg.getBoundingClientRect().width,
    };
  });
  // Mermaid 13 alone draws the chart 1200 px wide whatever the column.
  expect(sizes.content).toBeLessThan(1000);
  expect(sizes.viewBox).toBe(Math.floor(sizes.content));
  // Drawn at its own size, so its text is not shrunk.
  expect(sizes.drawn / sizes.viewBox).toBeCloseTo(1, 2);
  expect(errors).toEqual([]);
});

test('a kanban column title is styled as a cluster title', async ({ page }) => {
  await page.goto('/kanban/');
  await expectDiagramsRendered(page);
  const title = page.locator('pre.mermaid > svg .cluster-label > text').first();
  await expect(title).toHaveCSS('text-transform', 'uppercase');
  await expect(title).toHaveCSS('font-weight', '700');
});
