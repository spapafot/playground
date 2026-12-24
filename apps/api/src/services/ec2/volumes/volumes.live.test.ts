import { DeleteSnapshotCommand } from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { SnapshotSummary } from '../snapshots/snapshots-service.js';
import {
  EBS_TEST_PREFIX,
  TEST_ZONE,
  deleteTestVolumes,
  getSeedClient,
  launchTestInstance,
  terminateTestInstance,
  waitFor,
} from './ebs-live-helpers.js';
import type {
  InstanceOption,
  VolumeModificationSummary,
  VolumeSummary,
} from './volumes-service.js';

const app = liveApp();
const createdVolumeIds: string[] = [];
const createdInstanceIds: string[] = [];
const createdSnapshotIds: string[] = [];

function send(path: string, method: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getVolume(volumeId: string): Promise<VolumeSummary> {
  const response = await app.request(`/api/ec2/volumes/${volumeId}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { volume: VolumeSummary }).volume;
}

async function createVolume(name: string): Promise<VolumeSummary> {
  const response = await send('/api/ec2/volumes', 'POST', {
    volumeType: 'gp3',
    sizeGiB: 1,
    availabilityZone: TEST_ZONE,
    tags: [{ key: 'Name', value: name }],
  });
  expect(response.status).toBe(201);
  const { volume } = (await response.json()) as { volume: VolumeSummary };
  createdVolumeIds.push(volume.volumeId);
  return waitFor(
    () => getVolume(volume.volumeId),
    (current) => current.state === 'available',
  );
}

afterAll(async () => {
  for (const snapshotId of createdSnapshotIds) {
    await getSeedClient()
      .send(new DeleteSnapshotCommand({ SnapshotId: snapshotId }))
      .catch(() => undefined);
  }
  for (const instanceId of createdInstanceIds) await terminateTestInstance(instanceId);
  await deleteTestVolumes(createdVolumeIds);
});

describeLive('EC2 volumes against the emulator', () => {
  it('should create, modify and delete a volume', async () => {
    const name = uniqueName(EBS_TEST_PREFIX);
    const created = await createVolume(name);

    const listed = await app.request('/api/ec2/volumes');
    const { volumes } = (await listed.json()) as { volumes: VolumeSummary[] };
    expect(volumes.find((volume) => volume.volumeId === created.volumeId)).toMatchObject({
      name,
      volumeType: 'gp3',
      sizeGiB: 1,
      iops: 3000,
      throughput: 125,
      snapshotId: null,
      status: { status: 'ok' },
    });

    const modified = await send(`/api/ec2/volumes/${created.volumeId}`, 'PATCH', { sizeGiB: 2 });
    expect(modified.status).toBe(200);
    const modifications = await waitFor(
      async () => {
        const response = await app.request(`/api/ec2/volumes/${created.volumeId}/modifications`);
        return ((await response.json()) as { modifications: VolumeModificationSummary[] })
          .modifications;
      },
      (items) => items[0]?.state === 'completed',
    );
    expect(modifications[0]).toMatchObject({ originalSizeGiB: 1, targetSizeGiB: 2, progress: 100 });
    expect((await getVolume(created.volumeId)).sizeGiB).toBe(2);

    const deleted = await send(`/api/ec2/volumes/${created.volumeId}`, 'DELETE');
    expect(deleted.status).toBe(204);
    const missing = await app.request(`/api/ec2/volumes/${created.volumeId}`);
    expect(missing.status).toBe(404);
  });

  it('should list no modifications for a volume that was never modified', async () => {
    const created = await createVolume(uniqueName(EBS_TEST_PREFIX));

    const response = await app.request(`/api/ec2/volumes/${created.volumeId}/modifications`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ modifications: [] });
  });

  it('should attach a volume, snapshot the instance and detach it again', async () => {
    const name = uniqueName(EBS_TEST_PREFIX);
    const instanceId = await launchTestInstance(name);
    createdInstanceIds.push(instanceId);
    const volume = await createVolume(name);

    const options = await app.request(
      `/api/ec2/volumes/instance-options?availabilityZone=${TEST_ZONE}`,
    );
    const { instances } = (await options.json()) as { instances: InstanceOption[] };
    const option = instances.find((instance) => instance.instanceId === instanceId);
    expect(option).toMatchObject({ name, state: 'running', availabilityZone: TEST_ZONE });

    const attached = await send(`/api/ec2/volumes/${volume.volumeId}/attach`, 'POST', {
      instanceId,
      device: '/dev/sdf',
    });
    expect(attached.status).toBe(204);
    const inUse = await waitFor(
      () => getVolume(volume.volumeId),
      (current) => current.attachments[0]?.state === 'attached',
    );
    expect(inUse.attachments[0]).toMatchObject({
      instanceId,
      instanceName: name,
      instanceState: 'running',
      device: '/dev/sdf',
      isRootDevice: false,
    });
    const deleteAttached = await send(`/api/ec2/volumes/${volume.volumeId}`, 'DELETE');
    expect(deleteAttached.status).toBe(409);

    const listed = await app.request('/api/ec2/volumes');
    const { volumes } = (await listed.json()) as { volumes: VolumeSummary[] };
    const root = volumes.find((item) =>
      item.attachments.some(
        (attachment) => attachment.instanceId === instanceId && attachment.isRootDevice,
      ),
    );
    expect(root?.state).toBe('in-use');

    const snapshotted = await send('/api/ec2/snapshots', 'POST', {
      resourceType: 'instance',
      instanceId,
      excludeRootVolume: true,
      copyTagsFromSource: true,
    });
    expect(snapshotted.status).toBe(201);
    const { snapshots } = (await snapshotted.json()) as { snapshots: SnapshotSummary[] };
    createdSnapshotIds.push(...snapshots.map((snapshot) => snapshot.snapshotId));
    expect(snapshots.map((snapshot) => snapshot.volumeId)).toEqual([volume.volumeId]);

    const detached = await send(`/api/ec2/volumes/${volume.volumeId}/detach`, 'POST', {});
    expect(detached.status).toBe(204);
    const available = await waitFor(
      () => getVolume(volume.volumeId),
      (current) => current.state === 'available',
    );
    expect(available.attachments).toEqual([]);
  });

  it('should copy a volume with a larger size and keep auto-enabled I/O', async () => {
    const name = uniqueName(EBS_TEST_PREFIX);
    const source = await createVolume(name);

    const copied = await send(`/api/ec2/volumes/${source.volumeId}/copy`, 'POST', {
      volumeType: 'gp3',
      sizeGiB: 2,
      tags: [{ key: 'Name', value: `${name}-copy` }],
    });
    expect(copied.status).toBe(201);
    const { volume } = (await copied.json()) as { volume: VolumeSummary };
    createdVolumeIds.push(volume.volumeId);
    const copy = await waitFor(
      () => getVolume(volume.volumeId),
      (current) => current.state === 'available',
    );
    expect(copy).toMatchObject({
      name: `${name}-copy`,
      volumeType: 'gp3',
      sizeGiB: 2,
      sourceVolumeId: source.volumeId,
      availabilityZone: TEST_ZONE,
    });

    const attributeUrl = `/api/ec2/volumes/${volume.volumeId}/auto-enable-io`;
    const before = await app.request(attributeUrl);
    expect(await before.json()).toEqual({ autoEnableIo: false });
    expect((await send(attributeUrl, 'PUT', { autoEnableIo: true })).status).toBe(204);
    const after = await app.request(attributeUrl);
    expect(await after.json()).toEqual({ autoEnableIo: true });
  });
});
