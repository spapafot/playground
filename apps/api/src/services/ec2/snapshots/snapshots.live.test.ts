import { CreateVolumeCommand, DeleteSnapshotCommand } from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  EBS_TEST_PREFIX,
  TEST_ZONE,
  deleteTestVolumes,
  getSeedClient,
  waitFor,
} from '../volumes/ebs-live-helpers.js';
import type { SnapshotSummary } from './snapshots-service.js';

const app = liveApp();
const createdVolumeIds: string[] = [];
const createdSnapshotIds: string[] = [];

function post(path: string, body: unknown) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function getSnapshot(snapshotId: string): Promise<SnapshotSummary> {
  const response = await app.request(`/api/ec2/snapshots/${snapshotId}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { snapshot: SnapshotSummary }).snapshot;
}

async function listSnapshots(scope: string): Promise<SnapshotSummary[]> {
  const response = await app.request(`/api/ec2/snapshots?scope=${scope}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { snapshots: SnapshotSummary[] }).snapshots;
}

afterAll(async () => {
  for (const snapshotId of createdSnapshotIds) {
    await getSeedClient()
      .send(new DeleteSnapshotCommand({ SnapshotId: snapshotId }))
      .catch(() => undefined);
  }
  await deleteTestVolumes(createdVolumeIds);
});

describeLive('EC2 snapshots against the emulator', () => {
  it('should snapshot a volume, copy the snapshot and delete both', async () => {
    const name = uniqueName(EBS_TEST_PREFIX);
    const volume = await getSeedClient().send(
      new CreateVolumeCommand({
        AvailabilityZone: TEST_ZONE,
        Size: 1,
        VolumeType: 'gp3',
        Encrypted: true,
        TagSpecifications: [{ ResourceType: 'volume', Tags: [{ Key: 'Name', Value: name }] }],
      }),
    );
    const volumeId = volume.VolumeId ?? '';
    createdVolumeIds.push(volumeId);

    const created = await post('/api/ec2/snapshots', {
      resourceType: 'volume',
      volumeId,
      description: 'Playground live test',
      tags: [{ key: 'Name', value: name }],
    });
    expect(created.status).toBe(201);
    const [snapshot] = ((await created.json()) as { snapshots: SnapshotSummary[] }).snapshots;
    const snapshotId = snapshot?.snapshotId ?? '';
    createdSnapshotIds.push(snapshotId);
    const completed = await waitFor(
      () => getSnapshot(snapshotId),
      (current) => current.state === 'completed',
    );
    expect(completed).toMatchObject({
      name,
      volumeId,
      volumeSizeGiB: 1,
      description: 'Playground live test',
      encrypted: true,
      progress: '100%',
    });
    expect((await listSnapshots('self')).map((item) => item.snapshotId)).toContain(snapshotId);

    const copied = await post(`/api/ec2/snapshots/${snapshotId}/copy`, {
      description: `[Copied ${snapshotId} from us-east-1] Playground live test`,
      tags: [{ key: 'Name', value: `${name}-copy` }],
    });
    expect(copied.status).toBe(201);
    const { snapshotId: copyId } = (await copied.json()) as { snapshotId: string };
    createdSnapshotIds.push(copyId);
    const copy = await waitFor(
      () => getSnapshot(copyId),
      (current) => current.state === 'completed',
    );
    expect(copy).toMatchObject({ name: `${name}-copy`, encrypted: true });

    for (const id of [snapshotId, copyId]) {
      const deleted = await app.request(`/api/ec2/snapshots/${id}`, { method: 'DELETE' });
      expect(deleted.status).toBe(204);
    }
    const missing = await app.request(`/api/ec2/snapshots/${snapshotId}`);
    expect(missing.status).toBe(404);
  });

  it('should list the AMI snapshots as the public scope', async () => {
    const snapshots = await listSnapshots('public');

    expect(snapshots.length).toBeGreaterThan(0);
    expect(snapshots.every((snapshot) => snapshot.ownerAlias === 'amazon')).toBe(true);
  });
});
