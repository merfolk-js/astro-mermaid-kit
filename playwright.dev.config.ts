import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Browser checks against `astro dev`, run by scripts/dev-check.mjs. The fixtures are copies with
// the packed tarball installed, not the workspace link: Vite's dependency optimiser treats a
// linked package differently, which hides dev-only failures. The script sets DEV_CHECK_ROOT to
// the folder holding the copies.
const root = process.env.DEV_CHECK_ROOT;
if (!root) throw new Error('playwright.dev.config.ts is run by scripts/dev-check.mjs');

/** Each runs only against its own Starlight site or sites. */
const EXPRESSIVE_CODE_SPEC = 'expressive-code.spec.ts';
const PLUGIN_SPEC = 'starlight-plugin.spec.ts';

interface Server {
  name: string;
  /** The folder with the install, relative to `root`. */
  install: string;
  /** The fixture copy in it. */
  dir: string;
  port: number;
  env: Record<string, string>;
  /** The only specs the project runs. Without it, every spec but the Starlight sites'. */
  specs?: string[];
}

const SERVERS: Server[] = [
  // The integration injects the runtime and the stylesheet.
  { name: 'dev-injected', install: 'shiki-site', dir: 'satteri-shiki', port: 4501, env: {} },
  // inject: false; /assets/ gets the runtime from <MermaidAssets />.
  {
    name: 'dev-mermaid-assets',
    install: 'shiki-site',
    dir: 'satteri-shiki-inject-off',
    port: 4502,
    env: { MERMAID_KIT_INJECT: 'false' },
  },
  // Starlight, in its own install: <MermaidDiagram> renders its source with Expressive Code.
  {
    name: 'dev-expressive-code',
    install: 'expressive-code-site',
    dir: 'starlight-satteri',
    port: 4503,
    env: {},
    specs: [EXPRESSIVE_CODE_SPEC],
  },
  // The Starlight plugin, on a site that does not install the kit itself.
  {
    name: 'dev-starlight-plugin',
    install: 'starlight-plugin-site',
    dir: 'starlight-plugin-satteri',
    port: 4504,
    env: {},
    specs: [PLUGIN_SPEC, EXPRESSIVE_CODE_SPEC],
  },
];

export default defineConfig({
  testDir: 'tests/e2e-dev',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { colorScheme: 'light' },
  webServer: SERVERS.map(({ install, dir, port, env }) => ({
    // `--root`: the fixture copy has no package.json of its own (the install is in `root`), and
    // pnpm 10 runs `pnpm exec` from the nearest package root, not from `cwd`: without it the
    // server would serve `root`, where there are no pages. `--host 127.0.0.1` pins the address
    // family the checks use. `--ignore-lock` keeps the server in the foreground, as in
    // playwright.config.ts.
    command: `pnpm exec astro dev --root ${dir} --host 127.0.0.1 --port ${port} --ignore-lock`,
    cwd: join(root, install),
    env: { ...env, ASTRO_TELEMETRY_DISABLED: '1' },
    // A page with no diagram: the server answers once it is ready, before any browser has
    // asked for the client code, so the test's load is the first one.
    url: `http://127.0.0.1:${port}/plain/`,
    // A cold start includes Vite's first dependency optimisation.
    timeout: 120_000,
    reuseExistingServer: false,
    // Show the dev servers' output: without it a server that never answers fails with no reason.
    stdout: 'pipe',
    stderr: 'pipe',
  })),
  projects: SERVERS.map(({ name, port, specs }) => ({
    name,
    ...(specs ? { testMatch: specs } : { testIgnore: [EXPRESSIVE_CODE_SPEC, PLUGIN_SPEC] }),
    use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${port}` },
  })),
});
