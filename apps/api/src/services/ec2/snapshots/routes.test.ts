import {
  CopySnapshotCommand,
  CreateSnapshotCommand,
  CreateSnapshotsCommand,
  DeleteSnapshotCommand,
  DescribeSnapshotTierStatusCommand,
  DescribeSnapshotsCommand,
  EC2Client,
  RegisterImageCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSnapshotsRoutes } from './routes.js';

const SNAPSHOT_ID = 'snap-0000000000000000a';
const VOLUME_ID = 'vol-0000000000000000a';
const INSTANCE_ID = 'i-00000000000000001';
const STARTED = new Date('2026-11-15T10:00:00.000Z');

const ec2Mock = mockClient(EC2Client);
const routes = createSnapshotsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(DescribeSnapshotTierStatusCommand).resolves({ SnapshotTierStatuses: [] });
});

describe('EC2 snapshots routes', () => {
  describe('GET /', () => {
    it('should list the own snapshots by default, page by page', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSnapshotsCommand)
        .resolvesOnce({
          Snapshots: [
            {
              SnapshotId: SNAPSHOT_ID,
              VolumeId: VOLUME_ID,
              VolumeSize: 8,
              FullSnapshotSizeInBytes: 8589934592,
              StorageTier: 'standard',
              State: 'completed',
              Progress: '100%',
              StartTime: STARTED,
              Encrypted: true,
              Description: '',
              Tags: [{ Key: 'Name', Value: 'backup' }],
            },
          ],
          NextToken: 'page-2',
        })
        .resolvesOnce({ Snapshots: [{ SnapshotId: 'snap-0000000000000000b' }] });
      ec2Mock.on(DescribeSnapshotTierStatusCommand).resolves({
        SnapshotTierStatuses: [
          {
            SnapshotId: 'snap-0000000000000000b',
            LastTieringOperationStatus: 'archival-in-progress',
            LastTieringProgress: 40,
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      const { snapshots } = response.body as { snapshots: Array<Record<string, unknown>> };
      expect(snapshots.map((snapshot) => snapshot.snapshotId)).toEqual([
        SNAPSHOT_ID,
        'snap-0000000000000000b',
      ]);
      expect(snapshots[0]).toMatchObject({
        name: 'backup',
        description: null,
        volumeSizeGiB: 8,
        fullSnapshotSizeBytes: 8589934592,
        state: 'completed',
        progress: '100%',
        startTime: STARTED.toISOString(),
        encrypted: true,
        tiering: null,
      });
      expect(snapshots[1]).toMatchObject({
        tiering: { status: 'archival-in-progress', progress: 40 },
      });
      expect(ec2Mock.commandCalls(DescribeSnapshotsCommand)[0]?.args[0].input.OwnerIds).toEqual([
        'self',
      ]);
    });

    it("should list Amazon's snapshots for the public scope", async () => {
      // Arrange
      ec2Mock.on(DescribeSnapshotsCommand).resolves({ Snapshots: [] });

      // Act
      await callRoutes(routes, '/?scope=public');

      // Assert
      expect(ec2Mock.commandCalls(DescribeSnapshotsCommand)[0]?.args[0].input.OwnerIds).toEqual([
        'amazon',
      ]);
    });
  });

  describe('POST /', () => {
    it('should snapshot one volume with a description and tags', async () => {
      // Arrange
      ec2Mock.on(CreateSnapshotCommand).resolves({
        SnapshotId: SNAPSHOT_ID,
        VolumeId: VOLUME_ID,
        State: 'pending',
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        resourceType: 'volume',
        volumeId: VOLUME_ID,
        description: 'nightly',
        tags: [{ key: 'Name', value: 'backup' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ snapshots: [{ snapshotId: SNAPSHOT_ID }] });
      expect(ec2Mock.commandCalls(CreateSnapshotCommand)[0]?.args[0].input).toEqual({
        VolumeId: VOLUME_ID,
        Description: 'nightly',
        TagSpecifications: [{ ResourceType: 'snapshot', Tags: [{ Key: 'Name', Value: 'backup' }] }],
      });
    });

    it('should snapshot every volume of an instance with CreateSnapshots', async () => {
      // Arrange
      ec2Mock.on(CreateSnapshotsCommand).resolves({
        Snapshots: [
          { SnapshotId: SNAPSHOT_ID, VolumeId: VOLUME_ID },
          { SnapshotId: 'snap-0000000000000000b', VolumeId: 'vol-0000000000000000b' },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        resourceType: 'instance',
        instanceId: INSTANCE_ID,
        excludeRootVolume: true,
        copyTagsFromSource: true,
      });

      // Assert
      const { snapshots } = response.body as { snapshots: unknown[] };
      expect(snapshots).toHaveLength(2);
      expect(ec2Mock.commandCalls(CreateSnapshotsCommand)[0]?.args[0].input).toEqual({
        InstanceSpecification: { InstanceId: INSTANCE_ID, ExcludeBootVolume: true },
        Description: undefined,
        TagSpecifications: undefined,
        CopyTagsFromSource: 'volume',
      });
    });

    it('should reject a volume snapshot without a volume ID', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', { resourceType: 'volume' });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('POST /:snapshotId/copy', () => {
    it('should copy within the Region of the client', async () => {
      // Arrange
      ec2Mock.on(CopySnapshotCommand).resolves({ SnapshotId: 'snap-0000000000000000c' });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/copy`, 'POST', {
        description: 'copy',
        encrypted: true,
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { snapshotId: 'snap-0000000000000000c' } });
      expect(ec2Mock.commandCalls(CopySnapshotCommand)[0]?.args[0].input).toMatchObject({
        SourceSnapshotId: SNAPSHOT_ID,
        SourceRegion: 'us-east-1',
        Description: 'copy',
        Encrypted: true,
      });
    });
  });

  it('should leave Encrypted out of an unencrypted copy, because false is refused', async () => {
    // Arrange
    ec2Mock.on(CopySnapshotCommand).resolves({ SnapshotId: 'snap-0000000000000000c' });

    // Act
    await callRoutes(routes, `/${SNAPSHOT_ID}/copy`, 'POST', { encrypted: false });

    // Assert
    expect(ec2Mock.commandCalls(CopySnapshotCommand)[0]?.args[0].input.Encrypted).toBeUndefined();
  });

  describe('DELETE /:snapshotId', () => {
    it('should answer 404 for a missing snapshot', async () => {
      // Arrange
      ec2Mock.on(DeleteSnapshotCommand).rejects(
        Object.assign(new Error('The snapshot does not exist.'), {
          name: 'InvalidSnapshot.NotFound',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('POST /:snapshotId/image', () => {
    it('should register an AMI with the snapshot as its root volume', async () => {
      // Arrange
      ec2Mock.on(RegisterImageCommand).resolves({ ImageId: 'ami-0000000000000000a' });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/image`, 'POST', {
        name: 'web (v1)',
        architecture: 'x86_64',
        rootDeviceName: '/dev/xvda',
        volumeType: 'gp3',
        sizeGiB: 10,
        deleteOnTermination: true,
        tags: [{ key: 'env', value: 'test' }],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { imageId: 'ami-0000000000000000a' } });
      expect(ec2Mock.commandCalls(RegisterImageCommand)[0]?.args[0].input).toMatchObject({
        Name: 'web (v1)',
        Architecture: 'x86_64',
        RootDeviceName: '/dev/xvda',
        VirtualizationType: 'hvm',
        BlockDeviceMappings: [
          {
            DeviceName: '/dev/xvda',
            Ebs: {
              SnapshotId: SNAPSHOT_ID,
              VolumeType: 'gp3',
              VolumeSize: 10,
              DeleteOnTermination: true,
            },
          },
        ],
        TagSpecifications: [{ ResourceType: 'image', Tags: [{ Key: 'env', Value: 'test' }] }],
      });
    });
  });
});
