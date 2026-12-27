import { CreateKeyCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { UserPoolReplica } from './replicas-service.js';

const PREFIX = 'lc-cog-replica';
const REPLICA_REGION = 'eu-west-1';
const POLL_INTERVAL_MS = 500;
const POLL_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 60_000;

/** Cognito may use the key only when the key's policy says so. */
const KEY_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'kms:*',
      Resource: '*',
    },
    {
      Effect: 'Allow',
      Principal: { Service: 'cognito-idp.amazonaws.com' },
      Action: ['kms:DescribeKey', 'kms:Decrypt', 'kms:GenerateDataKey*', 'kms:ReEncrypt*'],
      Resource: '*',
    },
  ],
});

describeLive('Cognito replicas (live emulator)', () => {
  const config = loadConfig();
  const kms = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'cognito-live-kms',
    (base) => new KMSClient(base),
  );
  let poolId = '';
  // The setup gives the pool a domain, which goes with the pool
  let domain = '';
  let kmsKeyArn = '';

  function send(method: string, path: string, body?: unknown): Promise<Response> {
    return Promise.resolve(
      liveApp().request(`/api/cognito/user-pools/${poolId}${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }

  function deletePool(): Promise<Response> {
    return send('DELETE', `?domain=${domain}`);
  }

  async function listReplicas(): Promise<UserPoolReplica[]> {
    const response = await send('GET', '/replicas');
    return ((await response.json()) as { replicas: UserPoolReplica[] }).replicas;
  }

  async function waitForReplica(status: UserPoolReplica['status'] | undefined): Promise<void> {
    await expect
      .poll(
        async () =>
          (await listReplicas()).find(({ regionName }) => regionName === REPLICA_REGION)?.status,
        { interval: POLL_INTERVAL_MS, timeout: POLL_TIMEOUT_MS },
      )
      .toBe(status);
  }

  beforeAll(async () => {
    const { KeyMetadata } = await kms().send(
      new CreateKeyCommand({ Description: PREFIX, MultiRegion: true, Policy: KEY_POLICY }),
    );
    kmsKeyArn = KeyMetadata?.Arn ?? '';
    const response = await liveApp().request('/api/cognito/user-pools/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationType: 'machine-to-machine',
        applicationName: uniqueName(PREFIX),
        signInIdentifiers: [],
        selfRegistration: false,
        requiredAttributes: [],
      }),
    });
    poolId = ((await response.json()) as { userPool: { id: string } }).userPool.id;
    const detail = (await (await send('GET', '')).json()) as { userPool: { domain: string } };
    domain = detail.userPool.domain;
  });

  afterAll(async () => {
    expect((await deletePool()).status).toBe(204);
    await kms().send(new ScheduleKeyDeletionCommand({ KeyId: kmsKeyArn, PendingWindowInDays: 7 }));
  });

  it('should refuse a replica before the pool has a customer managed key', async () => {
    expect(await listReplicas()).toEqual([
      {
        regionName: 'us-east-1',
        status: 'ACTIVE',
        role: 'PRIMARY',
        userPoolArn: `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${poolId}`,
      },
    ]);

    const response = await send('POST', '/replicas', { regionName: REPLICA_REGION });

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain('customer-managed KMS key');
  });

  it(
    'should create, activate, deactivate and delete a replica',
    async () => {
      const encrypted = await send('PUT', '/encryption', {
        keyType: 'CUSTOMER_MANAGED_KEY',
        kmsKeyArn,
      });
      expect(encrypted.status).toBe(204);

      const created = await send('POST', '/replicas', { regionName: REPLICA_REGION });
      expect(created.status).toBe(201);
      await waitForReplica('INACTIVE');

      expect(
        (await send('PATCH', `/replicas/${REPLICA_REGION}`, { status: 'ACTIVE' })).status,
      ).toBe(204);
      await waitForReplica('ACTIVE');
      // Neither an active replica nor a pool with replicas can be deleted
      expect((await send('DELETE', `/replicas/${REPLICA_REGION}`)).status).toBe(400);
      const refused = await deletePool();
      expect(refused.status).toBe(400);
      expect(await refused.text()).toContain('Delete the replicas of the user pool');
      expect((await (await send('GET', '')).json()) as unknown).toMatchObject({
        userPool: { domain },
      });

      expect(
        (await send('PATCH', `/replicas/${REPLICA_REGION}`, { status: 'INACTIVE' })).status,
      ).toBe(204);
      expect((await send('DELETE', `/replicas/${REPLICA_REGION}`)).status).toBe(204);
      await waitForReplica(undefined);
    },
    TEST_TIMEOUT_MS,
  );
});
