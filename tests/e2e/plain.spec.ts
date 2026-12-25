import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import { collectErrors, expect, expectDiagramsRendered, rgb, test } from './helpers.js';

// The sites built without Astro (`PLAIN_SITES`), whose dark selector is `html.dark`.

test('a diagram draws without a console error', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await expect(page.locator('p.mermaid-caption')).toHaveText('A Mermaid flowchart');
  expect(errors).toEqual([]);
});

test('toggling the dark selector redraws the diagram and changes the palette', async ({ page }) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  const node = page.locator('pre.mermaid > svg g.node rect').first();
  const cssNode = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--mermaid-node'),
    );
  await expect(node).toHaveCSS('fill', rgb(neutral.light.node));
  expect(await cssNode()).toBe(neutral.light.node);

  await page.locator('#toggle').click();
  await expect(node).toHaveCSS('fill', rgb(neutral.dark.node));
  expect(await cssNode()).toBe(neutral.dark.node);
});

test('Enlarge opens the diagram in the dialog', async ({ page }) => {
  await page.goto('/written-caption/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-enlarge').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('svg').first()).toBeVisible();
  await dialog.locator('.mermaid-lightbox-close').click();
  await expect(dialog).toBeHidden();
});

test('a diagram swapped in draws after refresh(), and gets the lightbox', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  // Set on the window, so it survives only if the page is not loaded again.
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));

  await page.locator('#swap').click();
  await expect(page.locator('pre.mermaid > svg')).toHaveAttribute(
    'aria-roledescription',
    'sequence',
  );
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);

  await page.locator('.mermaid-enlarge').click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('refresh() closes the lightbox when its diagram was swapped out', async ({ page }) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-enlarge').click();
  const openDialog = page.locator('dialog[open]');
  await expect(openDialog.locator('svg').first()).toBeVisible();

  // From script: the open dialog keeps the page's own button out of reach.
  await page.locator('#swap').evaluate((button: HTMLElement) => button.click());
  await expect(page.locator('pre.mermaid > svg')).toHaveAttribute(
    'aria-roledescription',
    'sequence',
  );
  await expect(openDialog).toHaveCount(0);
});
