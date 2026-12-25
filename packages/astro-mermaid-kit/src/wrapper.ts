// How a package that adds the kit to a site for its user, such as the Starlight plugin
// `@merfolk-js/starlight-mermaid`, gets the kit's own modules found.
//
// The integration injects scripts that import `@merfolk-js/astro-mermaid-kit/client` and
// `/styles.css`. Vite resolves an injected import from the site's root, where the kit is only
// when the site installed it itself. Installed by the wrapper alone, it is in the wrapper's own
// node_modules (always under pnpm, and under npm whenever it is not hoisted), and the build fails.
import { fileURLToPath } from 'node:url';

const KIT = '@merfolk-js/astro-mermaid-kit';

/** For a package that calls `mermaidKit()` on the site's behalf. A site has no use for it. */
export interface MermaidKitWrapper {
  /**
   * The name of the package that calls `mermaidKit()`: one the site installs, with the kit in its
   * `dependencies`. The kit's modules are then found through it when the site cannot see them.
   */
  wrappedBy?: string;
}

type Resolve = (source: string, importer?: string) => Promise<{ id: string } | null>;

/** The part of a Vite plugin this one uses (see `ExpressiveCodeModulePlugin`). */
export interface KitModulesPlugin {
  name: string;
  enforce: 'pre';
  resolveId(
    this: { resolve: Resolve },
    source: string,
    importer?: string,
  ): Promise<{ id: string } | null>;
}

/**
 * The Vite plugin that finds the kit's modules for a wrapped kit: as the site would, and failing
 * that, from the kit itself. An installed package can always resolve its own name.
 */
export function kitModules(): KitModulesPlugin {
  const self = fileURLToPath(import.meta.url);
  return {
    name: 'astro-mermaid-kit:modules',
    // Before Vite's own resolver, which throws on some imports it cannot find.
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source !== KIT && !source.startsWith(`${KIT}/`)) return null;
      // `this.resolve` skips this plugin, so neither call comes back here.
      return (await this.resolve(source, importer)) ?? (await this.resolve(source, self));
    },
  };
}

/**
 * Entries of `optimizeDeps.include`, which Vite looks up from the site's root without asking any
 * plugin, reached through the wrapper: `wrapper > dependency`.
 */
export function throughWrapper(include: string[], { wrappedBy }: MermaidKitWrapper): string[] {
  return wrappedBy === undefined ? include : include.map((entry) => `${wrappedBy} > ${entry}`);
}
