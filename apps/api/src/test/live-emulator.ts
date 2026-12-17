import { describe } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { EmulatorConnection } from '../emulator/connection.js';

const REQUIRE_EMULATOR_VARIABLE = 'PLAYGROUND_REQUIRE_EMULATOR';
const RANDOM_SUFFIX_LENGTH = 6;
// The range docker-compose.yml gives the emulator; scripts/test/lanes.mjs sets another per lane
const DEFAULT_LISTENER_PORT_RANGE = '9300-9349';

/** Returns why the emulator cannot be used, or null when it answers its health check. */
async function probeEmulator(): Promise<string | null> {
  try {
    await new EmulatorConnection(loadConfig()).checkHealth();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const unavailableReason = await probeEmulator();

export const emulatorAvailable = unavailableReason === null;

if (unavailableReason !== null) {
  // CI sets this so a stopped emulator fails the run instead of skipping every live test
  if (process.env[REQUIRE_EMULATOR_VARIABLE] === '1') {
    throw new Error(
      `${REQUIRE_EMULATOR_VARIABLE}=1 but the emulator is unavailable: ${unavailableReason}`,
    );
  }
  // Vitest hides console output from files whose tests are all skipped
  process.stderr.write(`Skipping live emulator tests: ${unavailableReason}\n`);
}

/** Host and port of the emulator the tests run against, for example 127.0.0.1:9297. */
export const emulatorHost = new URL(loadConfig().emulatorEndpoint).host;

const [firstListenerPort, lastListenerPort] = (
  process.env.EMULATOR_LISTENER_PORT_RANGE ?? DEFAULT_LISTENER_PORT_RANGE
)
  .split('-')
  .map(Number) as [number, number];

/** The ports the emulator opens for database engines and other listeners. */
export const listenerPorts = { min: firstListenerPort, max: lastListenerPort };

/** describe for tests that need the running emulator; skipped when it is not reachable. */
export const describeLive = describe.skipIf(!emulatorAvailable);

/** An app wired to the real emulator with the default configuration. */
export function liveApp() {
  return createApp(loadConfig());
}

/**
 * A name no earlier run has used, valid for buckets, queues, tables and topics.
 * Keep the prefix to lowercase letters, digits and hyphens.
 */
export function uniqueName(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random()
    .toString(36)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH);
  return `${prefix}-${timestamp}-${random}`.toLowerCase();
}
