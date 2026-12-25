import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_PLAYWRIGHT_ENV, findChromium, resetChromiumCache } from './chromium.js';

let dir: string;
let executable: string;
let previousEnv: string | undefined;

/** A stand-in for Playwright's `chromium` whose executable is `path`. */
const fakeChromium = (path: string) => ({
  executablePath: () => path,
  launch: vi.fn(),
});

const unavailable = () => {
  throw new Error('Cannot find package');
};

beforeEach(() => {
  resetChromiumCache();
  previousEnv = process.env[NO_PLAYWRIGHT_ENV];
  delete process.env[NO_PLAYWRIGHT_ENV];
  dir = mkdtempSync(join(tmpdir(), 'amk-chromium-'));
  executable = join(dir, 'chrome');
  writeFileSync(executable, '');
});

afterEach(() => {
  vi.doUnmock('playwright');
  vi.doUnmock('@playwright/test');
  if (previousEnv === undefined) delete process.env[NO_PLAYWRIGHT_ENV];
  else process.env[NO_PLAYWRIGHT_ENV] = previousEnv;
  rmSync(dir, { recursive: true, force: true });
});

describe('findChromium', () => {
  it('returns playwright’s chromium when its executable exists', async () => {
    const chromium = fakeChromium(executable);
    vi.doMock('playwright', () => ({ chromium }));
    vi.doMock('@playwright/test', unavailable);
    expect(await findChromium()).toBe(chromium);
  });

  it('falls back to @playwright/test when playwright does not import', async () => {
    const chromium = fakeChromium(executable);
    vi.doMock('playwright', unavailable);
    vi.doMock('@playwright/test', () => ({ chromium }));
    expect(await findChromium()).toBe(chromium);
  });

  it('returns null when neither package imports', async () => {
    vi.doMock('playwright', unavailable);
    vi.doMock('@playwright/test', unavailable);
    expect(await findChromium()).toBeNull();
  });

  it('returns null when the executable is not on disk', async () => {
    vi.doMock('playwright', () => ({ chromium: fakeChromium(join(dir, 'missing')) }));
    vi.doMock('@playwright/test', unavailable);
    expect(await findChromium()).toBeNull();
  });

  it('returns null when the env var says Playwright is absent', async () => {
    process.env[NO_PLAYWRIGHT_ENV] = '1';
    vi.doMock('playwright', () => ({ chromium: fakeChromium(executable) }));
    expect(await findChromium()).toBeNull();
  });

  it('caches the answer for the process', async () => {
    const executablePath = vi.fn(() => executable);
    vi.doMock('playwright', () => ({ chromium: { executablePath, launch: vi.fn() } }));
    const first = await findChromium();
    const second = await findChromium();
    expect(second).toBe(first);
    expect(executablePath).toHaveBeenCalledTimes(1);
  });
});
