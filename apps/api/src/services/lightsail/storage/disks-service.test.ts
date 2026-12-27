import {
  CreateDiskCommand,
  CreateDiskFromSnapshotCommand,
  CreateDiskSnapshotCommand,
  type Disk,
  type DiskSnapshot,
  GetDiskCommand,
  GetDiskSnapshotCommand,
  GetDiskSnapshotsCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createDiskSnapshot,
  listDiskSnapshots,
  toDiskSnapshotSummary,
} from './disk-snapshots-service.js';
import { createDisk, createDiskFromSnapshot, toDiskSummary } from './disks-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

const DISK: Disk = {
  name: 'lc-ls-st-disk',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:Disk/5d993e3a',
  createdAt: new Date('2026-11-21T13:57:03.187Z'),
  location: { availabilityZone: 'us-east-1b', regionName: 'us-east-1' },
  tags: [{ key: 'only' }, { key: 'team', value: 'storage' }],
  sizeInGb: 32,
  iops: 100,
  state: 'in-use',
  isAttached: true,
  attachedTo: 'lc-ls-st-web',
  path: '/dev/xvdf',
};

const SNAPSHOT: DiskSnapshot = {
  name: 'lc-ls-st-snap',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:DiskSnapshot/6056c4ee',
  createdAt: new Date('2026-11-21T13:57:03.913Z'),
  location: { availabilityZone: 'us-east-1b', regionName: 'us-east-1' },
  tags: [{ key: 'a', value: 'b' }],
  sizeInGb: 32,
  state: 'completed',
  progress: '100%',
  fromDiskName: 'lc-ls-st-disk',
  fromDiskArn: DISK.arn,
  isFromAutoSnapshot: false,
};

describe('Lightsail disks service', () => {
  beforeEach(() => {
    lightsailMock.reset();
  });

  describe('toDiskSummary', () => {
    it('should map an attached disk with its device path and key-only tag', () => {
      // Act
      const summary = toDiskSummary(DISK, 'us-east-1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-st-disk',
        arn: DISK.arn,
        createdAt: '2026-11-21T13:57:03.187Z',
        location: { regionName: 'us-east-1', availabilityZone: 'us-east-1b' },
        sizeInGb: 32,
        iops: 100,
        state: 'in-use',
        isAttached: true,
        attachedTo: 'lc-ls-st-web',
        path: '/dev/xvdf',
        addOns: [],
        tags: [
          { key: 'only', value: null },
          { key: 'team', value: 'storage' },
        ],
      });
    });

    it('should fill the defaults for a disk the emulator answers without details', () => {
      // Act
      const summary = toDiskSummary({ name: 'lc-ls-st-disk' }, 'us-east-1');

      // Assert
      expect(summary).toMatchObject({
        state: 'unknown',
        sizeInGb: 0,
        isAttached: false,
        attachedTo: null,
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
      });
    });
  });

  describe('createDisk', () => {
    it('should create the disk with its tags and answer it as read back', async () => {
      // Arrange
      lightsailMock.on(CreateDiskCommand).resolves({});
      lightsailMock.on(GetDiskCommand).resolves({ disk: { ...DISK, state: 'pending' } });

      // Act
      const disk = await createDisk(context, {
        diskName: 'lc-ls-st-disk',
        availabilityZone: 'us-east-1b',
        sizeInGb: 32,
        tags: [{ key: 'only' }, { key: 'team', value: 'storage' }],
      });

      // Assert
      expect(disk.state).toBe('pending');
      expect(lightsailMock.commandCalls(CreateDiskCommand)[0]?.args[0].input).toEqual({
        diskName: 'lc-ls-st-disk',
        availabilityZone: 'us-east-1b',
        sizeInGb: 32,
        tags: [{ key: 'only' }, { key: 'team', value: 'storage' }],
      });
    });

    it('should create a disk from a snapshot with the new size and zone', async () => {
      // Arrange
      lightsailMock.on(CreateDiskFromSnapshotCommand).resolves({});
      lightsailMock.on(GetDiskCommand).resolves({ disk: DISK });

      // Act
      await createDiskFromSnapshot(context, {
        diskName: 'lc-ls-st-copy',
        diskSnapshotName: 'lc-ls-st-snap',
        availabilityZone: 'us-east-1a',
        sizeInGb: 64,
      });

      // Assert
      expect(lightsailMock.commandCalls(CreateDiskFromSnapshotCommand)[0]?.args[0].input).toEqual({
        diskName: 'lc-ls-st-copy',
        diskSnapshotName: 'lc-ls-st-snap',
        availabilityZone: 'us-east-1a',
        sizeInGb: 64,
        tags: undefined,
      });
    });
  });

  describe('disk snapshots', () => {
    it('should map a snapshot with the disk it was taken of', () => {
      // Act
      const summary = toDiskSnapshotSummary(SNAPSHOT, 'us-east-1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-st-snap',
        arn: SNAPSHOT.arn,
        createdAt: '2026-11-21T13:57:03.913Z',
        location: { regionName: 'us-east-1', availabilityZone: 'us-east-1b' },
        sizeInGb: 32,
        state: 'completed',
        progress: '100%',
        fromDiskName: 'lc-ls-st-disk',
        fromDiskArn: DISK.arn,
        fromInstanceName: null,
        fromInstanceArn: null,
        isFromAutoSnapshot: false,
        tags: [{ key: 'a', value: 'b' }],
      });
    });

    it('should read every page of the snapshot list', async () => {
      // Arrange
      lightsailMock
        .on(GetDiskSnapshotsCommand, { pageToken: undefined })
        .resolves({ diskSnapshots: [SNAPSHOT], nextPageToken: 'next' })
        .on(GetDiskSnapshotsCommand, { pageToken: 'next' })
        .resolves({ diskSnapshots: [{ ...SNAPSHOT, name: 'lc-ls-st-snap-2' }] });

      // Act
      const snapshots = await listDiskSnapshots(context);

      // Assert
      expect(snapshots.map((snapshot) => snapshot.name)).toEqual([
        'lc-ls-st-snap',
        'lc-ls-st-snap-2',
      ]);
    });

    it('should create a snapshot of the disk and answer it pending', async () => {
      // Arrange
      lightsailMock.on(CreateDiskSnapshotCommand).resolves({});
      lightsailMock
        .on(GetDiskSnapshotCommand)
        .resolves({ diskSnapshot: { ...SNAPSHOT, state: 'pending', progress: '0%' } });

      // Act
      const snapshot = await createDiskSnapshot(context, {
        diskName: 'lc-ls-st-disk',
        snapshotName: 'lc-ls-st-snap',
      });

      // Assert
      expect(snapshot).toMatchObject({ state: 'pending', progress: '0%' });
      expect(lightsailMock.commandCalls(CreateDiskSnapshotCommand)[0]?.args[0].input).toEqual({
        diskName: 'lc-ls-st-disk',
        diskSnapshotName: 'lc-ls-st-snap',
        tags: undefined,
      });
    });
  });
});
