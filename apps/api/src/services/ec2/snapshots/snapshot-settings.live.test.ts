import {
  CreateVolumeCommand,
  DeleteSnapshotCommand,
  DeregisterImageCommand,
  ModifySnapshotAttributeCommand,
  UnlockSnapshotCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  EBS_TEST_PREFIX,
  TEST_ZONE,
  deleteTestVolumes,
  getSeedClient,
  waitFor,
} from '../volumes/ebs-live-helpers.js';
import type { VolumeSummary } from '../volumes/volumes-service.js';
import type {
  FastSnapshotRestore,
  SnapshotLock,
  SnapshotPermissions,
} from './snapshot-settings-service.js';
import type { SnapshotSummary } from './snapshots-service.js';

const SHARED_ACCOUNT = '111122223333';
const NEW_ACCOUNT = '444455556666';
const ELSEWHERE_ACCOUNT = '777788889999';

const app = liveApp();
const volumeIds: string[] = [];
const imageIds: string[] = [];
let snapshotId = '';

async function call<Body>(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
}

const settingUrl = (setting: string) => `/api/ec2/snapshots/${snapshotId}/${setting}`;

describeLive('EC2 snapshot settings against the emulator', () => {
  beforeAll(async () => {
    const volume = await getSeedClient().send(
      new CreateVolumeCommand({ AvailabilityZone: TEST_ZONE, Size: 2, VolumeType: 'gp3' }),
    );
    volumeIds.push(volume.VolumeId ?? '');
    const created = await call<{ snapshots: SnapshotSummary[] }>('/api/ec2/snapshots', 'POST', {
      resourceType: 'volume',
      volumeId: volume.VolumeId,
      tags: [{ key: 'Name', value: uniqueName(EBS_TEST_PREFIX) }],
    });
    snapshotId = created.body.snapshots[0]?.snapshotId ?? '';
    await waitFor(
      async () =>
        (await call<{ snapshot: SnapshotSummary }>(`/api/ec2/snapshots/${snapshotId}`)).body
          .snapshot,
      (snapshot) => snapshot.state === 'completed',
    );
  });

  afterAll(async () => {
    const client = getSeedClient();
    for (const imageId of imageIds) {
      await client.send(new DeregisterImageCommand({ ImageId: imageId })).catch(() => undefined);
    }
    await client.send(new UnlockSnapshotCommand({ SnapshotId: snapshotId })).catch(() => undefined);
    await client.send(new DeleteSnapshotCommand({ SnapshotId: snapshotId })).catch(() => undefined);
    await deleteTestVolumes(volumeIds);
  });

  it('should share the snapshot and stop sharing it', async () => {
    const shared = await call(settingUrl('permissions'), 'PATCH', {
      addedAccountIds: [SHARED_ACCOUNT],
    });
    expect(shared.status).toBe(204);
    const read = await call<{ permissions: SnapshotPermissions }>(settingUrl('permissions'));
    expect(read.body.permissions).toEqual({ public: false, accountIds: [SHARED_ACCOUNT] });

    await call(settingUrl('permissions'), 'PATCH', { removedAccountIds: [SHARED_ACCOUNT] });
    const cleared = await call<{ permissions: SnapshotPermissions }>(settingUrl('permissions'));
    expect(cleared.body.permissions).toEqual({ public: false, accountIds: [] });
  });

  it('should replace an account in one save and leave a change made elsewhere', async () => {
    await call(settingUrl('permissions'), 'PATCH', { addedAccountIds: [SHARED_ACCOUNT] });
    await getSeedClient().send(
      new ModifySnapshotAttributeCommand({
        SnapshotId: snapshotId,
        Attribute: 'createVolumePermission',
        CreateVolumePermission: { Add: [{ UserId: ELSEWHERE_ACCOUNT }] },
      }),
    );

    const replaced = await call(settingUrl('permissions'), 'PATCH', {
      addedAccountIds: [NEW_ACCOUNT],
      removedAccountIds: [SHARED_ACCOUNT],
    });

    expect(replaced.status).toBe(204);
    const read = await call<{ permissions: SnapshotPermissions }>(settingUrl('permissions'));
    expect(read.body.permissions.accountIds.sort()).toEqual([NEW_ACCOUNT, ELSEWHERE_ACCOUNT]);
    await call(settingUrl('permissions'), 'PATCH', {
      removedAccountIds: [NEW_ACCOUNT, ELSEWHERE_ACCOUNT],
    });
  });

  it('should refuse to delete a locked snapshot until it is unlocked', async () => {
    const locked = await call(settingUrl('lock'), 'PUT', { mode: 'governance', durationDays: 1 });
    expect(locked.status).toBe(204);
    const read = await call<{ lock: SnapshotLock | null }>(settingUrl('lock'));
    expect(read.body.lock).toMatchObject({ state: 'governance', durationDays: 1 });

    const refused = await call<{ error: { message: string } }>(
      `/api/ec2/snapshots/${snapshotId}`,
      'DELETE',
    );
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.body.error.message).toMatch(/lock/i);

    expect((await call(settingUrl('lock'), 'DELETE')).status).toBe(204);
    const unlocked = await call<{ lock: SnapshotLock | null }>(settingUrl('lock'));
    expect(unlocked.body.lock).toBeNull();
  });

  it('should enable fast restore in a zone and disable it again', async () => {
    const readZones = async () =>
      (await call<{ fastRestores: FastSnapshotRestore[] }>(settingUrl('fast-restores'))).body
        .fastRestores;
    const enabled = await call(settingUrl('fast-restores'), 'PATCH', {
      enabledZones: [TEST_ZONE],
    });
    expect(enabled.status).toBe(204);
    await waitFor(readZones, (zones) => zones.some((zone) => zone.state === 'enabled'));

    await call(settingUrl('fast-restores'), 'PATCH', { disabledZones: [TEST_ZONE] });
    const zones = await waitFor(readZones, (items) =>
      items.every((zone) => zone.state === 'disabled'),
    );
    expect(zones.map((zone) => zone.availabilityZone)).toEqual([TEST_ZONE]);
  });

  it('should create a volume and an AMI from the snapshot', async () => {
    const created = await call<{ volume: VolumeSummary }>('/api/ec2/volumes', 'POST', {
      snapshotId,
      volumeType: 'gp3',
      sizeGiB: 3,
      availabilityZone: TEST_ZONE,
    });
    expect(created.status).toBe(201);
    volumeIds.push(created.body.volume.volumeId);
    expect(created.body.volume).toMatchObject({ snapshotId, sizeGiB: 3 });

    const image = await call<{ imageId: string }>(settingUrl('image'), 'POST', {
      name: uniqueName(EBS_TEST_PREFIX),
      architecture: 'x86_64',
      rootDeviceName: '/dev/sda1',
      volumeType: 'gp3',
      sizeGiB: 3,
      deleteOnTermination: true,
    });
    expect(image.status).toBe(201);
    imageIds.push(image.body.imageId);
    const read = await call<{ image: { blockDevices: Array<{ snapshotId: string | null }> } }>(
      `/api/ec2/images/${image.body.imageId}`,
    );
    expect(read.body.image.blockDevices[0]?.snapshotId).toBe(snapshotId);
    await getSeedClient().send(new DeregisterImageCommand({ ImageId: image.body.imageId }));
  });

  it('should archive the snapshot and restore it for some days, then for good', async () => {
    const readSnapshot = async () =>
      (await call<{ snapshot: SnapshotSummary }>(`/api/ec2/snapshots/${snapshotId}`)).body.snapshot;
    expect((await call(settingUrl('archive'), 'POST')).status).toBe(204);
    await waitFor(readSnapshot, (snapshot) => snapshot.storageTier === 'archive');

    expect((await call(settingUrl('restore'), 'POST', { temporaryDays: 7 })).status).toBe(204);
    const temporary = await waitFor(readSnapshot, (snapshot) =>
      Boolean(snapshot.tiering?.restoreExpiryTime),
    );
    expect(temporary.tiering?.status).toMatch(/^temporary-restore/);

    expect((await call(settingUrl('restore'), 'POST', {})).status).toBe(204);
    const permanent = await waitFor(
      readSnapshot,
      (snapshot) => snapshot.storageTier === 'standard',
    );
    expect(permanent.tiering?.status).toMatch(/^permanent-restore/);
  });
});
