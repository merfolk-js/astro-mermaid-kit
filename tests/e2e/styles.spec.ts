import type { Page } from '@playwright/test';
import { expect, expectDiagramsRendered, test } from './helpers.js';

const BOX = ['padding', 'fontSize', 'lineHeight', 'borderRadius', 'maxHeight', 'tabSize'] as const;

/** The computed box and type of the first element `selector` matches. */
function style(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate(
      (element, props) =>
        Object.fromEntries(
          props.map((prop) => [prop, getComputedStyle(element)[prop as keyof CSSStyleDeclaration]]),
        ),
      [...BOX],
    );
}

test("the kit leaves an Expressive Code source block's own look alone", async ({
  page,
  fixture,
}) => {
  test.skip(fixture.highlighter !== 'expressive-code', 'Expressive Code sites only');
  // An ordinary Expressive Code block, outside any figure.
  await page.goto('/plain/');
  const plain = await style(page, '.expressive-code pre');

  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-source-toggle').first().click();
  await expect(page.locator('.mermaid-source .expressive-code pre').first()).toBeVisible();
  expect(await style(page, '.mermaid-source .expressive-code pre')).toEqual(plain);
});

test('the kit styles its own source block on a Shiki site', async ({ page, fixture }) => {
  test.skip(fixture.highlighter !== 'shiki', 'Shiki sites only');
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-source-toggle').first().click();
  const pre = await style(page, '.mermaid-source > pre');
  expect(pre).toMatchObject({ padding: '12px 16px', fontSize: '13px', maxHeight: '384px' });
});

test('a figure with a caption drops the gutter below; one without keeps it', async ({ page }) => {
  await page.goto('/component/');
  await expectDiagramsRendered(page);
  const paddingBottom = (id: string) =>
    page
      .locator(`#${id} .mermaid-figure`)
      .evaluate((figure) => getComputedStyle(figure).paddingBottom);
  expect(await paddingBottom('flowchart')).toBe('0px');
  // mermaid-lightbox's gutter, 2.5rem.
  expect(await paddingBottom('no-caption')).toBe('40px');
  expect(await paddingBottom('bare')).toBe('40px');
});

test('the caption sits 0.5rem under the diagram, and under its source when open', async ({
  page,
}) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  const figure = page.locator('.mermaid-figure').first();
  // Both boxes in one evaluate, so a scroll between two measurements cannot skew the gap.
  const gap = (content: string) =>
    figure.evaluate((element, selector) => {
      const above = element.querySelector(selector)!.getBoundingClientRect();
      const below = element.nextElementSibling!.getBoundingClientRect();
      return Math.round(below.top - above.bottom);
    }, content);
  expect(await gap('pre.mermaid')).toBe(8);
  await figure.locator('.mermaid-source-toggle').click();
  await expect(figure.locator('.mermaid-source')).toBeVisible();
  expect(await gap('.mermaid-source')).toBe(8);
});

test('the caption keyword has the kit box, and a site rule for inline code wins', async ({
  page,
}) => {
  await page.goto('/flowchart/');
  const code = page.locator('p.mermaid-caption code').first();
  await expect(code).toHaveCSS('border-top-style', 'dotted');
  await expect(code).toHaveCSS('border-top-width', '1px');
  // A rule of the lowest real specificity, as a site's plain `code {}` rule would be.
  await page.addStyleTag({ content: 'code { border: 0; padding: 0; }' });
  await expect(code).toHaveCSS('border-top-style', 'none');
  await expect(code).toHaveCSS('padding-left', '0px');
});

test('the separator after the type is upright, bold and set apart, and a site rule wins', async ({
  page,
}) => {
  await page.goto('/written-caption/');
  const separator = page.locator('.mermaid-caption-separator').first();
  const typeFirst = await separator.evaluate(
    (element) => !!element.previousElementSibling?.matches('.mermaid-caption-type'),
  );
  // One fixture puts the written caption first: its separator keeps the caption's own style.
  await expect(separator).toHaveCSS('font-style', typeFirst ? 'normal' : 'italic');
  await expect(separator).toHaveCSS('font-weight', typeFirst ? '700' : '400');
  const margin = await separator.evaluate((element) =>
    parseFloat(getComputedStyle(element).marginInlineStart),
  );
  if (typeFirst) expect(margin).toBeGreaterThan(1);
  else expect(margin).toBe(0);
  await page.addStyleTag({ content: '.mermaid-caption-separator { font-weight: 400; }' });
  await expect(separator).toHaveCSS('font-weight', '400');
});
