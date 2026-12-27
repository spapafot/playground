import { IAMClient } from '@aws-sdk/client-iam';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp } from '../../test/live-emulator.js';
import { createAgentCoreControlClient } from './agentcore-clients.js';

const POLL_INTERVAL_MS = 300;
/** Runtimes settle in about half a second, endpoints and deletes in about 3 seconds. */
const SETTLE_TIMEOUT_MS = 15_000;
const RANDOM_SUFFIX_LENGTH = 6;

const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));

/** The SDK client beside the routes, for settings that Playground does not write or show. */
export const liveControlClient = factory.provider(
  'agentcore-live-control',
  createAgentCoreControlClient,
);

/** For the objects that a live test needs, such as the code of an agent. */
export const liveS3Client = factory.s3;
export const liveIamClient = factory.provider('iam', (base) => new IAMClient(base));

/** uniqueName joins with "-", which the names of runtimes, endpoints and memories do not allow. */
export function underscoreName(prefix: string): string {
  const random = Math.random()
    .toString(36)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Reads until `isDone`, or answers the last value once the time is over. */
export async function waitFor<Value>(
  read: () => Promise<Value>,
  isDone: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await sleep(POLL_INTERVAL_MS);
  }
}

const app = liveApp();

/** Calls an AgentCore route, for example "/gateways". */
export async function sendLive(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/bedrock-agentcore${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

/**
 * Deletes a harness with its managed memory. The emulator keeps the workload identity of the
 * runtime behind it, "harness_<harness name>-<suffix>", so that goes as well.
 */
export async function deleteLiveHarness({ id, name }: { id: string; name: string }): Promise<void> {
  await sendLive(`/harnesses/${id}?withManagedMemory=true`, 'DELETE');
  const { body } = await sendLive('/workload-identities');
  const identities = (body?.workloadIdentities ?? []) as { name: string }[];
  for (const identity of identities) {
    if (identity.name.startsWith(`harness_${name}-`)) {
      await sendLive(`/workload-identities/${identity.name}`, 'DELETE');
    }
  }
}

/** Deletes a role that a live test made. */
export async function deleteLiveRole(roleName: string): Promise<void> {
  await app.request(`/api/iam/roles/${roleName}`, { method: 'DELETE' });
}

const LOG_GROUPS = '/api/cloudwatch/log-groups';

export async function createLiveLogGroup(name: string): Promise<void> {
  const response = await app.request(LOG_GROUPS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`The log group was refused: ${await response.text()}`);
}

export async function deleteLiveLogGroup(name: string): Promise<void> {
  await app.request(`${LOG_GROUPS}/${encodeURIComponent(name)}`, { method: 'DELETE' });
}
