import { ECRClient, PutRegistryScanningConfigurationCommand } from '@aws-sdk/client-ecr';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { ociImageArchive } from '../test-archives.js';
import type {
  RegistryScanning,
  Replication,
  ReplicationStatus,
} from './registry-settings-service.js';

const NAME_PREFIX = 'lc-ecr-registry';
const REPLICATION_WAIT = { timeout: 15_000, interval: 250 };
// Another account, for which the emulator records only the status: a copy in another Region of
// this account would stay behind, as the API reaches one Region
const DESTINATION = { region: 'eu-west-1', registryId: '111122223333' };

const app = liveApp();
const createdRepositories: string[] = [];

function send(path: string, method: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(`/api/ecr${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

async function read<T>(path: string): Promise<T> {
  return (await (await send(path, 'GET')).json()) as T;
}

async function readScanning(): Promise<RegistryScanning> {
  return (await read<{ scanning: RegistryScanning }>('/registry/scanning')).scanning;
}

async function readReplication(): Promise<Replication> {
  return (await read<{ replication: Replication }>('/registry/replication')).replication;
}

async function saveScanning(scanning: Partial<RegistryScanning>): Promise<Response> {
  return send('/registry/scanning', 'PUT', { ...scanning, loaded: await readScanning() });
}

async function saveReplication(rules: unknown[]): Promise<Response> {
  const { rules: loaded } = await readReplication();
  return send('/registry/replication', 'PUT', { rules, loaded });
}

async function createRepository(): Promise<string> {
  const name = uniqueName(NAME_PREFIX);
  expect((await send('/repositories', 'POST', { name, tagMutability: 'MUTABLE' })).status).toBe(
    201,
  );
  createdRepositories.push(name);
  return name;
}

// A registry has one of each setting, so the tests put back what they found
let scanningBefore: RegistryScanning | undefined;
let replicationBefore: Replication | undefined;

beforeAll(async () => {
  try {
    scanningBefore = await readScanning();
    replicationBefore = await readReplication();
  } catch {
    // Without an emulator the tests are skipped, and nothing needs restoring
  }
});

afterAll(async () => {
  if (scanningBefore) {
    // A save keeps the filters for manual scans, except for enhanced scanning, which has none
    await saveScanning({ scanType: 'ENHANCED' });
    await saveScanning(scanningBefore);
  }
  if (replicationBefore) await saveReplication(replicationBefore.rules);
  for (const name of createdRepositories) await send(`/repositories/${name}`, 'DELETE');
});

describeLive('ECR registry settings against the emulator', () => {
  it('should store, return and delete the registry policy', async () => {
    // Arrange
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowReplication',
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::111122223333:root' },
          Action: ['ecr:CreateRepository', 'ecr:ReplicateImage'],
          Resource: 'arn:aws:ecr:us-east-1:000000000000:repository/*',
        },
      ],
    });

    // Act
    const put = await send('/registry/policy', 'PUT', { policy, loaded: null });
    const stored = await read<{ policy: string }>('/registry/policy');
    const refusedSave = await send('/registry/policy', 'PUT', { policy, loaded: null });
    const refusedDelete = await send('/registry/policy', 'DELETE', { loaded: null });
    const deleted = await send('/registry/policy', 'DELETE', { loaded: stored.policy });
    const afterDelete = await read<{ policy: string | null }>('/registry/policy');

    // Assert
    expect(put.status).toBe(204);
    expect(JSON.parse(stored.policy)).toEqual(JSON.parse(policy));
    expect([refusedSave.status, refusedDelete.status]).toEqual([409, 409]);
    expect(deleted.status).toBe(204);
    expect(afterDelete.policy).toBeNull();
  });

  it('should scan the repositories that a registry filter matches on push', async () => {
    // Arrange
    const name = await createRepository();

    // Act
    const put = await saveScanning({ scanType: 'BASIC', scanOnPushFilters: [name] });

    // Assert
    expect(put.status).toBe(204);
    expect(await readScanning()).toEqual({
      scanType: 'BASIC',
      continuousScanFilters: [],
      scanOnPushFilters: [name],
      manualScanFilters: [],
    });
    expect(await read(`/repositories/${name}/scan-settings`)).toEqual({
      scanSettings: { scanFrequency: 'SCAN_ON_PUSH', appliedFilters: [name] },
    });
  });

  it('should keep a filter for manual scans that was set elsewhere, and refuse an old state', async () => {
    // Arrange
    const config = loadConfig();
    const getClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
      'ecr-live-scanning',
      (baseConfig) => new ECRClient(baseConfig),
    );
    const loadedBefore = await readScanning();
    await getClient().send(
      new PutRegistryScanningConfigurationCommand({
        scanType: 'BASIC',
        rules: [
          {
            scanFrequency: 'MANUAL',
            repositoryFilters: [{ filter: `${NAME_PREFIX}*`, filterType: 'WILDCARD' }],
          },
        ],
      }),
    );

    // Act
    const refused = await send('/registry/scanning', 'PUT', {
      scanType: 'BASIC',
      loaded: loadedBefore,
    });
    const saved = await saveScanning({ scanType: 'BASIC', scanOnPushFilters: ['web'] });

    // Assert
    expect(refused.status).toBe(409);
    expect(saved.status).toBe(204);
    expect(await readScanning()).toMatchObject({
      scanOnPushFilters: ['web'],
      manualScanFilters: [`${NAME_PREFIX}*`],
    });
  });

  it('should report a new image as replicated by a matching rule', async () => {
    // Arrange
    const name = await createRepository();
    const rules = [{ destinations: [DESTINATION], prefixFilters: [name] }];
    expect((await saveReplication(rules)).status).toBe(204);
    const image = ociImageArchive({ refName: 'latest', layers: [name] });

    // Act
    await app.request(`/api/ecr/repositories/${name}/images/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-tar' },
      body: image.archive,
    });

    // Assert
    await vi.waitFor(async () => {
      const { replicationStatuses } = await read<{ replicationStatuses: ReplicationStatus[] }>(
        `/repositories/${name}/images/${encodeURIComponent(image.manifestDigest)}/replication`,
      );
      expect(replicationStatuses).toEqual([
        { ...DESTINATION, status: 'COMPLETE', failureCode: null },
      ]);
    }, REPLICATION_WAIT);
  });

  it('should answer 400 for a replication rule to the same Region', async () => {
    const registryId = replicationBefore?.registryId ?? '';
    const rules = [{ destinations: [{ region: 'us-east-1', registryId }] }];
    expect((await saveReplication(rules)).status).toBe(400);
  });
});
