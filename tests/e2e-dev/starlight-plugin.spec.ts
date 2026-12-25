import { expect, test } from '@playwright/test';

// In `astro dev` on a Starlight site that installed only the Starlight plugin. The kit is the
// plugin's dependency, so under pnpm the site cannot import it: the injected runtime and Vite's
// optimiser both have to reach it through the plugin (see the kit's src/wrapper.ts). A runtime the
// optimiser misses is served unbundled, where Mermaid's CommonJS dependencies fail.
test('fences draw on the first load and Enlarge opens the diagram', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));

  await page.goto('/flowchart/');
  // Generous: the first request in dev compiles Mermaid's modules.
  await expect(page.locator('pre.mermaid > svg')).toBeVisible({ timeout: 60_000 });
  await page.locator('.mermaid-enlarge').click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();

  // ELK, on demand: the kit's own dependency, and CommonJS inside.
  await page.goto('/elk-frontmatter/');
  await expect(page.locator('pre.mermaid > svg')).toBeVisible({ timeout: 60_000 });

  // The runtime came from the optimiser, not from the kit's files.
  expect(requests.filter((path) => path.includes('astro-mermaid-kit/dist/client/'))).toEqual([]);
  expect(errors).toEqual([]);
});
