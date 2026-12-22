import {
  DescribeFastSnapshotRestoresCommand,
  DescribeLockedSnapshotsCommand,
  DescribeSnapshotAttributeCommand,
  DisableFastSnapshotRestoresCommand,
  EC2Client,
  EnableFastSnapshotRestoresCommand,
  LockSnapshotCommand,
  ModifySnapshotAttributeCommand,
  RestoreSnapshotTierCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSnapshotSettingsRoutes } from './snapshot-settings-routes.js';

const SNAPSHOT_ID = 'snap-0000000000000000a';
const OTHER_SNAPSHOT_ID = 'snap-0000000000000000b';
const SHARED_ACCOUNT = '111122223333';
const NEW_ACCOUNT = '444455556666';
const EXPIRES = new Date('2027-01-15T10:00:00.000Z');

const ec2Mock = mockClient(EC2Client);
const routes = createSnapshotSettingsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 snapshot settings routes', () => {
  describe('PUT /:snapshotId/permissions', () => {
    it('should send only the accounts and the group that changed', async () => {
      // Arrange
      ec2Mock.on(DescribeSnapshotAttributeCommand).resolves({
        CreateVolumePermissions: [{ UserId: SHARED_ACCOUNT }, { Group: 'all' }],
      });
      ec2Mock.on(ModifySnapshotAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/permissions`, 'PUT', {
        public: false,
        accountIds: [SHARED_ACCOUNT, NEW_ACCOUNT],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifySnapshotAttributeCommand)[0]?.args[0].input).toMatchObject({
        SnapshotId: SNAPSHOT_ID,
        CreateVolumePermission: { Add: [{ UserId: NEW_ACCOUNT }], Remove: [{ Group: 'all' }] },
      });
    });

    it('should send nothing when the permissions are the same', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSnapshotAttributeCommand)
        .resolves({ CreateVolumePermissions: [{ UserId: SHARED_ACCOUNT }] });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/permissions`, 'PUT', {
        public: false,
        accountIds: [SHARED_ACCOUNT],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifySnapshotAttributeCommand)).toHaveLength(0);
    });

    it('should refuse an account ID that is not 12 digits', async () => {
      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/permissions`, 'PUT', {
        public: false,
        accountIds: ['1234'],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('GET /:snapshotId/lock', () => {
    it('should find the lock on a later page without asking for the ID', async () => {
      // Arrange
      ec2Mock
        .on(DescribeLockedSnapshotsCommand)
        .resolvesOnce({
          Snapshots: [{ SnapshotId: OTHER_SNAPSHOT_ID, LockState: 'governance' }],
          NextToken: 'page-2',
        })
        .resolvesOnce({
          Snapshots: [
            {
              SnapshotId: SNAPSHOT_ID,
              LockState: 'compliance-cooloff',
              LockDuration: 30,
              CoolOffPeriod: 24,
              LockExpiresOn: EXPIRES,
            },
          ],
        });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/lock`);

      // Assert
      expect(response.body).toMatchObject({
        lock: {
          state: 'compliance-cooloff',
          durationDays: 30,
          coolOffHours: 24,
          expiresOn: EXPIRES.toISOString(),
        },
      });
      expect(ec2Mock.commandCalls(DescribeLockedSnapshotsCommand)[1]?.args[0].input).toEqual({
        NextToken: 'page-2',
      });
    });

    it('should answer null for a snapshot without a lock', async () => {
      // Arrange
      ec2Mock.on(DescribeLockedSnapshotsCommand).resolves({ Snapshots: [] });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/lock`);

      // Assert
      expect(response.body).toEqual({ lock: null });
    });
  });

  describe('PUT /:snapshotId/lock', () => {
    it('should lock until the given date', async () => {
      // Arrange
      ec2Mock.on(LockSnapshotCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/lock`, 'PUT', {
        mode: 'compliance',
        expirationDate: EXPIRES.toISOString(),
        coolOffHours: 24,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(LockSnapshotCommand)[0]?.args[0].input).toMatchObject({
        SnapshotId: SNAPSHOT_ID,
        LockMode: 'compliance',
        ExpirationDate: EXPIRES,
        CoolOffPeriod: 24,
      });
    });

    it.each([
      ['both a duration and a date', { durationDays: 1, expirationDate: EXPIRES.toISOString() }],
      ['neither a duration nor a date', {}],
      ['a cooling-off period of a governance lock', { durationDays: 1, coolOffHours: 1 }],
    ])('should refuse %s', async (_case, lock) => {
      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/lock`, 'PUT', {
        mode: 'governance',
        ...lock,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('PUT /:snapshotId/fast-restores', () => {
    beforeEach(() => {
      ec2Mock.on(DescribeFastSnapshotRestoresCommand).resolves({
        FastSnapshotRestores: [
          { SnapshotId: SNAPSHOT_ID, AvailabilityZone: 'us-east-1b', State: 'enabled' },
          { SnapshotId: SNAPSHOT_ID, AvailabilityZone: 'us-east-1a', State: 'disabled' },
        ],
      });
    });

    it('should enable the new zones and disable the ones left out', async () => {
      // Arrange
      ec2Mock.on(EnableFastSnapshotRestoresCommand).resolves({ Unsuccessful: [] });
      ec2Mock.on(DisableFastSnapshotRestoresCommand).resolves({ Unsuccessful: [] });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/fast-restores`, 'PUT', {
        availabilityZones: ['us-east-1a'],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(EnableFastSnapshotRestoresCommand)[0]?.args[0].input.AvailabilityZones,
      ).toEqual(['us-east-1a']);
      expect(
        ec2Mock.commandCalls(DisableFastSnapshotRestoresCommand)[0]?.args[0].input
          .AvailabilityZones,
      ).toEqual(['us-east-1b']);
    });

    it('should answer the error of a zone that the call reports as unsuccessful', async () => {
      // Arrange
      ec2Mock.on(EnableFastSnapshotRestoresCommand).resolves({
        Unsuccessful: [
          {
            SnapshotId: SNAPSHOT_ID,
            FastSnapshotRestoreStateErrors: [
              {
                AvailabilityZone: 'us-east-1a',
                Error: { Code: 'InvalidSnapshot.State', Message: 'The snapshot is pending.' },
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/fast-restores`, 'PUT', {
        availabilityZones: ['us-east-1a', 'us-east-1b'],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { message: 'us-east-1a: The snapshot is pending.' },
      });
    });
  });

  describe('POST /:snapshotId/restore', () => {
    it.each([
      [{}, { PermanentRestore: true }],
      [{ temporaryDays: 7 }, { TemporaryRestoreDays: 7 }],
    ])('should restore with %j', async (body, expected) => {
      // Arrange
      ec2Mock.on(RestoreSnapshotTierCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${SNAPSHOT_ID}/restore`, 'POST', body);

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(RestoreSnapshotTierCommand)[0]?.args[0].input).toEqual({
        SnapshotId: SNAPSHOT_ID,
        ...expected,
      });
    });
  });
});
