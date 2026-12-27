import { afterAll, expect, it } from 'vitest';
import { describeLive, emulatorHost, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { BucketObjectListing } from './bucket-objects-service.js';
import type { BucketAccessKey, BucketSummary, CreatedBucketAccessKey } from './buckets-service.js';
import type { MetricSeries } from '../../cloudwatch/metrics/metrics-service.js';
import type { AutoSnapshot } from '../auto-snapshots/auto-snapshots-service.js';
import type { DiskSnapshotSummary } from './disk-snapshots-service.js';
import type { DiskSummary } from './disks-service.js';

const NAME_PREFIX = 'lc-ls-st';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const created = {
  buckets: [] as string[],
  disks: [] as string[],
  diskSnapshots: [] as string[],
  instances: [] as string[],
};

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status, path).toBe(200);
  return (await response.json()) as Body;
}

async function waitFor<Resource extends { state: string }>(
  read: () => Promise<Resource>,
  state: string,
): Promise<Resource> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const resource = await read();
    if (resource.state === state || Date.now() > deadline) return resource;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

const getDisk = async (name: string) =>
  (await readJson<{ disk: DiskSummary }>(`/disks/${name}`)).disk;
const getDiskSnapshot = async (name: string) =>
  (await readJson<{ snapshot: DiskSnapshotSummary }>(`/disk-snapshots/${name}`)).snapshot;
const getBucket = async (name: string) =>
  (await readJson<{ bucket: BucketSummary }>(`/buckets/${name}`)).bucket;

async function createBucket(bucketName: string): Promise<BucketSummary> {
  const response = await send('/buckets', 'POST', {
    bucketName,
    bundleId: 'small_1_0',
    tags: [{ key: 'only' }, { key: 'team', value: 'storage' }],
  });
  const body = (await response.json()) as { bucket: BucketSummary };
  expect(response.status, JSON.stringify(body)).toBe(201);
  created.buckets.push(bucketName);
  return body.bucket;
}

async function createDisk(body: Record<string, unknown>): Promise<DiskSummary> {
  const response = await send('/disks', 'POST', body);
  const result = (await response.json()) as { disk: DiskSummary };
  expect(response.status, JSON.stringify(result)).toBe(201);
  created.disks.push(result.disk.name);
  return result.disk;
}

describeLive('Lightsail storage against the emulator', () => {
  afterAll(async () => {
    for (const name of created.buckets) await send(`/buckets/${name}?forceDelete=true`, 'DELETE');
    // Deleting an instance detaches its disks, so instances go before disks
    for (const name of created.instances) await send(`/instances/${name}`, 'DELETE');
    for (const name of created.disks) await send(`/disks/${name}?forceDeleteAddOns=true`, 'DELETE');
    for (const name of created.diskSnapshots) await send(`/disk-snapshots/${name}`, 'DELETE');
  });

  it('should create a bucket at the emulator URL and keep its objects in the S3 store', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    const bucket = await createBucket(bucketName);

    // Act
    const upload = await app.request(
      `${BASE}/buckets/${bucketName}/objects?key=${encodeURIComponent('docs/hello.txt')}`,
      { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: 'hello world' },
    );
    const folder = await send(`/buckets/${bucketName}/folders`, 'POST', {
      prefix: '',
      folderName: 'empty',
    });
    const root = await readJson<BucketObjectListing>(`/buckets/${bucketName}/objects`);
    const docs = await readJson<BucketObjectListing>(
      `/buckets/${bucketName}/objects?prefix=${encodeURIComponent('docs/')}`,
    );
    const download = await send(
      `/buckets/${bucketName}/objects/download?key=${encodeURIComponent('docs/hello.txt')}`,
    );

    // Assert
    expect(bucket).toMatchObject({
      url: `https://${emulatorHost}/${bucketName}`,
      location: { availabilityZone: 'all' },
      objectVersioning: 'NeverEnabled',
      ableToUpdateBundle: true,
      accessRules: { getObject: 'private' },
      tags: [
        { key: 'only', value: null },
        { key: 'team', value: 'storage' },
      ],
    });
    expect([upload.status, folder.status]).toEqual([201, 201]);
    expect(root.folders.map((entry) => entry.name)).toEqual(['docs', 'empty']);
    expect(docs.objects).toEqual([
      expect.objectContaining({ key: 'docs/hello.txt', name: 'hello.txt', size: 11 }),
    ]);
    expect(await download.text()).toBe('hello world');
  });

  it('should graph the size and object count and refuse a plain delete of a full bucket', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    await createBucket(bucketName);
    await app.request(`${BASE}/buckets/${bucketName}/objects?key=a.txt`, {
      method: 'PUT',
      body: 'abc',
    });

    // Act
    const { metrics } = await readJson<{ metrics: MetricSeries[] }>(
      `/buckets/${bucketName}/metrics?range=1h`,
    );
    const refused = await send(`/buckets/${bucketName}`, 'DELETE');
    const forced = await send(`/buckets/${bucketName}?forceDelete=true`, 'DELETE');
    const afterDelete = await send(`/buckets/${bucketName}`);

    // Assert
    expect(metrics.map((series) => [series.id, series.points.at(-1)?.value])).toEqual([
      ['bucketSize', 3],
      ['numberOfObjects', 1],
    ]);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ error: { message: /Bucket is not empty/ } });
    expect(forced.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should change access, versioning and the plan once', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    await createBucket(bucketName);

    // Act
    const update = await send(`/buckets/${bucketName}`, 'PATCH', {
      accessRules: { getObject: 'public', allowPublicOverrides: false },
      versioning: 'Enabled',
      readonlyAccessAccounts: ['111122223333'],
    });
    // One access rule alone, and an account added by a page that did not see the first one
    const overrides = await send(`/buckets/${bucketName}`, 'PATCH', {
      accessRules: { allowPublicOverrides: true },
      loaded: { accessRules: { getObject: 'public', allowPublicOverrides: false } },
    });
    const outdatedOverrides = await send(`/buckets/${bucketName}`, 'PATCH', {
      accessRules: { allowPublicOverrides: false },
      loaded: { accessRules: { getObject: 'private', allowPublicOverrides: true } },
    });
    const secondAccount = await send(`/buckets/${bucketName}`, 'PATCH', {
      readonlyAccessAccounts: ['444455556666'],
      loaded: { readonlyAccessAccounts: [] },
    });
    const firstPlanChange = await send(`/buckets/${bucketName}/bundle`, 'PUT', {
      bundleId: 'medium_1_0',
    });
    const secondPlanChange = await send(`/buckets/${bucketName}/bundle`, 'PUT', {
      bundleId: 'large_1_0',
    });
    const bucket = await getBucket(bucketName);

    // Assert
    expect([update.status, firstPlanChange.status, secondPlanChange.status]).toEqual([
      204, 204, 409,
    ]);
    expect([overrides.status, secondAccount.status]).toEqual([204, 204]);
    expect(outdatedOverrides.status).toBe(409);
    expect(bucket).toMatchObject({
      accessRules: { getObject: 'public', allowPublicOverrides: true },
      objectVersioning: 'Enabled',
      readonlyAccessAccounts: ['111122223333', '444455556666'],
      bundleId: 'medium_1_0',
      ableToUpdateBundle: false,
    });
  });

  it('should save access logging and CORS rules, and refuse a save from an older state', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    const logBucketName = `${bucketName}-l`;
    await createBucket(bucketName);
    await createBucket(logBucketName);
    const off = { enabled: false, destination: null, prefix: null };
    const on = { enabled: true, destination: logBucketName, prefix: 'logs/' };
    const corsRules = [
      { id: 'pages', allowedMethods: ['GET', 'HEAD'], allowedOrigins: ['*'], maxAgeSeconds: 300 },
    ];
    const patch = async (body: unknown) =>
      (await send(`/buckets/${bucketName}`, 'PATCH', body)).status;

    // Act
    const statuses = [
      await patch({ accessLogConfig: on, loaded: { accessLogConfig: off } }),
      await patch({ corsRules, loaded: { corsRules: [] } }),
      // Another setting keeps both
      await patch({ versioning: 'Enabled' }),
    ];
    const saved = await getBucket(bucketName);
    const outdated = [
      await patch({ accessLogConfig: { enabled: false }, loaded: { accessLogConfig: off } }),
      await patch({ corsRules: [], loaded: { corsRules: [] } }),
    ];
    const goneDestination = await patch({
      accessLogConfig: { enabled: true, destination: `${bucketName}-gone` },
      loaded: { accessLogConfig: on },
    });
    statuses.push(
      await patch({ accessLogConfig: { enabled: false }, loaded: { accessLogConfig: on } }),
      await patch({ corsRules: [], loaded: { corsRules } }),
    );
    const cleared = await getBucket(bucketName);

    // Assert
    expect(statuses).toEqual([204, 204, 204, 204, 204]);
    expect([...outdated, goneDestination]).toEqual([409, 409, 409]);
    expect(saved).toMatchObject({ accessLogConfig: on, corsRules });
    expect(cleared).toMatchObject({ accessLogConfig: off, corsRules: [] });
  });

  it('should hold at most two access keys and show the secret only on create', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    await createBucket(bucketName);

    // Act
    const first = await send(`/buckets/${bucketName}/access-keys`, 'POST');
    const second = await send(`/buckets/${bucketName}/access-keys`, 'POST');
    const third = await send(`/buckets/${bucketName}/access-keys`, 'POST');
    const { accessKey } = (await first.json()) as { accessKey: CreatedBucketAccessKey };
    const listed = await readJson<{ accessKeys: BucketAccessKey[] }>(
      `/buckets/${bucketName}/access-keys`,
    );
    const deleted = await send(
      `/buckets/${bucketName}/access-keys/${accessKey.accessKeyId}`,
      'DELETE',
    );

    // Assert
    expect([first.status, second.status, third.status, deleted.status]).toEqual([
      201, 201, 409, 204,
    ]);
    expect(accessKey.secretAccessKey).not.toBe('');
    expect(listed.accessKeys).toHaveLength(2);
    expect(listed.accessKeys[0]).not.toHaveProperty('secretAccessKey');
  });

  it('should create a disk, snapshot it and restore the snapshot to a larger disk', async () => {
    // Arrange
    const diskName = uniqueName(NAME_PREFIX);
    const snapshotName = `${diskName}-snap`;
    const copyName = `${diskName}-copy`;
    await createDisk({ diskName, availabilityZone: 'us-east-1b', sizeInGb: 8 });
    const disk = await waitFor(() => getDisk(diskName), 'available');

    // Act
    const snapshotResponse = await send(`/disks/${diskName}/snapshots`, 'POST', {
      snapshotName,
    });
    created.diskSnapshots.push(snapshotName);
    const snapshot = await waitFor(() => getDiskSnapshot(snapshotName), 'completed');
    const copy = await createDisk({
      diskName: copyName,
      availabilityZone: 'us-east-1a',
      sizeInGb: 16,
      diskSnapshotName: snapshotName,
    });
    const deleteSnapshot = await send(`/disk-snapshots/${snapshotName}`, 'DELETE');
    const deleteDisk = await send(`/disks/${diskName}`, 'DELETE');

    // Assert
    expect(disk).toMatchObject({
      sizeInGb: 8,
      isAttached: false,
      location: { availabilityZone: 'us-east-1b' },
    });
    expect(snapshotResponse.status).toBe(201);
    expect(snapshot).toMatchObject({ fromDiskName: diskName, sizeInGb: 8, progress: '100%' });
    expect(copy).toMatchObject({ sizeInGb: 16, location: { availabilityZone: 'us-east-1a' } });
    expect([deleteSnapshot.status, deleteDisk.status]).toEqual([204, 204]);
  });

  it('should take automatic snapshots of a disk, keep one and delete them with the disk', async () => {
    // Arrange
    const diskName = uniqueName(NAME_PREFIX);
    const keptName = `${diskName}-kept`;
    await createDisk({ diskName, availabilityZone: 'us-east-1a', sizeInGb: 8 });
    await waitFor(() => getDisk(diskName), 'available');
    const setting = (body: Record<string, unknown>) =>
      send(`/disks/${diskName}/auto-snapshot`, 'PUT', body);

    // Act
    const on = await setting({
      enabled: true,
      snapshotTimeOfDay: '07:00',
      loaded: { enabled: false, snapshotTimeOfDay: null },
    });
    const enabled = await getDisk(diskName);
    const outdated = await setting({
      enabled: true,
      snapshotTimeOfDay: '08:00',
      loaded: { enabled: false, snapshotTimeOfDay: null },
    });
    const listed = await waitFor(async () => {
      const { autoSnapshots } = await readJson<{ autoSnapshots: AutoSnapshot[] }>(
        `/disks/${diskName}/auto-snapshots`,
      );
      return { state: autoSnapshots[0]?.status ?? '', date: autoSnapshots[0]?.date ?? '' };
    }, 'Success');
    const kept = await send(`/disks/${diskName}/auto-snapshots/${listed.date}/keep`, 'POST', {
      snapshotName: keptName,
    });
    created.diskSnapshots.push(keptName);
    const manual = await waitFor(() => getDiskSnapshot(keptName), 'completed');
    const autoSnapshotPath = `/disks/${diskName}/auto-snapshots/${listed.date}`;
    const deletedSnapshot = await send(autoSnapshotPath, 'DELETE');
    const keptAfterwards = await send(`${autoSnapshotPath}/keep`, 'POST', {
      snapshotName: `${keptName}-2`,
    });
    const refusedDelete = await send(`/disks/${diskName}`, 'DELETE');
    const deletedDisk = await send(`/disks/${diskName}?forceDeleteAddOns=true`, 'DELETE');

    // Assert
    expect([on.status, outdated.status, kept.status]).toEqual([204, 409, 204]);
    expect([deletedSnapshot.status, keptAfterwards.status]).toEqual([204, 409]);
    expect(enabled.addOns).toEqual([
      expect.objectContaining({ status: 'Enabled', snapshotTimeOfDay: '07:00' }),
    ]);
    expect(listed.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(manual).toMatchObject({ fromDiskName: diskName, sizeInGb: 8 });
    expect(refusedDelete.status).toBeGreaterThanOrEqual(400);
    expect(deletedDisk.status).toBe(204);
  });

  it('should refuse a disk smaller than its snapshot with the emulator message', async () => {
    // Arrange
    const diskName = uniqueName(NAME_PREFIX);
    const snapshotName = `${diskName}-snap`;
    await createDisk({ diskName, availabilityZone: 'us-east-1a', sizeInGb: 32 });
    await waitFor(() => getDisk(diskName), 'available');
    await send(`/disks/${diskName}/snapshots`, 'POST', { snapshotName });
    created.diskSnapshots.push(snapshotName);
    await waitFor(() => getDiskSnapshot(snapshotName), 'completed');

    // Act
    const response = await send('/disks', 'POST', {
      diskName: `${diskName}-copy`,
      availabilityZone: 'us-east-1a',
      sizeInGb: 16,
      diskSnapshotName: snapshotName,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { message: /smaller than the 32 GB volume/ },
    });
  });

  it('should attach a disk, refuse detach and delete while the instance runs, then detach', async () => {
    // Arrange
    const diskName = uniqueName(NAME_PREFIX);
    const instanceName = `${diskName}-web`;
    const bucketName = `${diskName}-bucket`;
    const instanceResponse = await send('/instances', 'POST', {
      instanceNames: [instanceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
    });
    expect(instanceResponse.status).toBe(201);
    created.instances.push(instanceName);
    await createDisk({ diskName, availabilityZone: 'us-east-1a', sizeInGb: 8 });
    await waitFor(() => getDisk(diskName), 'available');
    await waitFor(
      async () =>
        (await readJson<{ instance: { state: string } }>(`/instances/${instanceName}`)).instance,
      'running',
    );
    await createBucket(bucketName);

    // Act
    const attach = await send(`/disks/${diskName}/attach`, 'POST', {
      instanceName,
      diskPath: '/dev/xvdf',
    });
    const attached = await getDisk(diskName);
    const detachWhileRunning = await send(`/disks/${diskName}/detach`, 'POST');
    const deleteWhileAttached = await send(`/disks/${diskName}`, 'DELETE');
    const access = await send(`/buckets/${bucketName}/resource-access`, 'PUT', {
      resourceName: instanceName,
      access: 'allow',
    });
    const bucket = await getBucket(bucketName);
    await send(`/instances/${instanceName}/stop`, 'POST');
    await waitFor(
      async () =>
        (await readJson<{ instance: { state: string } }>(`/instances/${instanceName}`)).instance,
      'stopped',
    );
    const detach = await send(`/disks/${diskName}/detach`, 'POST');
    // The disk stays in-use for one emulator tick after the detach answers
    const detached = await waitFor(() => getDisk(diskName), 'available');

    // Assert
    expect(attach.status).toBe(204);
    expect(attached).toMatchObject({
      state: 'in-use',
      isAttached: true,
      attachedTo: instanceName,
      path: '/dev/xvdf',
    });
    expect([detachWhileRunning.status, deleteWhileAttached.status]).toEqual([409, 409]);
    expect(access.status).toBe(204);
    expect(bucket.resourcesReceivingAccess).toEqual([
      { name: instanceName, resourceType: 'Instance' },
    ]);
    expect(detach.status).toBe(204);
    expect(detached).toMatchObject({ isAttached: false, attachedTo: null });
  });

  it('should answer 404 for a missing disk and disk snapshot', async () => {
    // Act
    const disk = await send(`/disks/${uniqueName(NAME_PREFIX)}`);
    const snapshot = await send(`/disk-snapshots/${uniqueName(NAME_PREFIX)}`);

    // Assert
    expect([disk.status, snapshot.status]).toEqual([404, 404]);
  });
});
