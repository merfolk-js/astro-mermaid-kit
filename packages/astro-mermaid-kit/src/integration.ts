import { fileURLToPath } from 'node:url';
import type { AstroConfig, AstroIntegration, AstroIntegrationLogger } from 'astro';
import { remarkMermaid } from './adapters/remark.js';
import { satteriMermaid } from './adapters/satteri.js';
import { describeFence } from './adapters/shared.js';
import type { ResolvedAdapterInput } from './adapters/shared.js';
import { expressiveCodeModule } from './expressive-code.js';
import { renderFeedImages } from './feed/render.js';
import { mermaidGrammar, mermaidInMarkdown } from './grammar.js';
import { clientConfig, resolveOptions } from './options.js';
import type { MermaidKitOptions, ResolvedOptions, SiteEnv } from './options.js';
import { shikiThemeSettings } from './source-themes.js';
import type { ShikiThemeSettings } from './source-themes.js';
import { initState, paletteCssPath, recordShikiThemes, resetManifest } from './state.js';
import { createValidator } from './validate.js';

/** Integrations that bring Expressive Code. Starlight adds it inside its own setup hook. */
const EXPRESSIVE_CODE_INTEGRATIONS = new Set(['astro-expressive-code', '@astrojs/starlight']);

function detectSite(config: AstroConfig): SiteEnv {
  const names = new Set(config.integrations.map((integration) => integration.name));
  const expressiveCode = [...EXPRESSIVE_CODE_INTEGRATIONS].some((name) => names.has(name));
  return {
    highlighter: expressiveCode
      ? 'expressive-code'
      : config.markdown.syntaxHighlight === false
        ? 'none'
        : 'shiki',
    starlight: names.has('@astrojs/starlight'),
  };
}

/**
 * Adds the kit's plugin first in the site's Markdown processor. The renderer reads these
 * arrays when it is created, after this hook, so adding to them here takes effect. Keep the
 * reference: do not replace the options object.
 */
function registerPlugin(
  config: AstroConfig,
  adapterOptions: ResolvedAdapterInput,
  logger: AstroIntegrationLogger,
): void {
  const processor = config.markdown.processor as
    { name: string; options?: Record<string, unknown[] | undefined> } | undefined;
  const options = processor?.options;
  if (processor?.name === 'satteri' && options) {
    (options.mdastPlugins ??= []).unshift(satteriMermaid(adapterOptions));
  } else if (processor?.name === 'unified' && options) {
    (options.remarkPlugins ??= []).unshift([remarkMermaid, adapterOptions]);
  } else {
    logger.error(
      `the Markdown processor "${processor?.name ?? 'none'}" is not supported, so mermaid ` +
        'fences are not turned into figures. Add the plugin by hand: satteriMermaid() from ' +
        '@merfolk-js/astro-mermaid-kit/satteri or remarkMermaid from @merfolk-js/astro-mermaid-kit/remark.',
    );
  }
}

/**
 * The grammar for a Shiki site, with every other name in `langs` as an alias. A fence in one of
 * them that validation leaves a code block is then highlighted as Mermaid.
 */
function grammarFor(langs: string[]): typeof mermaidGrammar {
  const known = new Set([mermaidGrammar.name, ...(mermaidGrammar.aliases ?? [])]);
  const extra = langs.filter((lang) => !known.has(lang));
  if (extra.length === 0) return mermaidGrammar;
  return { ...mermaidGrammar, aliases: [...(mermaidGrammar.aliases ?? []), ...extra] };
}

const hasIntegration = (config: Pick<AstroConfig, 'integrations'>, name: string): boolean =>
  config.integrations.some((integration) => integration.name === name);

export function mermaidKit(options: MermaidKitOptions = {}): AstroIntegration {
  // Set in astro:config:setup and astro:config:done, read by the Vite plugin when it loads.
  let sourceView: ResolvedOptions['sourceView'] = false;
  let expressiveCodeRuns = false;
  return {
    name: 'astro-mermaid-kit',
    hooks: {
      'astro:config:setup': async ({ config, command, updateConfig, injectScript, logger }) => {
        const site = detectSite(config);
        const resolved = resolveOptions(options, site);
        initState(config.cacheDir, resolved, { base: config.base, command });
        sourceView = resolved.sourceView;

        if (resolved.autoRegister) {
          const adapterOptions: ResolvedAdapterInput = {
            // The wording resolved above, as is: the adapter does not resolve it again.
            captions: resolved.captions,
            captionWording: resolved.captionWording,
            lightbox: resolved.lightbox,
            sourceView: resolved.sourceView,
            figureClasses: resolved.figureClasses,
            langs: resolved.langs,
            validate: resolved.validate,
            onInvalid: (info) =>
              logger.warn(
                `invalid mermaid diagram in ${describeFence(info)}; left as a code block`,
              ),
          };
          // Fails here, at config time, with the install command when the peer is missing.
          if (resolved.validate !== false) adapterOptions.isValid = await createValidator();
          registerPlugin(config, adapterOptions, logger);
        }

        // astro dev: Astro keeps packages that ship .astro files, the kit among them, out of
        // Vite's dependency optimiser. The runtime <MermaidAssets> loads starts inside the kit,
        // so nothing would pre-bundle Mermaid or the CommonJS code its ELK package loads (elkjs),
        // which would reach the browser unbundled and fail. Name the runtime and what it loads:
        // - the client entry, so the injected script's import is optimised at startup, not
        //   discovered on the first page load (which costs a reload);
        // - the kit's dev-deps module, which imports Mermaid and its icons and ELK packages.
        //   They are not named themselves: see src/client/dev-deps.ts for why;
        // - mermaid-lightbox through the kit, whose dependency it is: under pnpm the site cannot
        //   resolve it directly.
        // A build ignores optimizeDeps.
        // <MermaidDiagram> gets Expressive Code's <Code> from this plugin, which names the
        // package only on a site that runs Expressive Code (see astro:config:done).
        updateConfig({
          vite: {
            plugins: [
              expressiveCodeModule({
                enabled: () => expressiveCodeRuns,
                root: fileURLToPath(config.root),
                // Starlight adds its own Expressive Code unless the site lists one.
                fromStarlight: site.starlight && !hasIntegration(config, 'astro-expressive-code'),
                warn: (message) => logger.warn(message),
              }),
            ],
            optimizeDeps: {
              include: [
                '@merfolk-js/astro-mermaid-kit/client',
                '@merfolk-js/astro-mermaid-kit/client/dev-deps',
                '@merfolk-js/astro-mermaid-kit > @merfolk-js/mermaid-lightbox',
              ],
            },
          },
        });

        if (site.highlighter === 'shiki') {
          // The injection after the grammar it includes: a `mermaid` fence shown inside a Markdown
          // code block is highlighted too.
          updateConfig({
            markdown: { shikiConfig: { langs: [grammarFor(resolved.langs), mermaidInMarkdown] } },
          });
        }

        // With either turned off, the site adds it where it wants with <MermaidAssets />.
        if (resolved.inject.runtime) {
          injectScript(
            'page',
            `import { start } from '@merfolk-js/astro-mermaid-kit/client';\n` +
              // `<` escaped: icon packs carry SVG markup, and Astro may inline this script.
              `start(${JSON.stringify(clientConfig(resolved)).replaceAll('<', '\\u003c')});`,
          );
        }
        // In the page's CSS before any script runs: the Enlarge button must be hidden
        // before Mermaid draws.
        const css = [
          ...(resolved.inject.styles ? [`import '@merfolk-js/astro-mermaid-kit/styles.css';`] : []),
          ...(resolved.inject.palette ? [`import ${JSON.stringify(paletteCssPath())};`] : []),
        ];
        if (css.length) injectScript('page-ssr', css.join('\n'));
      },
      // Every integration's setup has run, Starlight's included, so the list says whether
      // Expressive Code really runs. Starlight with `expressiveCode: false` does not add it.
      'astro:config:done': ({ config, logger }) => {
        // The final code themes, after every integration's setup, for the <MermaidDiagram>
        // source view on a Shiki site: it then matches a fence's, which Astro highlights itself.
        recordShikiThemes(
          shikiThemeSettings(config.markdown.shikiConfig as unknown as ShikiThemeSettings),
        );
        expressiveCodeRuns =
          sourceView === 'expressive-code' && hasIntegration(config, 'astro-expressive-code');
        if (sourceView === 'expressive-code' && !expressiveCodeRuns) {
          logger.warn(
            "the source view is 'expressive-code', but Expressive Code is not enabled on this " +
              'site, so <MermaidDiagram> highlights its source with Shiki. Set ' +
              "sourceView: 'shiki' in mermaidKit() to use Shiki for fences too.",
          );
        }
      },
      'astro:build:start': () => {
        resetManifest();
      },
      // The feed route ran during prerendering and recorded the images it links to.
      'astro:build:done': async ({ dir, logger }) => {
        await renderFeedImages({ dir, logger });
      },
    },
  };
}
