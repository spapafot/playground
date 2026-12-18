import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  putLiveObject,
  removeLiveBucket,
  waitFor,
} from '../shared/live-test-helpers.js';
import type {
  FileSystemAccessPoint,
  FileSystemAccessPointDetail,
} from './file-system-access-points.js';
import type {
  CreatedFileSystem,
  FileSystemDetail,
  FileSystemSummary,
} from './file-systems-service.js';
import type { MountTarget } from './mount-targets.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-s3a-files';
const bucketNames: string[] = [];

async function createVersionedBucket(): Promise<string> {
  const name = await createLiveBucket('files', { versioning: true });
  bucketNames.push(name);
  return name;
}

interface SubnetOption {
  subnetId: string;
  vpcId: string | null;
  availabilityZone: string | null;
}

/** Two default subnets in different zones, and their VPC's default security group. */
async function loadNetwork(): Promise<{ subnetIds: string[]; securityGroupId: string }> {
  const vpcs = await callRoute(liveS3App, '/api/ec2/network/vpcs');
  const vpcId = (vpcs.body as { vpcs: { vpcId: string; isDefault: boolean }[] }).vpcs.find(
    (vpc) => vpc.isDefault,
  )?.vpcId;
  const subnets = await callRoute(liveS3App, `/api/ec2/network/subnets?vpcId=${vpcId}`);
  const groups = await callRoute(liveS3App, `/api/ec2/network/security-groups?vpcId=${vpcId}`);
  return {
    subnetIds: (subnets.body as { subnets: SubnetOption[] }).subnets
      .slice(0, 2)
      .map(({ subnetId }) => subnetId),
    securityGroupId:
      (groups.body as { securityGroups: { groupId: string }[] }).securityGroups[0]?.groupId ?? '',
  };
}

async function createFileSystem(
  bucketName: string,
  input: object = {},
): Promise<CreatedFileSystem> {
  return expectLive<CreatedFileSystem>(201, '/file-systems', 'POST', {
    bucketName,
    roleArn: ROLE_ARN,
    subnetIds: [],
    ...input,
  });
}

async function listOf(bucketName: string): Promise<FileSystemSummary[]> {
  return (
    await expectLive<{ fileSystems: FileSystemSummary[] }>(
      200,
      `/file-systems?bucketName=${bucketName}`,
    )
  ).fileSystems;
}

describeLive('S3 file systems against the emulator', () => {
  afterAll(async () => {
    for (const name of bucketNames) {
      for (const { id } of await listOf(name)) {
        await callRoute(liveS3App, `/api/s3/file-systems/${id}`, 'DELETE');
      }
      await removeLiveBucket(name);
    }
  });

  it('should answer 404 for a file system or access point ID of the wrong form', async () => {
    await expectLive(404, '/file-systems/fs-nope');
    await expectLive(404, '/file-systems/fs-nope/access-points/fsap-nope');
  });

  it('should create, change and delete a file system with its mount targets', async () => {
    const bucketName = await createVersionedBucket();
    await putLiveObject(bucketName, 'data/a.txt', 'hello');
    const { subnetIds, securityGroupId } = await loadNetwork();

    const { fileSystem, warnings } = await createFileSystem(bucketName, {
      prefix: 'data/',
      subnetIds,
      tags: { Name: 'shared', old: '1' },
    });
    const path = `/file-systems/${fileSystem.id}`;
    expect(warnings).toEqual([]);
    expect(fileSystem).toMatchObject({ name: 'shared', prefix: 'data/', synchronization: null });

    const available = await waitFor(
      () => listOf(bucketName),
      ([summary]) => summary?.status === 'available',
    );
    expect(available).toMatchObject([{ id: fileSystem.id, name: 'shared', status: 'available' }]);

    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3files:ClientMount',
          Resource: fileSystem.arn,
        },
      ],
    });
    await expectLive(204, `${path}/policy`, 'PUT', { policy });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: { Name: 'renamed' } });
    const importRules = [{ prefix: '', trigger: 'ON_FILE_ACCESS', sizeLessThan: 1024 }];
    await expectLive(204, `${path}/synchronization`, 'PUT', { importRules, expirationDays: 30 });
    await expectLive(204, `${path}/synchronization`, 'PUT', { importRules, expirationDays: 7 });

    const changed = await expectLive<{ fileSystem: FileSystemDetail }>(200, path);
    expect(changed.fileSystem).toMatchObject({
      tags: { Name: 'renamed' },
      synchronization: { importRules, expirationDays: 7 },
    });
    expect(JSON.parse(changed.fileSystem.policy ?? '')).toEqual(JSON.parse(policy));

    const { mountTargets } = await expectLive<{ mountTargets: MountTarget[] }>(
      200,
      `${path}/mount-targets`,
    );
    expect(mountTargets.map(({ subnetId }) => subnetId).sort()).toEqual([...subnetIds].sort());
    await expectLive(204, `${path}/mount-targets/${mountTargets[0]?.id}/security-groups`, 'PUT', {
      securityGroupIds: [securityGroupId],
    });

    await expectLive(204, `${path}/policy`, 'DELETE');
    await expectLive(204, path, 'DELETE');
    const left = await waitFor(
      () => listOf(bucketName),
      (fileSystems) => fileSystems.length === 0,
    );
    expect(left).toEqual([]);
  });

  it('should add and delete an access point of a file system', async () => {
    const { fileSystem } = await createFileSystem(await createVersionedBucket());
    const path = `/file-systems/${fileSystem.id}/access-points`;

    const { accessPoint } = await expectLive<{ accessPoint: { id: string } }>(201, path, 'POST', {
      posixUser: { uid: 1000, gid: 1000, secondaryGids: [1001] },
      rootDirectory: {
        path: '/app',
        creation: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
      },
      tags: { Name: 'app' },
    });
    const { accessPoints } = await expectLive<{ accessPoints: FileSystemAccessPoint[] }>(200, path);

    expect(accessPoints).toHaveLength(2);
    expect(accessPoints.find(({ id }) => id === accessPoint.id)).toMatchObject({
      name: 'app',
      posixUser: { uid: 1000, gid: 1000, secondaryGids: [1001] },
      rootDirectory: { path: '/app' },
    });

    await expectLive(204, `${path}/${accessPoint.id}/tags`, 'PUT', {
      tags: { Name: 'app', team: 's3' },
    });
    const detail = await expectLive<{ accessPoint: FileSystemAccessPointDetail }>(
      200,
      `${path}/${accessPoint.id}`,
    );
    expect(detail.accessPoint).toMatchObject({
      fileSystemId: fileSystem.id,
      rootDirectory: {
        path: '/app',
        creation: { ownerUid: 1000, ownerGid: 1000, permissions: '755' },
      },
      tags: { Name: 'app', team: 's3' },
    });
    expect(detail.accessPoint.clientToken).toEqual(expect.any(String));

    await expectLive(204, `${path}/${accessPoint.id}`, 'DELETE');
  });

  it('should refuse a bucket without versioning', async () => {
    const bucketName = await createLiveBucket('files-plain');
    bucketNames.push(bucketName);

    const response = await callRoute(liveS3App, '/api/s3/file-systems', 'POST', {
      bucketName,
      roleArn: ROLE_ARN,
      subnetIds: [],
    });

    expect(response.status).toBe(400);
  });
});
