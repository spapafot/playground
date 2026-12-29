import {
  DeleteSnapshotCommand,
  DeregisterImageCommand,
  DescribeImagesCommand,
  DescribeSnapshotsCommand,
  type LaunchPermissionModifications,
  ModifyImageAttributeCommand,
  RunInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  EBS_TEST_PREFIX,
  getSeedClient,
  launchTestInstance,
  terminateTestInstance,
  waitFor,
} from '../volumes/ebs-live-helpers.js';
import type {
  DeletedSnapshotResult,
  ImageSummary,
  StoredLaunchPermissions,
} from './images-service.js';

const app = liveApp();
const ACCOUNT_ID = '000000000000';
const SHARED_ACCOUNT = '111122223333';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const ONE_DAY_MS = 86_400_000;

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/images${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getImage(imageId: string): Promise<ImageSummary> {
  const response = await send(`/${imageId}`, 'GET');
  expect(response.status).toBe(200);
  return ((await response.json()) as { image: ImageSummary }).image;
}

async function getLaunchPermissions(imageId: string): Promise<StoredLaunchPermissions> {
  const response = await send(`/${imageId}/launch-permissions`, 'GET');
  expect(response.status).toBe(200);
  return ((await response.json()) as { launchPermissions: StoredLaunchPermissions })
    .launchPermissions;
}

async function snapshotExists(snapshotId: string): Promise<boolean> {
  const response = await getSeedClient().send(
    new DescribeSnapshotsCommand({ Filters: [{ Name: 'snapshot-id', Values: [snapshotId] }] }),
  );
  return (response.Snapshots ?? []).length > 0;
}

async function listImages(scope: string): Promise<ImageSummary[]> {
  const response = await app.request(`/api/ec2/images?scope=${scope}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { images: ImageSummary[] }).images;
}

describeLive('EC2 images against the emulator', () => {
  it('should list the public Amazon AMIs, x86 and Arm', async () => {
    const images = await listImages('public');

    // Recorded in docs/screens/ec2-ebs-images.md "Emulator behaviour"
    console.info(`public images: ${images.length}`);
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((image) => image.public)).toBe(true);
    const architectures = new Set(images.map((image) => image.architecture));
    expect(architectures).toEqual(new Set(['x86_64', 'arm64']));
    const al2023 = images.find(
      (image) => image.architecture === 'x86_64' && image.name?.startsWith('al2023-ami-2023'),
    );
    expect(al2023).toMatchObject({
      ownerAlias: 'amazon',
      rootDeviceType: 'ebs',
      state: 'available',
    });
  });

  it('should list only images the account owns under self', async () => {
    // Release 1.0.1111 can create images (CreateImage), so the list may hold some
    const images = await listImages('self');

    expect(images.every((image) => image.ownerId === ACCOUNT_ID)).toBe(true);
  });

  it('should answer one image by ID and 404 for an unknown one', async () => {
    const [first] = await listImages('public');

    const found = await app.request(`/api/ec2/images/${first?.imageId}`);
    const missing = await app.request('/api/ec2/images/ami-0000000000000ffff');

    expect(found.status).toBe(200);
    expect(((await found.json()) as { image: ImageSummary }).image.imageId).toBe(first?.imageId);
    expect(missing.status).toBe(404);
  });
});

describeLive('EC2 image writes against the emulator', () => {
  const namePrefix = uniqueName(`${EBS_TEST_PREFIX}-ami`);
  let instanceId = '';
  let imageId = '';
  let copyId = '';

  beforeAll(async () => {
    instanceId = await launchTestInstance(`${namePrefix}-instance`);
  });

  afterAll(async () => {
    // The tests deregister through the API; this cleans up when one failed half-way
    const own = await getSeedClient().send(new DescribeImagesCommand({ Owners: ['self'] }));
    for (const image of own.Images ?? []) {
      if (!image.Name?.startsWith(namePrefix) || !image.ImageId) continue;
      await getSeedClient()
        .send(
          new DeregisterImageCommand({ ImageId: image.ImageId, DeleteAssociatedSnapshots: true }),
        )
        .catch(() => undefined);
    }
    if (instanceId) await terminateTestInstance(instanceId);
  });

  it('should create an image of the instance with tags on the image and its snapshot', async () => {
    const response = await send('', 'POST', {
      instanceId,
      name: `${namePrefix}-image`,
      description: 'Live test image',
      noReboot: true,
      tags: [{ key: 'Name', value: `${namePrefix}-image` }],
    });
    expect(response.status).toBe(HTTP_CREATED);
    imageId = ((await response.json()) as { imageId: string }).imageId;

    const image = await waitFor(
      () => getImage(imageId),
      (current) => current.state === 'available',
    );
    const listed = await send('?scope=self', 'GET');
    const { images } = (await listed.json()) as { images: ImageSummary[] };

    expect(image).toMatchObject({
      name: `${namePrefix}-image`,
      nameTag: `${namePrefix}-image`,
      description: 'Live test image',
      ownerId: ACCOUNT_ID,
      public: false,
    });
    expect(image.blockDevices[0]?.snapshotId).toMatch(/^snap-/);
    expect(images.some((listedImage) => listedImage.imageId === imageId)).toBe(true);
  });

  it('should answer 409 for a second image with the same name', async () => {
    const response = await send('', 'POST', { instanceId, name: `${namePrefix}-image` });

    expect(response.status).toBe(409);
  });

  it('should share the image with an account and the public, then make it private', async () => {
    const shared = await send(`/${imageId}/launch-permissions`, 'PUT', {
      loaded: { public: false, accountIds: [] },
      public: true,
      accountIds: [SHARED_ACCOUNT],
    });
    const whileShared = await getLaunchPermissions(imageId);
    const publicImage = await getImage(imageId);
    const restored = await send(`/${imageId}/launch-permissions`, 'PUT', {
      loaded: whileShared,
      public: false,
      accountIds: [],
    });

    expect(shared.status).toBe(HTTP_NO_CONTENT);
    expect(whileShared).toMatchObject({ public: true, accountIds: [SHARED_ACCOUNT] });
    expect(publicImage.public).toBe(true);
    expect(restored.status).toBe(HTTP_NO_CONTENT);
    expect(await getLaunchPermissions(imageId)).toEqual({
      public: false,
      accountIds: [],
      organizationArns: [],
    });
  });

  it('should keep what was shared and what was revoked elsewhere after the page loaded', async () => {
    // Arrange
    const revokedElsewhere = '222233334444';
    const sharedElsewhere = '333344445555';
    const changePermissions = (LaunchPermission: LaunchPermissionModifications) =>
      getSeedClient().send(new ModifyImageAttributeCommand({ ImageId: imageId, LaunchPermission }));
    await changePermissions({ Add: [{ UserId: revokedElsewhere }] });
    const loaded = await getLaunchPermissions(imageId);
    await changePermissions({
      Add: [{ UserId: sharedElsewhere }],
      Remove: [{ UserId: revokedElsewhere }],
    });

    // Act
    const saved = await send(`/${imageId}/launch-permissions`, 'PUT', {
      loaded,
      public: false,
      accountIds: [revokedElsewhere, SHARED_ACCOUNT],
    });

    // Assert
    expect(loaded.accountIds).toEqual([revokedElsewhere]);
    expect(saved.status).toBe(HTTP_NO_CONTENT);
    expect((await getLaunchPermissions(imageId)).accountIds.sort()).toEqual(
      [SHARED_ACCOUNT, sharedElsewhere].sort(),
    );
    await changePermissions({ Remove: [{ UserId: SHARED_ACCOUNT }, { UserId: sharedElsewhere }] });
  });

  it('should deprecate the image at a time, refuse one in the past and take it back', async () => {
    const tomorrow = new Date(Date.now() + ONE_DAY_MS);
    tomorrow.setUTCSeconds(0, 0);

    const enabled = await send(`/${imageId}/deprecation`, 'PUT', {
      deprecateAt: tomorrow.toISOString(),
    });
    const deprecated = await getImage(imageId);
    const past = await send(`/${imageId}/deprecation`, 'PUT', {
      deprecateAt: '2020-01-01T00:00:00Z',
    });
    const disabled = await send(`/${imageId}/deprecation`, 'PUT', { deprecateAt: null });

    expect(enabled.status).toBe(HTTP_NO_CONTENT);
    expect(Date.parse(deprecated.deprecationTime ?? '')).toBe(tomorrow.getTime());
    expect(past.status).toBe(400);
    expect(disabled.status).toBe(HTTP_NO_CONTENT);
    expect((await getImage(imageId)).deprecationTime).toBeNull();
  });

  it('should disable the image, take its permissions away and enable it again', async () => {
    // Arrange
    await send(`/${imageId}/launch-permissions`, 'PUT', {
      loaded: { public: false, accountIds: [] },
      public: false,
      accountIds: [SHARED_ACCOUNT],
    });
    const idsOf = async (scope: string) => (await listImages(scope)).map((item) => item.imageId);

    // Act
    const disabled = await send(`/${imageId}/state`, 'PUT', { enabled: false });
    const whileDisabled = {
      image: await getImage(imageId),
      permissions: await getLaunchPermissions(imageId),
      own: await idsOf('self'),
      disabled: await idsOf('disabled'),
    };
    const launch = await getSeedClient()
      .send(
        new RunInstancesCommand({
          ImageId: imageId,
          InstanceType: 't3.micro',
          MinCount: 1,
          MaxCount: 1,
        }),
      )
      .catch((error: Error) => error.name);
    const enabled = await send(`/${imageId}/state`, 'PUT', { enabled: true });

    // Assert
    expect(disabled.status).toBe(HTTP_NO_CONTENT);
    expect(whileDisabled.image.state).toBe('disabled');
    expect(whileDisabled.permissions.accountIds).toEqual([]);
    expect(whileDisabled.own).not.toContain(imageId);
    expect(whileDisabled.disabled).toContain(imageId);
    expect(launch).toBe('InvalidAMIID.Unavailable');
    expect(enabled.status).toBe(HTTP_NO_CONTENT);
    expect((await getImage(imageId)).state).toBe('available');
    expect((await getLaunchPermissions(imageId)).accountIds).toEqual([]);
    expect(await idsOf('private')).toContain(imageId);
    expect(await idsOf('disabled')).not.toContain(imageId);
  });

  it('should copy the image with its tags in the same Region', async () => {
    const response = await send(`/${imageId}/copy`, 'POST', {
      name: `${namePrefix}-copy`,
      description: 'Live test copy',
      copyTags: true,
    });
    expect(response.status).toBe(HTTP_CREATED);
    copyId = ((await response.json()) as { imageId: string }).imageId;

    const copy = await waitFor(
      () => getImage(copyId),
      (current) => current.state === 'available',
    );

    expect(copy).toMatchObject({ name: `${namePrefix}-copy`, description: 'Live test copy' });
    expect(copy.nameTag).toBe(`${namePrefix}-image`);
  });

  it('should deregister the images and delete their snapshots when asked', async () => {
    const copySnapshotId = (await getImage(copyId)).blockDevices[0]?.snapshotId ?? '';
    const imageSnapshotId = (await getImage(imageId)).blockDevices[0]?.snapshotId ?? '';

    const keptResponse = await send(`/${copyId}`, 'DELETE');
    const kept = (await keptResponse.json()) as { deletedSnapshots: DeletedSnapshotResult[] };
    const deletedResponse = await send(`/${imageId}?deleteSnapshots=true`, 'DELETE');
    const deleted = (await deletedResponse.json()) as {
      deletedSnapshots: DeletedSnapshotResult[];
    };

    expect(kept.deletedSnapshots).toEqual([]);
    expect(await snapshotExists(copySnapshotId)).toBe(true);
    expect(deleted.deletedSnapshots).toEqual([
      { snapshotId: imageSnapshotId, returnCode: 'success' },
    ]);
    expect(await snapshotExists(imageSnapshotId)).toBe(false);
    expect((await send(`/${imageId}`, 'GET')).status).toBe(404);
    await getSeedClient().send(new DeleteSnapshotCommand({ SnapshotId: copySnapshotId }));
  });
});
