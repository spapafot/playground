import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ExportRecordSummary } from './exports-service.js';

const NAME_PREFIX = 'lc-ls-snap';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const created = {
  instances: [] as string[],
  disks: [] as string[],
  instanceSnapshots: [] as string[],
  diskSnapshots: [] as string[],
};

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function expectStatus(response: Response, status: number): Promise<void> {
  expect(response.status, await response.clone().text()).toBe(status);
}

async function waitForState(path: string, key: string, state: string): Promise<void> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const body = (await (await send(path)).json()) as Record<string, { state?: string }>;
    if (body[key]?.state === state) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`${path} did not reach ${state}`);
}

async function listExports(): Promise<ExportRecordSummary[]> {
  return ((await (await send('/exports')).json()) as { exportRecords: ExportRecordSummary[] })
    .exportRecords;
}

describeLive('Lightsail snapshot exports against the emulator', () => {
  afterAll(async () => {
    for (const name of created.instanceSnapshots) {
      await send(`/instance-snapshots/${name}`, 'DELETE');
    }
    for (const name of created.diskSnapshots) await send(`/disk-snapshots/${name}`, 'DELETE');
    for (const name of created.instances) await send(`/instances/${name}`, 'DELETE');
    for (const name of created.disks) await send(`/disks/${name}`, 'DELETE');
  });

  // Export records cannot be deleted, so this test makes exactly two: one per source type
  it('should export an instance snapshot and a disk snapshot to EC2', async () => {
    // Arrange
    const instanceName = uniqueName(`${NAME_PREFIX}-web`);
    const diskName = uniqueName(`${NAME_PREFIX}-data`);
    const instanceSnapshot = uniqueName(`${NAME_PREFIX}-image`);
    const diskSnapshot = uniqueName(`${NAME_PREFIX}-volume`);
    await expectStatus(
      await send('/instances', 'POST', {
        instanceNames: [instanceName],
        availabilityZone: 'us-east-1a',
        blueprintId: 'ubuntu_24_04',
        bundleId: 'nano_3_0',
      }),
      201,
    );
    created.instances.push(instanceName);
    await expectStatus(
      await send('/disks', 'POST', { diskName, availabilityZone: 'us-east-1a', sizeInGb: 8 }),
      201,
    );
    created.disks.push(diskName);
    await waitForState(`/instances/${instanceName}`, 'instance', 'running');
    await waitForState(`/disks/${diskName}`, 'disk', 'available');
    await expectStatus(
      await send(`/instances/${instanceName}/snapshots`, 'POST', {
        snapshotName: instanceSnapshot,
      }),
      201,
    );
    created.instanceSnapshots.push(instanceSnapshot);
    await expectStatus(
      await send(`/disks/${diskName}/snapshots`, 'POST', { snapshotName: diskSnapshot }),
      201,
    );
    created.diskSnapshots.push(diskSnapshot);
    await waitForState(`/instance-snapshots/${instanceSnapshot}`, 'instanceSnapshot', 'available');
    await waitForState(`/disk-snapshots/${diskSnapshot}`, 'snapshot', 'completed');

    // Act
    const instanceExport = await send(`/snapshots/${instanceSnapshot}/export`, 'POST');
    const diskExport = await send(`/snapshots/${diskSnapshot}/export`, 'POST');
    const started = (await instanceExport.clone().json()) as {
      exportRecord: ExportRecordSummary | null;
    };
    const missing = await send(`/snapshots/${uniqueName(NAME_PREFIX)}/export`, 'POST');
    const deadline = Date.now() + STATE_TIMEOUT_MS;
    let records = await listExports();
    while (
      Date.now() < deadline &&
      records.some(
        (record) =>
          [instanceSnapshot, diskSnapshot].includes(record.sourceName ?? '') &&
          record.state !== 'Succeeded',
      )
    ) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      records = await listExports();
    }

    // Assert
    expect([instanceExport.status, diskExport.status, missing.status]).toEqual([201, 201, 404]);
    expect(started.exportRecord).toMatchObject({ sourceName: instanceSnapshot });
    expect(records.find((record) => record.sourceName === instanceSnapshot)).toMatchObject({
      state: 'Succeeded',
      sourceType: 'InstanceSnapshot',
      fromResourceName: instanceName,
      fromBlueprintId: 'ubuntu_24_04',
      destinationService: 'ec2',
      destinationId: expect.stringMatching(/^ami-/),
    });
    expect(records.find((record) => record.sourceName === diskSnapshot)).toMatchObject({
      state: 'Succeeded',
      sourceType: 'DiskSnapshot',
      fromResourceName: diskName,
      sizeInGb: 8,
      destinationId: expect.stringMatching(/^vol-/),
    });
  });
});
