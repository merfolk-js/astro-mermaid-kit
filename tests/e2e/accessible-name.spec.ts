import { expect, expectDiagramsRendered, test } from './helpers.js';

// Mermaid names a diagram's `<svg role="img">` only from `accTitle`. The runtime names the rest
// from the figure's `data-name`: the written caption, when it shows, then the diagram type.

const svgs = (page: import('@playwright/test').Page, section: string) =>
  page.locator(`#${section} pre.mermaid > svg`);

test.beforeEach(async ({ page }) => {
  await page.goto('/written-caption/');
  await expectDiagramsRendered(page);
});

test('every drawn diagram has an accessible name', async ({ page }) => {
  await expect(page.getByRole('img', { name: 'Login flow, flowchart' })).toHaveCount(2);
  await expect(page.getByRole('img', { name: 'Is it done? Sequence diagram' })).toHaveCount(2);
  await expect(svgs(page, 'slot')).toHaveAttribute(
    'aria-label',
    'Any HTML, with a link, flowchart',
  );
  await expect(svgs(page, 'off')).toHaveAttribute('aria-label', 'Flowchart');
  for (const svg of await page.locator('pre.mermaid > svg').all()) {
    expect(
      await svg.evaluate(
        (el) => el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby'),
      ),
    ).toBe(true);
  }
});

test("keeps the name from the diagram's accTitle", async ({ page }) => {
  const svg = svgs(page, 'acc');
  await expect(svg).not.toHaveAttribute('aria-label', /./);
  await expect(page.getByRole('img', { name: 'Sign-in steps' })).toHaveCount(1);
});

test('names the diagram again when a mode change redraws it', async ({ page }) => {
  const svg = svgs(page, 'off');
  await svg.evaluate((el) => el.setAttribute('data-old', ''));
  // This page's layout has no theme select on Starlight, so switch the attribute the dark
  // selector reads, as a theme toggle does.
  await page.evaluate(() => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  });
  // Mermaid draws a new <svg> in place of the old one.
  await expect(svg).not.toHaveAttribute('data-old');
  await expect(svg).toHaveAttribute('aria-label', 'Flowchart');
  await expect(page.getByRole('img', { name: 'Login flow, flowchart' })).toHaveCount(2);
});

test('the enlarged copy in the lightbox has the name too', async ({ page }) => {
  await page.locator('#markdown .mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName('Enlarged flowchart');
  await expect(dialog.getByRole('img', { name: 'Login flow, flowchart' })).toBeVisible();
});

test('a caption with HTML and a lone < is named as text, never markup', async ({ page }) => {
  const name = '<script>alert(1)</script> and 1 < 2, flowchart';
  await expect(page.getByRole('img', { name, exact: true })).toHaveCount(3);
  await expect(svgs(page, 'escaped')).toHaveAttribute('aria-label', name);
  await expect(page.locator('pre.mermaid script, .mermaid-caption script')).toHaveCount(0);
});
