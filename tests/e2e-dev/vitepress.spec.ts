import { expect, test } from '@playwright/test';

// In `vitepress dev` on a site installed from the tarballs. The site depends on the VitePress
// package alone, so under pnpm it cannot resolve the kit or Mermaid's ELK package: the package's
// `optimizeDeps` entries have to reach them (see its src/assets-module.ts). Without those the ELK
// diagram does not draw.
test('diagrams draw in vitepress dev, on the first load and after navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  let loads = 0;
  page.on('load', () => loads++);

  await page.goto('/mustache.html');
  const svg = page.locator('pre.mermaid > svg');
  // Generous: the first request in dev compiles Mermaid's modules.
  await expect(svg).toBeVisible({ timeout: 60_000 });
  await expect(svg.locator('g.node')).toHaveText(['Prepare', '1 + 1']);

  await page.locator('.VPSidebar').getByRole('link', { name: 'Mindmap' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', 'mindmap');

  await page.locator('.VPSidebar').getByRole('link', { name: 'ELK layout' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', /^flowchart/);

  await page.locator('.mermaid-enlarge').click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
  // Everything was bundled at startup: a dependency Vite finds later reloads the page.
  expect(loads).toBe(1);
  expect(errors).toEqual([]);
});
