import {
  DisableKeyRotationCommand,
  GetKeyPolicyCommand,
  GetKeyRotationStatusCommand,
  KMSClient,
  ListResourceTagsCommand,
  PutKeyPolicyCommand,
  TagResourceCommand,
} from '@aws-sdk/client-kms';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  PublishCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { KeyAlias, KeyDetail, KeyRotation, KeySummary } from './kms-service.js';

// Keys cannot be deleted at once: each test key stays listed as Pending deletion for 7 days, or
// until the emulator restarts, so every test creates as few keys as it can
const NAME_PREFIX = 'lc-kms';
const MIN_DELETION_WINDOW_DAYS = 7;
const ROOT_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'Enable IAM User Permissions',
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'kms:*',
      Resource: '*',
    },
  ],
});

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const kms = factory.provider('lc-kms-sdk', (baseConfig) => new KMSClient(baseConfig));
const sns = factory.provider('lc-kms-sns', (baseConfig) => new SNSClient(baseConfig));
const createdKeyIds: string[] = [];
const createdAliases: string[] = [];

function keyPath(keyId: string, suffix = ''): string {
  return `/api/kms/keys/${encodeURIComponent(keyId)}${suffix}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response): Promise<Body> {
  return (await response.json()) as Body;
}

async function createKey(body: Record<string, unknown>): Promise<KeySummary> {
  const response = await sendJson('/api/kms/keys', 'POST', body);
  expect(response.status).toBe(201);
  const { key } = await readJson<{ key: KeySummary }>(response);
  createdKeyIds.push(key.keyId);
  createdAliases.push(...key.aliases);
  return key;
}

// An on-demand rotation runs in the background: the emulator lists it about a second later
const ROTATION_POLL_INTERVAL_MS = 250;
const ROTATION_TIMEOUT_MS = 10_000;

async function waitForRotation(keyId: string): Promise<KeyRotation> {
  const deadline = Date.now() + ROTATION_TIMEOUT_MS;
  for (;;) {
    const { rotation } = await readJson<{ rotation: KeyRotation }>(
      await app.request(keyPath(keyId, '/rotation')),
    );
    if (rotation.onDemandRotationStartDate === null || Date.now() > deadline) return rotation;
    await new Promise((resolve) => setTimeout(resolve, ROTATION_POLL_INTERVAL_MS));
  }
}

async function getKey(keyId: string): Promise<KeyDetail> {
  const response = await app.request(keyPath(keyId));
  expect(response.status).toBe(200);
  return (await readJson<{ key: KeyDetail }>(response)).key;
}

afterAll(async () => {
  for (const alias of createdAliases) {
    await app.request(`/api/kms/aliases/${encodeURIComponent(alias)}`, { method: 'DELETE' });
  }
  for (const keyId of createdKeyIds) {
    // Answers 409 for a key that a test already scheduled for deletion
    await sendJson(keyPath(keyId, '/deletion'), 'POST', {
      pendingWindowInDays: MIN_DELETION_WINDOW_DAYS,
    });
  }
});

/** AWS managed keys exist only after a service used one: an encrypted topic makes aws/sns. */
async function createAwsManagedKey(): Promise<void> {
  const { TopicArn } = await sns().send(
    new CreateTopicCommand({
      Name: uniqueName(NAME_PREFIX),
      Attributes: { KmsMasterKeyId: 'alias/aws/sns' },
    }),
  );
  await sns().send(new PublishCommand({ TopicArn, Message: 'encrypted' }));
  await sns().send(new DeleteTopicCommand({ TopicArn }));
}

describeLive('KMS against the emulator', () => {
  it('should create a key with an alias, tags and a policy, and list it as customer managed', async () => {
    // Arrange
    const alias = uniqueName(NAME_PREFIX);

    // Act
    const created = await createKey({
      alias,
      description: 'Playground live test',
      tags: { team: 'payments' },
      policy: ROOT_POLICY,
    });
    const detail = await getKey(created.keyId);
    const customerKeys = await readJson<{ keys: KeySummary[] }>(await app.request('/api/kms/keys'));
    const awsKeys = await readJson<{ keys: KeySummary[] }>(
      await app.request('/api/kms/keys?manager=aws'),
    );
    const tags = await readJson<{ tags: Record<string, string> }>(
      await app.request(keyPath(created.keyId, '/tags')),
    );
    const duplicate = await sendJson('/api/kms/keys', 'POST', { alias, policy: ROOT_POLICY });

    // Assert
    expect(detail).toMatchObject({
      aliases: [alias],
      keyState: 'Enabled',
      keyManager: 'CUSTOMER',
      keySpec: 'SYMMETRIC_DEFAULT',
      keyUsage: 'ENCRYPT_DECRYPT',
      origin: 'AWS_KMS',
      description: 'Playground live test',
      multiRegion: false,
      lastUsed: null,
    });
    expect(customerKeys.keys.some((key) => key.keyId === created.keyId)).toBe(true);
    expect(awsKeys.keys.some((key) => key.keyId === created.keyId)).toBe(false);
    expect(tags.tags).toEqual({ team: 'payments' });
    expect(duplicate.status).toBe(409);
  });

  it('should change the policy, tags, rotation and aliases of a key', async () => {
    // Arrange
    const key = await createKey({ alias: uniqueName(NAME_PREFIX), policy: ROOT_POLICY });
    const secondAlias = `${uniqueName(NAME_PREFIX)}/second`;
    const policy = JSON.stringify({
      ...JSON.parse(ROOT_POLICY),
      Id: 'lc-kms-live',
    });

    // Act
    const policySave = await sendJson(keyPath(key.keyId, '/policy'), 'PUT', { policy });
    const savedPolicy = await readJson<{ policy: string }>(
      await app.request(keyPath(key.keyId, '/policy')),
    );
    const lockout = await sendJson(keyPath(key.keyId, '/policy'), 'PUT', {
      policy: JSON.stringify({ Version: '2012-10-17', Statement: [] }),
    });
    const tagsSave = await sendJson(keyPath(key.keyId, '/tags'), 'PUT', { tags: { env: 'dev' } });
    const rotationSave = await sendJson(keyPath(key.keyId, '/rotation'), 'PUT', {
      enabled: true,
      periodInDays: 180,
    });
    const rotateNow = await app.request(keyPath(key.keyId, '/rotations'), { method: 'POST' });
    const rotation = { rotation: await waitForRotation(key.keyId) };
    const aliasCreate = await sendJson(keyPath(key.keyId, '/aliases'), 'POST', {
      alias: secondAlias,
    });
    const aliases = await readJson<{ aliases: KeyAlias[] }>(
      await app.request(keyPath(key.keyId, '/aliases')),
    );
    const aliasDelete = await app.request(`/api/kms/aliases/${encodeURIComponent(secondAlias)}`, {
      method: 'DELETE',
    });

    // Assert
    expect(policySave.status).toBe(204);
    expect(JSON.parse(savedPolicy.policy)).toMatchObject({ Id: 'lc-kms-live' });
    expect(lockout.status).toBe(400);
    expect(tagsSave.status).toBe(204);
    expect(rotationSave.status).toBe(204);
    expect(rotateNow.status).toBe(204);
    expect(rotation.rotation).toMatchObject({
      enabled: true,
      periodInDays: 180,
      onDemandRotationStartDate: null,
    });
    expect(rotation.rotation.rotations.map((entry) => entry.rotationType)).toEqual(['ON_DEMAND']);
    expect(aliasCreate.status).toBe(201);
    expect(aliases.aliases.map((alias) => alias.name).sort()).toEqual(
      [...key.aliases, secondAlias].sort(),
    );
    expect(aliasDelete.status).toBe(204);
  });

  it('should disable, enable, schedule and cancel the deletion of a key', async () => {
    // Arrange
    const key = await createKey({ alias: uniqueName(NAME_PREFIX), policy: ROOT_POLICY });

    // Act
    const disable = await app.request(keyPath(key.keyId, '/disable'), { method: 'POST' });
    const disabled = await getKey(key.keyId);
    const enable = await app.request(keyPath(key.keyId, '/enable'), { method: 'POST' });
    const tooShort = await sendJson(keyPath(key.keyId, '/deletion'), 'POST', {
      pendingWindowInDays: 6,
    });
    const schedule = await sendJson(keyPath(key.keyId, '/deletion'), 'POST', {
      pendingWindowInDays: MIN_DELETION_WINDOW_DAYS,
    });
    const pending = await getKey(key.keyId);
    const tagWhilePending = await sendJson(keyPath(key.keyId, '/tags'), 'PUT', {
      tags: { env: 'dev' },
    });
    const cancel = await app.request(keyPath(key.keyId, '/deletion'), { method: 'DELETE' });
    const canceled = await getKey(key.keyId);

    // Assert
    expect(disable.status).toBe(204);
    expect(disabled.keyState).toBe('Disabled');
    expect(enable.status).toBe(204);
    expect(tooShort.status).toBe(400);
    expect(schedule.status).toBe(200);
    expect(pending.keyState).toBe('PendingDeletion');
    expect(pending.deletionDate).not.toBeNull();
    expect(tagWhilePending.status).toBe(409);
    expect(cancel.status).toBe(204);
    expect(canceled.keyState).toBe('Disabled');
  });

  it('should answer 404 for a key that does not exist', async () => {
    // Act
    const unknown = await app.request(keyPath('00000000-0000-4000-8000-000000000000'));
    const malformed = await app.request(keyPath('not-a-key'));

    // Assert
    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(404);
  });

  it('should refuse a save that was built from an older state', async () => {
    // Arrange
    const key = await createKey({
      alias: uniqueName(NAME_PREFIX),
      policy: ROOT_POLICY,
      tags: { team: 'payments' },
    });
    const KeyId = key.keyId;
    const { policy: loadedPolicy } = await readJson<{ policy: string }>(
      await app.request(keyPath(KeyId, '/policy')),
    );
    const loadedRotation = { enabled: true, periodInDays: 180 };
    await sendJson(keyPath(KeyId, '/rotation'), 'PUT', loadedRotation);
    const elsewhere = JSON.stringify({ ...JSON.parse(ROOT_POLICY), Id: 'changed-elsewhere' });
    await kms().send(new PutKeyPolicyCommand({ KeyId, Policy: elsewhere }));
    await kms().send(new DisableKeyRotationCommand({ KeyId }));
    await kms().send(
      new TagResourceCommand({ KeyId, Tags: [{ TagKey: 'added', TagValue: 'elsewhere' }] }),
    );

    // Act
    const policySave = await sendJson(keyPath(KeyId, '/policy'), 'PUT', {
      policy: ROOT_POLICY,
      loaded: loadedPolicy,
    });
    const rotationSave = await sendJson(keyPath(KeyId, '/rotation'), 'PUT', {
      enabled: true,
      periodInDays: 200,
      loaded: loadedRotation,
    });
    const tagsSave = await sendJson(keyPath(KeyId, '/tags'), 'PUT', {
      tags: { team: 'orders' },
      loaded: { team: 'payments' },
    });

    // Assert
    expect([policySave.status, rotationSave.status, tagsSave.status]).toEqual([409, 409, 204]);
    const { Policy } = await kms().send(new GetKeyPolicyCommand({ KeyId }));
    expect(JSON.parse(Policy ?? '')).toEqual(JSON.parse(elsewhere));
    const status = await kms().send(new GetKeyRotationStatusCommand({ KeyId }));
    expect(status.KeyRotationEnabled).toBe(false);
    const { Tags } = await kms().send(new ListResourceTagsCommand({ KeyId }));
    expect(Tags).toHaveLength(2);
    expect(Tags).toEqual(
      expect.arrayContaining([
        { TagKey: 'team', TagValue: 'orders' },
        { TagKey: 'added', TagValue: 'elsewhere' },
      ]),
    );
  });

  it('should refuse to change an AWS managed key', async () => {
    // Arrange
    await createAwsManagedKey();
    const { keys } = await readJson<{ keys: KeySummary[] }>(
      await app.request('/api/kms/keys?manager=aws'),
    );
    const keyId = keys[0]?.keyId ?? 'no AWS managed key';

    // Act
    const response = await sendJson(keyPath(keyId, '/tags'), 'PUT', {
      tags: { 'lc-kms-live': 'refused' },
    });
    const tags = await readJson<{ tags: Record<string, string> }>(
      await app.request(keyPath(keyId, '/tags')),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(await readJson<{ error: { code: string } }>(response)).toMatchObject({
      error: { code: 'AccessDeniedException' },
    });
    expect(tags.tags).not.toHaveProperty('lc-kms-live');
  });
});
