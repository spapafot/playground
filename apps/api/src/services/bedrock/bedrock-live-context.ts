import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import type { liveApp } from '../../test/live-emulator.js';
import { type BedrockContext, createBedrockContext } from './bedrock-context.js';

const HTTP_CREATED = 201;
const MIN_PENDING_WINDOW_DAYS = 7;
const KEY_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'kms:*',
      Resource: '*',
    },
  ],
});

type LiveApp = ReturnType<typeof liveApp>;

/** SDK clients on the running emulator, for live tests of what a route keeps or sends. */
export function createLiveBedrockContext(): BedrockContext {
  const config = loadConfig();
  return createBedrockContext(new ClientFactory(config, new EmulatorConnection(config)));
}

function postJson(app: LiveApp, path: string, body: unknown) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** A symmetric KMS key of the account. Returns its id. */
export async function createLiveKmsKey(app: LiveApp, alias: string): Promise<string> {
  const response = await postJson(app, '/api/kms/keys', { alias, policy: KEY_POLICY });
  if (response.status !== HTTP_CREATED) throw new Error(`No KMS key: ${await response.text()}`);
  return ((await response.json()) as { key: { keyId: string } }).key.keyId;
}

export async function deleteLiveKmsKey(app: LiveApp, keyId: string): Promise<void> {
  await postJson(app, `/api/kms/keys/${keyId}/deletion`, {
    pendingWindowInDays: MIN_PENDING_WINDOW_DAYS,
  });
}
