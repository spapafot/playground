import { VpcRequestError } from '../vpc-errors.js';

const DEFAULT_INTERVAL_MS = 250;
// NAT gateways reach "available" or "deleted" in under a second on the emulator; this is the
// ceiling for a slow machine, not the expected time
const DEFAULT_TIMEOUT_MS = 60_000;
const HTTP_INTERNAL_ERROR = 500;

export const WAIT_TIMEOUT = 'WAIT_TIMEOUT';

/** How often and how long a wait polls; tests pass small values. */
export interface WaitOptions {
  intervalMs?: number;
  timeoutMs?: number;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Calls check until it answers true. Throws WAIT_TIMEOUT when the time is up, so a stuck
 * resource ends the request instead of holding it open.
 */
export async function waitUntil(
  check: () => Promise<boolean>,
  description: string,
  options: WaitOptions = {},
): Promise<void> {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  while (!(await check())) {
    if (Date.now() >= deadline) {
      throw new VpcRequestError(
        WAIT_TIMEOUT,
        `Timed out waiting for ${description}.`,
        HTTP_INTERNAL_ERROR,
      );
    }
    await sleep(intervalMs);
  }
}
