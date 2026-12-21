import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { expectDiagramsRendered } from './helpers.js';

// axe on the built docs site, in both themes. Runs only in the `docs-site` project, which serves
// `docs-site/dist/` (built by `pnpm build:fixtures`). Any violation fails the test.

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

/** Starlight's page background (`--sl-color-black` in merfolk.css) in each theme. */
const BACKGROUND: Record<Theme, string> = {
  light: 'rgb(255, 255, 255)',
  dark: 'rgb(20, 22, 31)',
};

const PAGES = [
  { name: 'home', path: '/', diagrams: true },
  { name: 'a docs page', path: '/options/', diagrams: false },
  { name: 'a page with a diagram', path: '/getting-started/', diagrams: true },
];

/** Opens `path` in `theme` and waits until fonts, the theme and any diagrams have settled. */
async function open(page: Page, path: string, theme: Theme, diagrams: boolean): Promise<void> {
  // Starlight's head script reads the saved choice before the page paints; the colour scheme
  // covers anything that follows the system setting instead.
  await page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  // The theme attribute alone does not prove the page is drawn in that theme.
  await expect(page.locator('body')).toHaveCSS('background-color', BACKGROUND[theme]);
  if (diagrams) await expectDiagramsRendered(page);
  await page.evaluate(() => document.fonts.ready);
  // Expressive Code makes each code block that scrolls sideways focusable (tabindex="0") from a
  // script that runs when the browser is idle. Before then axe sees a scroll area the keyboard
  // can't reach.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('.expressive-code pre')].filter(
            (pre) => pre.scrollWidth > pre.clientWidth && !pre.hasAttribute('tabindex'),
          ).length,
      ),
    )
    .toBe(0);
}

/**
 * axe with the exceptions below, each from a dependency or waiting on a design decision. Keep
 * this list short, and say why for each one.
 */
function axe(page: Page): AxeBuilder {
  return (
    new AxeBuilder({ page })
      .disableRules([
        // Expressive Code gives every code block that scrolls `role="region"` with no name, so a
        // page with two such blocks has two landmarks that read the same (a best-practice rule).
        'landmark-unique',
      ])
      // Starlight's search button: its accessible name is "Search", while its visible text also
      // shows the shortcut (⌘K / Ctrl K).
      .exclude('button[data-open-modal]')
  );
}

for (const theme of THEMES) {
  for (const { name, path, diagrams } of PAGES) {
    test(`axe finds no violations on ${name} (${path}), ${theme} theme`, async ({ page }) => {
      await open(page, path, theme, diagrams);
      const { violations } = await axe(page).analyze();
      const summary = violations.map(
        (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
      );
      expect(summary).toEqual([]);
    });
  }
}

// The home page hero's drawing stays on a phone, after the buttons, without widening the page.
test('the home page hero art shows on a phone with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.locator('.kit-hero-art')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get started', exact: true })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
