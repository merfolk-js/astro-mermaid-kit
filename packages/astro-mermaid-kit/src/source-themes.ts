// The theme settings for the `<MermaidDiagram>` source view on a Shiki site. A fence's source
// view is an ordinary code block, so Astro highlights it with `markdown.shikiConfig`; the
// component renders its own with Astro's `<Code>`, and passes it the same settings, so both match.
import { bundledThemes } from 'shiki';
import githubDark from 'shiki/themes/github-dark.mjs';

/** A theme by name, or a theme object (a custom theme). */
export type ShikiTheme = string | Record<string, unknown>;

/** The parts of `markdown.shikiConfig` that decide how a code block looks. */
export interface ShikiThemeSettings {
  theme?: ShikiTheme;
  themes?: Record<string, ShikiTheme>;
  defaultColor?: string | false;
  wrap?: boolean | null;
}

/** The props `<Code>` takes for them, with every theme as an object. */
export interface CodeThemeProps {
  theme: Record<string, unknown>;
  themes?: Record<string, Record<string, unknown>>;
  defaultColor?: string | false;
  wrap?: boolean | null;
}

/** Picks the theme settings out of the site's `markdown.shikiConfig`, so they can be saved as JSON. */
export function shikiThemeSettings(config: ShikiThemeSettings | undefined): ShikiThemeSettings {
  if (!config) return {};
  const { theme, themes, defaultColor, wrap } = config;
  return {
    ...(theme !== undefined ? { theme } : {}),
    ...(themes && Object.keys(themes).length ? { themes } : {}),
    ...(defaultColor !== undefined ? { defaultColor } : {}),
    ...(wrap !== undefined ? { wrap } : {}),
  };
}

/**
 * A bundled theme's object, for a name. Expressive Code removes the bundled themes it does not
 * use from Shiki's list, so `<Code>` cannot always find one by name: an object always works.
 * A name Shiki doesn't bundle is returned as is, for `<Code>` to report.
 */
async function themeObject(theme: ShikiTheme): Promise<Record<string, unknown>> {
  if (typeof theme !== 'string') return theme;
  const load = bundledThemes[theme as keyof typeof bundledThemes];
  if (!load) return theme as unknown as Record<string, unknown>;
  return (await load()).default as unknown as Record<string, unknown>;
}

/**
 * `<Code>`'s theme props for the saved settings: the site's themes, or `github-dark`, Astro's
 * default, when the site sets none.
 */
export async function codeThemeProps(
  settings: ShikiThemeSettings | undefined,
): Promise<CodeThemeProps> {
  const { theme, themes, defaultColor, wrap } = settings ?? {};
  const props: CodeThemeProps = {
    theme:
      theme === undefined
        ? (githubDark as unknown as Record<string, unknown>)
        : await themeObject(theme),
  };
  if (themes && Object.keys(themes).length) {
    const entries = await Promise.all(
      Object.entries(themes).map(async ([key, value]) => [key, await themeObject(value)] as const),
    );
    props.themes = Object.fromEntries(entries);
  }
  if (defaultColor !== undefined) props.defaultColor = defaultColor;
  if (wrap !== undefined) props.wrap = wrap;
  return props;
}
