import { expect, test } from '@playwright/test';
import { KIT_ICON_COLOUR, KITREMOTE_ICON_COLOUR } from '../../fixtures/shared/icon-packs.js';

// In `astro dev`, on the first load: the diagram draws, Enlarge opens it, and the kit logs no
// error. /assets/ uses the layout with <MermaidAssets />, which emits the runtime only when it
// is not injected, so one page covers both projects.
test('a diagram draws on the first load in astro dev and Enlarge opens it', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('[astro-mermaid-kit]')) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/assets/');
  // Generous: the first request in dev compiles Mermaid's modules.
  await expect(page.locator('pre.mermaid > svg')).toBeVisible({ timeout: 60_000 });
  const enlarge = page.locator('.mermaid-enlarge');
  await expect(enlarge).toBeVisible();
  await enlarge.click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
  expect(errors).toEqual([]);
});

// Mermaid's icons and ELK packages are the kit's own dependencies, imported on demand. In dev the
// kit names them for Vite's optimiser through its dev-deps module (see integration.ts); without
// that the site cannot resolve them, or elkjs, which is CommonJS, reaches the browser unbundled.
// This is also the first page with a type other than a flowchart, loaded after Vite has found the
// site's own dependencies (Astro's view transitions) and bundled again: with `mermaid` named as
// an optimiser entry, Mermaid 13's architecture chunk was gone by then (504 Outdated Optimize
// Dep) and the diagram never drew.
test('icon packs and the ELK layout draw in astro dev', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'dev-injected', 'only /assets/ has <MermaidAssets />');
  const errors: string[] = [];
  const elkRequests: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/elk/i.test(new URL(request.url()).pathname)) elkRequests.push(request.url());
  });

  await page.goto('/architecture-icons/');
  const svg = page.locator('pre.mermaid > svg').first();
  await expect(svg).toBeVisible({ timeout: 60_000 });
  await expect(svg.locator(`rect[fill="${KIT_ICON_COLOUR}"]`).first()).toBeVisible();
  await expect(svg.locator(`circle[fill="${KITREMOTE_ICON_COLOUR}"]`).first()).toBeVisible();
  // No diagram here asks for ELK.
  expect(elkRequests.filter((url) => /adapter|elkjs|elk\.bundled/i.test(url))).toEqual([]);

  await page.goto('/elk-frontmatter/');
  await expect(svg).toBeVisible({ timeout: 60_000 });
  await expect(svg.locator('.flowchart-link > path:not(.marker)')).toHaveCount(5);
  expect(elkRequests.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
