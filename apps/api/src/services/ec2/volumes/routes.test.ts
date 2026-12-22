import {
  AttachVolumeCommand,
  CopyVolumesCommand,
  CreateVolumeCommand,
  DeleteVolumeCommand,
  DescribeVolumeAttributeCommand,
  DescribeInstancesCommand,
  DescribeVolumeStatusCommand,
  DescribeVolumesCommand,
  DescribeVolumesModificationsCommand,
  DetachVolumeCommand,
  EC2Client,
  ModifyVolumeAttributeCommand,
  ModifyVolumeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createVolumesRoutes } from './routes.js';

const VOLUME_ID = 'vol-0000000000000000a';
const ROOT_VOLUME_ID = 'vol-0000000000000000b';
const INSTANCE_ID = 'i-00000000000000001';
const CREATED = new Date('2026-11-15T10:00:00.000Z');

const ec2Mock = mockClient(EC2Client);
const routes = createVolumesRoutes(createTestContext());

function emulatorError(name: string, message: string) {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(DescribeVolumeStatusCommand).resolves({ VolumeStatuses: [] });
});

describe('EC2 volumes routes', () => {
  describe('GET /', () => {
    it('should answer each volume with its attached instance, root flag and status', async () => {
      // Arrange
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: ROOT_VOLUME_ID,
            VolumeType: 'gp3',
            Size: 8,
            Iops: 3000,
            Throughput: 125,
            SnapshotId: '',
            AvailabilityZone: 'us-east-1a',
            State: 'in-use',
            CreateTime: CREATED,
            Encrypted: false,
            Operator: { Managed: false },
            Attachments: [
              {
                InstanceId: INSTANCE_ID,
                Device: '/dev/xvda',
                State: 'attached',
                AttachTime: CREATED,
                DeleteOnTermination: true,
              },
            ],
            Tags: [{ Key: 'Name', Value: 'root' }],
          },
        ],
      });
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          {
            Instances: [
              {
                InstanceId: INSTANCE_ID,
                RootDeviceName: '/dev/xvda',
                State: { Name: 'terminated' },
                Tags: [{ Key: 'Name', Value: 'web' }],
              },
            ],
          },
        ],
      });
      ec2Mock.on(DescribeVolumeStatusCommand).resolves({
        VolumeStatuses: [
          {
            VolumeId: ROOT_VOLUME_ID,
            VolumeStatus: {
              Status: 'ok',
              Details: [
                { Name: 'io-enabled', Status: 'passed' },
                { Name: 'io-performance', Status: 'not-applicable' },
              ],
            },
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.status).toBe(200);
      const { volumes } = response.body as { volumes: Array<Record<string, unknown>> };
      expect(volumes[0]).toMatchObject({
        volumeId: ROOT_VOLUME_ID,
        name: 'root',
        volumeType: 'gp3',
        sizeGiB: 8,
        snapshotId: null,
        createTime: CREATED.toISOString(),
        state: 'in-use',
        managed: false,
        status: { status: 'ok', ioEnabled: 'passed', ioPerformance: 'not-applicable' },
        attachments: [
          {
            instanceId: INSTANCE_ID,
            instanceName: 'web',
            instanceState: 'terminated',
            device: '/dev/xvda',
            state: 'attached',
            deleteOnTermination: true,
            isRootDevice: true,
          },
        ],
      });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-id', Values: [INSTANCE_ID] },
      ]);
    });

    it('should not look up instances when no volume is attached', async () => {
      // Arrange
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [{ VolumeId: VOLUME_ID, State: 'available', Attachments: [] }],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      const { volumes } = response.body as { volumes: Array<{ attachments: unknown[] }> };
      expect(volumes[0]?.attachments).toEqual([]);
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)).toHaveLength(0);
    });
  });

  describe('GET /:volumeId', () => {
    it('should answer 404 for a volume the emulator does not know', async () => {
      // Arrange
      ec2Mock
        .on(DescribeVolumesCommand)
        .rejects(
          emulatorError('InvalidVolume.NotFound', `The volume '${VOLUME_ID}' does not exist.`),
        );

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}`);

      // Assert
      expect(response.status).toBe(404);
    });

    it('should reject an ID that is not a volume ID', async () => {
      // Act
      const response = await callRoutes(routes, '/i-0abc');

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(DescribeVolumesCommand)).toHaveLength(0);
    });
  });

  describe('POST /', () => {
    it('should create the volume with its tags and answer 201', async () => {
      // Arrange
      ec2Mock.on(CreateVolumeCommand).resolves({
        VolumeId: VOLUME_ID,
        VolumeType: 'gp3',
        Size: 20,
        State: 'creating',
        AvailabilityZone: 'us-east-1a',
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        volumeType: 'gp3',
        sizeGiB: 20,
        iops: 4000,
        throughput: 250,
        availabilityZone: 'us-east-1a',
        encrypted: true,
        tags: [{ key: 'Name', value: 'data' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ volume: { volumeId: VOLUME_ID, state: 'creating' } });
      expect(ec2Mock.commandCalls(CreateVolumeCommand)[0]?.args[0].input).toEqual({
        VolumeType: 'gp3',
        Size: 20,
        Iops: 4000,
        Throughput: 250,
        AvailabilityZone: 'us-east-1a',
        Encrypted: true,
        MultiAttachEnabled: undefined,
        TagSpecifications: [{ ResourceType: 'volume', Tags: [{ Key: 'Name', Value: 'data' }] }],
      });
    });

    it('should reject an unknown volume type', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        volumeType: 'gp9',
        sizeGiB: 20,
        availabilityZone: 'us-east-1a',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(CreateVolumeCommand)).toHaveLength(0);
    });
  });

  describe('PATCH /:volumeId', () => {
    it('should modify the volume and answer the modification', async () => {
      // Arrange
      ec2Mock.on(ModifyVolumeCommand).resolves({
        VolumeModification: {
          VolumeId: VOLUME_ID,
          ModificationState: 'modifying',
          Progress: 0,
          OriginalSize: 20,
          TargetSize: 30,
        },
      });

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}`, 'PATCH', { sizeGiB: 30 });

      // Assert
      expect(response.body).toMatchObject({
        modification: { volumeId: VOLUME_ID, state: 'modifying', targetSizeGiB: 30 },
      });
      expect(ec2Mock.commandCalls(ModifyVolumeCommand)[0]?.args[0].input).toMatchObject({
        VolumeId: VOLUME_ID,
        Size: 30,
      });
    });

    it('should refuse a modification that changes nothing', async () => {
      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}`, 'PATCH', {});

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('DELETE /:volumeId', () => {
    it('should answer 409 while the volume is attached', async () => {
      // Arrange
      ec2Mock
        .on(DeleteVolumeCommand)
        .rejects(emulatorError('VolumeInUse', `Volume ${VOLUME_ID} is currently attached.`));

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'VolumeInUse' } });
    });
  });

  describe('attach and detach', () => {
    it('should attach the volume to the instance as the given device', async () => {
      // Arrange
      ec2Mock.on(AttachVolumeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/attach`, 'POST', {
        instanceId: INSTANCE_ID,
        device: '/dev/sdf',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(AttachVolumeCommand)[0]?.args[0].input).toEqual({
        VolumeId: VOLUME_ID,
        InstanceId: INSTANCE_ID,
        Device: '/dev/sdf',
      });
    });

    it('should force a detach when asked', async () => {
      // Arrange
      ec2Mock.on(DetachVolumeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/detach`, 'POST', { force: true });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DetachVolumeCommand)[0]?.args[0].input).toEqual({
        VolumeId: VOLUME_ID,
        InstanceId: undefined,
        Force: true,
      });
    });
  });

  describe('GET /:volumeId/modifications', () => {
    it('should ask with a volume-id filter so an unmodified volume gives an empty list', async () => {
      // Arrange
      ec2Mock.on(DescribeVolumesModificationsCommand).resolves({ VolumesModifications: [] });

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/modifications`);

      // Assert
      expect(response.body).toEqual({ modifications: [] });
      const input = ec2Mock.commandCalls(DescribeVolumesModificationsCommand)[0]?.args[0].input;
      expect(input?.Filters).toEqual([{ Name: 'volume-id', Values: [VOLUME_ID] }]);
      expect(input?.VolumeIds).toBeUndefined();
    });
  });

  describe('GET /instance-options', () => {
    it('should list the live instances of one zone with their device names', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          {
            Instances: [
              {
                InstanceId: INSTANCE_ID,
                State: { Name: 'running' },
                InstanceType: 't3.micro',
                Placement: { AvailabilityZone: 'us-east-1a' },
                RootDeviceName: '/dev/xvda',
                BlockDeviceMappings: [{ DeviceName: '/dev/xvda' }, { DeviceName: '/dev/sdf' }],
                Tags: [{ Key: 'Name', Value: 'web' }],
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/instance-options?availabilityZone=us-east-1a');

      // Assert
      expect(response.body).toEqual({
        instances: [
          {
            instanceId: INSTANCE_ID,
            name: 'web',
            state: 'running',
            instanceType: 't3.micro',
            availabilityZone: 'us-east-1a',
            rootDeviceName: '/dev/xvda',
            deviceNames: ['/dev/xvda', '/dev/sdf'],
          },
        ],
      });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-state-name', Values: ['pending', 'running', 'stopping', 'stopped'] },
        { Name: 'availability-zone', Values: ['us-east-1a'] },
      ]);
    });
  });

  describe('POST /:volumeId/copy', () => {
    it('should copy with the chosen type, which the API would default to gp2', async () => {
      // Arrange
      ec2Mock.on(CopyVolumesCommand).resolves({
        Volumes: [{ VolumeId: ROOT_VOLUME_ID, SourceVolumeId: VOLUME_ID, State: 'creating' }],
      });

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/copy`, 'POST', {
        volumeType: 'gp3',
        sizeGiB: 20,
        encrypted: false,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        volume: { volumeId: ROOT_VOLUME_ID, sourceVolumeId: VOLUME_ID },
      });
      expect(ec2Mock.commandCalls(CopyVolumesCommand)[0]?.args[0].input).toEqual({
        SourceVolumeId: VOLUME_ID,
        VolumeType: 'gp3',
        Size: 20,
      });
    });
  });

  describe('/:volumeId/auto-enable-io', () => {
    it('should read the attribute, off when the volume has none', async () => {
      // Arrange
      ec2Mock.on(DescribeVolumeAttributeCommand).resolves({ VolumeId: VOLUME_ID });

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/auto-enable-io`);

      // Assert
      expect(response.body).toEqual({ autoEnableIo: false });
    });

    it('should store the attribute', async () => {
      // Arrange
      ec2Mock.on(ModifyVolumeAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${VOLUME_ID}/auto-enable-io`, 'PUT', {
        autoEnableIo: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyVolumeAttributeCommand)[0]?.args[0].input).toEqual({
        VolumeId: VOLUME_ID,
        AutoEnableIO: { Value: true },
      });
    });
  });
});
