/**
 * The first port the Playwright servers use: `E2E_PORT_BASE`, or 4401. A bad value stops the run
 * here, because Playwright would only report servers that never answer.
 */
export function portBase(): number {
  const value = process.env.E2E_PORT_BASE || '4401';
  const base = Number(value);
  // The servers take ports up to a little over 100 above it, and 65535 is the last there is.
  if (!/^\d+$/.test(value) || base < 1024 || base > 65000) {
    throw new Error(`E2E_PORT_BASE must be a whole number from 1024 to 65000, not "${value}"`);
  }
  return base;
}
