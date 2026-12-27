import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  CreateAliasCommand,
  CreateKeyCommand,
  DescribeKeyCommand,
  KMSClient,
  ListAliasesCommand,
  ListKeysCommand,
} from '@aws-sdk/client-kms';
import {
  CancelExportTaskCommand,
  CopyDBClusterSnapshotCommand,
  CopyDBSnapshotCommand,
  CreateDBSnapshotCommand,
  DeleteDBClusterAutomatedBackupCommand,
  DeleteDBInstanceAutomatedBackupCommand,
  DeleteDBSnapshotCommand,
  DescribeDBClusterAutomatedBackupsCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBEngineVersionsCommand,
  DescribeDBInstanceAutomatedBackupsCommand,
  DescribeDBSnapshotsCommand,
  DescribeExportTasksCommand,
  ModifyDBSnapshotCommand,
  RDSClient,
  StartExportTaskCommand,
} from '@aws-sdk/client-rds';
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { EXPORT_ROLE_DESCRIPTION } from './exports-service.js';
import { createBackupsRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const iamMock = mockClient(IAMClient);
const kmsMock = mockClient(KMSClient);
const s3Mock = mockClient(S3Client);
const ACCOUNT_ARN = 'arn:aws:rds:us-east-1:000000000000';
const SNAPSHOT_ARN = `${ACCOUNT_ARN}:snapshot:lc-rds-backups-snap`;
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/key-1';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-rds-backups-role';
const CREATED = new Date('2026-11-21T08:31:32.652Z');

function routes() {
  return withApiErrors(createBackupsRoutes(createTestRdsContext()));
}

describe('RDS backups routes', () => {
  beforeEach(() => {
    rdsMock.reset();
    iamMock.reset();
    kmsMock.reset();
    s3Mock.reset();
  });

  describe('snapshots', () => {
    it('should list the manual and automated instance snapshots with the recorded port', async () => {
      // Arrange
      rdsMock.on(DescribeDBSnapshotsCommand).resolves({
        DBSnapshots: [
          {
            DBSnapshotIdentifier: 'lc-rds-backups-snap',
            DBSnapshotArn: SNAPSHOT_ARN,
            DBInstanceIdentifier: 'lc-rds-backups-db',
            Status: 'available',
            PercentProgress: 100,
            SnapshotType: 'manual',
            Engine: 'postgres',
            EngineVersion: '16.4',
            SnapshotCreateTime: CREATED,
            AllocatedStorage: 20,
            StorageType: 'gp3',
            Port: 5433,
            AvailabilityZone: 'us-east-1a',
            Encrypted: false,
            TagList: [{ Key: 'team', Value: 'backups' }],
          },
          {
            DBSnapshotIdentifier: 'rds:lc-rds-backups-db-2026-11-21-08-31',
            SnapshotType: 'automated',
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/db-snapshots');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.snapshots).toEqual([
        expect.objectContaining({
          kind: 'instance',
          id: 'lc-rds-backups-snap',
          databaseId: 'lc-rds-backups-db',
          port: 5433,
          allocatedStorage: 20,
          vpcId: null,
          createTime: CREATED.toISOString(),
          snapshotType: 'manual',
          tags: [{ key: 'team', value: 'backups' }],
        }),
        expect.objectContaining({
          id: 'rds:lc-rds-backups-db-2026-11-21-08-31',
          snapshotType: 'automated',
        }),
      ]);
      const { input } = rdsMock.commandCalls(DescribeDBSnapshotsCommand)[0]?.args[0] ?? {};
      // Without a type RDS answers the manual and the automated ones
      expect(input).not.toHaveProperty('SnapshotType');
    });

    it('should show no port or storage for a cluster snapshot', async () => {
      // Arrange
      rdsMock.on(DescribeDBClusterSnapshotsCommand).resolves({
        DBClusterSnapshots: [
          {
            DBClusterSnapshotIdentifier: 'lc-rds-backups-clsnap',
            DBClusterIdentifier: 'lc-rds-backups-cl',
            Status: 'available',
            Engine: 'aurora-postgresql',
            EngineMode: 'provisioned',
            Port: 0,
            AllocatedStorage: 0,
            AvailabilityZones: ['us-east-1a', 'us-east-1b'],
            StorageEncrypted: true,
            KmsKeyId: 'key-1',
            SourceDBClusterSnapshotArn: `${ACCOUNT_ARN}:cluster-snapshot:lc-rds-backups-src`,
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/db-cluster-snapshots/lc-rds-backups-clsnap');

      // Assert
      expect(response.body?.snapshot).toMatchObject({
        kind: 'cluster',
        port: null,
        allocatedStorage: null,
        encrypted: true,
        availabilityZones: ['us-east-1a', 'us-east-1b'],
        sourceSnapshot: `${ACCOUNT_ARN}:cluster-snapshot:lc-rds-backups-src`,
      });
    });

    it('should answer 404 for a missing snapshot', async () => {
      // Arrange
      rdsMock
        .on(DescribeDBSnapshotsCommand)
        .rejects(rdsFault('DBSnapshotNotFoundFault', 404, 'DBSnapshot not found: lc-rds-nope'));

      // Act
      const response = await callRoute(routes(), '/db-snapshots/lc-rds-nope');

      // Assert
      expect(response.status).toBe(404);
    });

    it('should take a snapshot of an instance', async () => {
      // Arrange
      rdsMock.on(CreateDBSnapshotCommand).resolves({
        DBSnapshot: { DBSnapshotIdentifier: 'lc-rds-backups-new', Status: 'creating' },
      });

      // Act
      const response = await callRoute(routes(), '/db-snapshots', 'POST', {
        snapshotId: 'lc-rds-backups-new',
        instanceId: 'lc-rds-backups-db',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body?.snapshot).toMatchObject({
        id: 'lc-rds-backups-new',
        status: 'creating',
      });
      expect(rdsMock.commandCalls(CreateDBSnapshotCommand)[0]?.args[0].input).toEqual({
        DBSnapshotIdentifier: 'lc-rds-backups-new',
        DBInstanceIdentifier: 'lc-rds-backups-db',
      });
    });

    it('should refuse a snapshot name RDS would refuse', async () => {
      // Act
      const response = await callRoute(routes(), '/db-snapshots', 'POST', {
        snapshotId: 'bad--name-',
        instanceId: 'lc-rds-backups-db',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(CreateDBSnapshotCommand)).toHaveLength(0);
    });

    it('should answer 409 when the snapshot name is taken', async () => {
      // Arrange
      rdsMock
        .on(CopyDBSnapshotCommand)
        .rejects(rdsFault('DBSnapshotAlreadyExistsFault', 400, 'already exists'));

      // Act
      const response = await callRoute(routes(), '/db-snapshots/lc-rds-backups-snap/copy', 'POST', {
        targetSnapshotId: 'lc-rds-backups-snap',
        copyTags: false,
      });

      // Assert
      expect(response.status).toBe(409);
    });

    it('should copy a cluster snapshot with its tags and a KMS key', async () => {
      // Arrange
      rdsMock.on(CopyDBClusterSnapshotCommand).resolves({
        DBClusterSnapshot: {
          DBClusterSnapshotIdentifier: 'lc-rds-backups-copy',
          Status: 'copying',
        },
      });

      // Act
      const response = await callRoute(
        routes(),
        '/db-cluster-snapshots/lc-rds-backups-clsnap/copy',
        'POST',
        { targetSnapshotId: 'lc-rds-backups-copy', copyTags: true, kmsKeyId: KEY_ARN },
      );

      // Assert
      expect(response.status).toBe(201);
      expect(rdsMock.commandCalls(CopyDBClusterSnapshotCommand)[0]?.args[0].input).toEqual({
        SourceDBClusterSnapshotIdentifier: 'lc-rds-backups-clsnap',
        TargetDBClusterSnapshotIdentifier: 'lc-rds-backups-copy',
        CopyTags: true,
        KmsKeyId: KEY_ARN,
      });
    });

    it('should list the versions a snapshot can be upgraded to', async () => {
      // Arrange
      rdsMock
        .on(DescribeDBSnapshotsCommand, { DBSnapshotIdentifier: 'lc-snap' })
        .resolves({ DBSnapshots: [{ Engine: 'postgres', EngineVersion: '16.4' }] })
        .on(DescribeDBEngineVersionsCommand, { Engine: 'postgres', EngineVersion: '16.4' })
        .resolves({
          DBEngineVersions: [
            {
              ValidUpgradeTarget: [
                { EngineVersion: '16.13', IsMajorVersionUpgrade: false },
                { EngineVersion: '17.4', IsMajorVersionUpgrade: true },
              ],
            },
          ],
        });

      // Act
      const response = await callRoute(routes(), '/db-snapshots/lc-snap/upgrade-targets');

      // Assert
      expect(response.body?.upgradeTargets).toEqual([
        { version: '16.13', description: null, isMajorUpgrade: false },
        { version: '17.4', description: null, isMajorUpgrade: true },
      ]);
    });

    it('should upgrade a snapshot to the given version and change nothing else', async () => {
      // Arrange
      rdsMock.on(ModifyDBSnapshotCommand).resolves({
        DBSnapshot: { DBSnapshotIdentifier: 'lc-snap', EngineVersion: '17.4', Status: 'upgrading' },
      });

      // Act
      const response = await callRoute(routes(), '/db-snapshots/lc-snap', 'PATCH', {
        engineVersion: '17.4',
      });

      // Assert
      expect(response.body?.snapshot).toMatchObject({ id: 'lc-snap', status: 'upgrading' });
      expect(rdsMock.commandCalls(ModifyDBSnapshotCommand)[0]?.args[0].input).toEqual({
        DBSnapshotIdentifier: 'lc-snap',
        EngineVersion: '17.4',
      });
    });

    it('should delete a snapshot', async () => {
      // Arrange
      rdsMock.on(DeleteDBSnapshotCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/db-snapshots/lc-rds-backups-snap', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(DeleteDBSnapshotCommand)[0]?.args[0].input).toEqual({
        DBSnapshotIdentifier: 'lc-rds-backups-snap',
      });
    });
  });

  describe('export tasks', () => {
    const startBody = {
      exportTaskId: 'lc-rds-backups-export',
      sourceArn: SNAPSHOT_ARN,
      s3Bucket: 'lc-rds-backups-bucket',
      s3Prefix: 'exports/daily',
      iamRoleArn: ROLE_ARN,
      kmsKeyId: KEY_ARN,
      exportOnly: ['postgres.public.orders'],
    };

    it('should start an export task with every setting', async () => {
      // Arrange
      rdsMock.on(StartExportTaskCommand).resolves({
        ExportTaskIdentifier: 'lc-rds-backups-export',
        Status: 'STARTING',
        S3Bucket: 'lc-rds-backups-bucket',
        S3Prefix: 'exports/daily',
        SourceType: 'SNAPSHOT',
      });

      // Act
      const response = await callRoute(routes(), '/export-tasks', 'POST', startBody);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body?.exportTask).toMatchObject({
        status: 'STARTING',
        s3Prefix: 'exports/daily',
      });
      expect(rdsMock.commandCalls(StartExportTaskCommand)[0]?.args[0].input).toEqual({
        ExportTaskIdentifier: 'lc-rds-backups-export',
        SourceArn: SNAPSHOT_ARN,
        S3BucketName: 'lc-rds-backups-bucket',
        S3Prefix: 'exports/daily',
        IamRoleArn: ROLE_ARN,
        KmsKeyId: KEY_ARN,
        ExportOnly: ['postgres.public.orders'],
      });
    });

    it('should refuse an export identifier the emulator would accept but RDS would not', async () => {
      // Act
      const response = await callRoute(routes(), '/export-tasks', 'POST', {
        ...startBody,
        exportTaskId: '1bad--id',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(StartExportTaskCommand)).toHaveLength(0);
    });

    it('should refuse an export without a KMS key', async () => {
      // Act
      const response = await callRoute(routes(), '/export-tasks', 'POST', {
        ...startBody,
        kmsKeyId: undefined,
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should list the export tasks with their times', async () => {
      // Arrange
      rdsMock.on(DescribeExportTasksCommand).resolves({
        ExportTasks: [
          {
            ExportTaskIdentifier: 'lc-rds-backups-export',
            SourceArn: SNAPSHOT_ARN,
            Status: 'COMPLETE',
            PercentProgress: 100,
            S3Bucket: 'lc-rds-backups-bucket',
            SnapshotTime: CREATED,
            TaskStartTime: CREATED,
            TaskEndTime: CREATED,
            SourceType: 'SNAPSHOT',
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/export-tasks');

      // Assert
      expect(response.body?.exportTasks).toEqual([
        expect.objectContaining({
          id: 'lc-rds-backups-export',
          status: 'COMPLETE',
          s3Prefix: null,
          exportOnly: [],
          taskEndTime: CREATED.toISOString(),
        }),
      ]);
    });

    it('should answer 409 when the task has already finished', async () => {
      // Arrange
      rdsMock
        .on(CancelExportTaskCommand)
        .rejects(rdsFault('InvalidExportTaskStateFault', 400, 'is in state COMPLETE'));

      // Act
      const response = await callRoute(
        routes(),
        '/export-tasks/lc-rds-backups-export/cancel',
        'POST',
      );

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('automated backups', () => {
    it('should list instance and cluster backups together', async () => {
      // Arrange
      rdsMock.on(DescribeDBInstanceAutomatedBackupsCommand).resolves({
        DBInstanceAutomatedBackups: [
          {
            DBInstanceIdentifier: 'lc-rds-backups-db',
            DbiResourceId: 'db-ABC',
            Status: 'retained',
            Engine: 'postgres',
            AvailabilityZone: 'us-east-1a',
            Region: 'us-east-1',
            RestoreWindow: { EarliestTime: CREATED, LatestTime: CREATED },
          },
        ],
      });
      rdsMock.on(DescribeDBClusterAutomatedBackupsCommand).resolves({
        DBClusterAutomatedBackups: [
          {
            DBClusterIdentifier: 'lc-rds-backups-cl',
            DbClusterResourceId: 'cluster-ABC',
            Status: 'active',
            Engine: 'aurora-postgresql',
            StorageEncrypted: true,
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/automated-backups');

      // Assert
      expect(response.body?.automatedBackups).toEqual([
        expect.objectContaining({
          kind: 'instance',
          resourceId: 'db-ABC',
          status: 'retained',
          earliestRestorableTime: CREATED.toISOString(),
        }),
        expect.objectContaining({
          kind: 'cluster',
          resourceId: 'cluster-ABC',
          availabilityZone: null,
          encrypted: true,
        }),
      ]);
    });

    it('should start an instance window at its creation, which the emulator reports too early', async () => {
      // Arrange
      const weekBefore = new Date(CREATED.getTime() - 7 * 24 * 60 * 60 * 1000);
      rdsMock.on(DescribeDBInstanceAutomatedBackupsCommand).resolves({
        DBInstanceAutomatedBackups: [
          {
            DBInstanceIdentifier: 'lc-rds-backups-db',
            DbiResourceId: 'db-ABC',
            Status: 'active',
            InstanceCreateTime: CREATED,
            RestoreWindow: { EarliestTime: weekBefore, LatestTime: CREATED },
          },
        ],
      });
      rdsMock
        .on(DescribeDBClusterAutomatedBackupsCommand)
        .resolves({ DBClusterAutomatedBackups: [] });

      // Act
      const response = await callRoute(routes(), '/automated-backups');

      // Assert
      expect(response.body?.automatedBackups).toEqual([
        expect.objectContaining({ earliestRestorableTime: CREATED.toISOString() }),
      ]);
    });

    it('should delete a retained instance backup by its resource ID', async () => {
      // Arrange
      rdsMock.on(DeleteDBInstanceAutomatedBackupCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/automated-backups/instances/db-ABC', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(
        rdsMock.commandCalls(DeleteDBInstanceAutomatedBackupCommand)[0]?.args[0].input,
      ).toEqual({ DbiResourceId: 'db-ABC' });
    });

    it('should delete a retained cluster backup by its resource ID', async () => {
      // Arrange
      rdsMock.on(DeleteDBClusterAutomatedBackupCommand).resolves({});

      // Act
      const response = await callRoute(
        routes(),
        '/automated-backups/clusters/cluster-ABC',
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(DeleteDBClusterAutomatedBackupCommand)[0]?.args[0].input).toEqual(
        { DbClusterResourceId: 'cluster-ABC' },
      );
    });

    it('should answer 404 for a backup that is gone', async () => {
      // Arrange
      rdsMock
        .on(DeleteDBInstanceAutomatedBackupCommand)
        .rejects(rdsFault('DBInstanceAutomatedBackupNotFoundFault', 404));

      // Act
      const response = await callRoute(routes(), '/automated-backups/instances/db-NOPE', 'DELETE');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('export pickers', () => {
    it('should list the buckets', async () => {
      // Arrange
      s3Mock.on(ListBucketsCommand).resolves({
        Buckets: [{ Name: 'lc-rds-backups-bucket', CreationDate: CREATED }],
      });

      // Act
      const response = await callRoute(routes(), '/export/s3-buckets');

      // Assert
      expect(response.body?.buckets).toEqual([
        { name: 'lc-rds-backups-bucket', createdAt: CREATED.toISOString() },
      ]);
    });

    it('should list roles with the services they trust', async () => {
      // Arrange
      const trust = encodeURIComponent(
        JSON.stringify({
          Statement: [{ Principal: { Service: 'export.rds.amazonaws.com' } }],
        }),
      );
      iamMock.on(ListRolesCommand).resolves({
        Roles: [
          {
            RoleName: 'lc-rds-backups-role',
            Arn: ROLE_ARN,
            Path: '/',
            RoleId: 'AROA1',
            CreateDate: CREATED,
            AssumeRolePolicyDocument: trust,
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/export/service-roles');

      // Assert
      expect(response.body?.roles).toEqual([
        expect.objectContaining({ arn: ROLE_ARN, servicePrincipals: ['export.rds.amazonaws.com'] }),
      ]);
    });

    it('should create a role RDS exports can assume with the bucket policy', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-rds-backups-role',
          Arn: ROLE_ARN,
          Path: '/',
          RoleId: 'AROA1',
          CreateDate: CREATED,
        },
      });
      iamMock.on(PutRolePolicyCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/export/service-roles', 'POST', {
        roleName: 'lc-rds-backups-role',
        bucketName: 'lc-rds-backups-bucket',
      });

      // Assert
      expect(response.status).toBe(201);
      const trustPolicy = JSON.parse(
        iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument ?? '{}',
      );
      expect(trustPolicy.Statement[0].Principal).toEqual({ Service: 'export.rds.amazonaws.com' });
      const policyInput = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
      expect(policyInput?.PolicyName).toBe('ExportPolicy');
      expect(JSON.parse(policyInput?.PolicyDocument ?? '{}').Statement[0]).toMatchObject({
        Action: expect.arrayContaining(['s3:GetBucketLocation', 's3:PutObject*']),
        Resource: ['arn:aws:s3:::lc-rds-backups-bucket', 'arn:aws:s3:::lc-rds-backups-bucket/*'],
      });
    });

    it('should delete a role that it made for an export, and no other one', async () => {
      // Arrange
      const role = { RoleName: 'lc-role', Arn: ROLE_ARN, Path: '/', RoleId: 'AROA1' };
      iamMock.on(GetRoleCommand, { RoleName: 'lc-role' }).resolves({
        Role: { ...role, CreateDate: CREATED, Description: EXPORT_ROLE_DESCRIPTION },
      });
      iamMock.on(GetRoleCommand, { RoleName: 'lc-other' }).resolves({
        Role: { ...role, RoleName: 'lc-other', CreateDate: CREATED, Description: 'My role' },
      });
      iamMock
        .on(ListRolePoliciesCommand)
        .resolves({ PolicyNames: ['ExportPolicy'] })
        .on(DeleteRolePolicyCommand)
        .resolves({})
        .on(DeleteRoleCommand)
        .resolves({});

      // Act
      const other = await callRoute(routes(), '/export/service-roles/lc-other', 'DELETE');
      const own = await callRoute(routes(), '/export/service-roles/lc-role', 'DELETE');

      // Assert
      expect(other.status).toBe(400);
      expect(own.status).toBe(204);
      expect(iamMock.commandCalls(DeleteRoleCommand).map((call) => call.args[0].input)).toEqual([
        { RoleName: 'lc-role' },
      ]);
    });

    it('should list only the enabled symmetric keys, with their aliases', async () => {
      // Arrange
      kmsMock.on(ListAliasesCommand).resolves({
        Aliases: [
          { AliasName: 'alias/aws/rds', TargetKeyId: 'key-aws' },
          { AliasName: 'alias/lc-rds-backups', TargetKeyId: 'key-1' },
        ],
      });
      kmsMock.on(ListKeysCommand).resolves({
        Keys: [{ KeyId: 'key-1' }, { KeyId: 'key-aws' }, { KeyId: 'key-gone' }],
      });
      const usable = {
        KeyState: 'Enabled',
        KeyUsage: 'ENCRYPT_DECRYPT',
        KeySpec: 'SYMMETRIC_DEFAULT',
      } as const;
      kmsMock
        .on(DescribeKeyCommand, { KeyId: 'key-1' })
        .resolves({
          KeyMetadata: { ...usable, KeyId: 'key-1', Arn: KEY_ARN, KeyManager: 'CUSTOMER' },
        })
        .on(DescribeKeyCommand, { KeyId: 'key-aws' })
        .resolves({ KeyMetadata: { ...usable, KeyId: 'key-aws', KeyManager: 'AWS' } })
        .on(DescribeKeyCommand, { KeyId: 'key-gone' })
        .resolves({ KeyMetadata: { ...usable, KeyId: 'key-gone', KeyState: 'PendingDeletion' } });

      // Act
      const response = await callRoute(routes(), '/export/kms-keys');

      // Assert
      // On a new emulator the lists have aws/rds only after its alias was described
      const [first] = kmsMock.calls().map((call) => call.args[0]);
      expect(first).toBeInstanceOf(DescribeKeyCommand);
      expect(first?.input).toEqual({ KeyId: 'alias/aws/rds' });
      expect(response.body?.keys).toEqual([
        expect.objectContaining({
          id: 'key-1',
          arn: KEY_ARN,
          aliases: ['alias/lc-rds-backups'],
          keyManager: 'CUSTOMER',
        }),
        expect.objectContaining({ id: 'key-aws', aliases: ['alias/aws/rds'], keyManager: 'AWS' }),
      ]);
    });

    it('should create a key with its alias', async () => {
      // Arrange
      kmsMock.on(ListAliasesCommand).resolves({ Aliases: [] });
      kmsMock.on(CreateKeyCommand).resolves({ KeyMetadata: { KeyId: 'key-2', Arn: KEY_ARN } });
      kmsMock.on(CreateAliasCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/export/kms-keys', 'POST', {
        alias: 'lc-rds-backups-key',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body?.key).toMatchObject({
        id: 'key-2',
        aliases: ['alias/lc-rds-backups-key'],
      });
      expect(kmsMock.commandCalls(CreateAliasCommand)[0]?.args[0].input).toEqual({
        AliasName: 'alias/lc-rds-backups-key',
        TargetKeyId: 'key-2',
      });
      // The export form and the zero-ETL form both make keys here
      expect(kmsMock.commandCalls(CreateKeyCommand)[0]?.args[0].input.Description).toBe(
        'Created by Playground for Amazon RDS',
      );
    });

    it('should make no key when the alias is taken', async () => {
      // Arrange
      kmsMock.on(ListAliasesCommand).resolves({
        Aliases: [{ AliasName: 'alias/lc-rds-backups-key', TargetKeyId: 'key-1' }],
      });

      // Act
      const response = await callRoute(routes(), '/export/kms-keys', 'POST', {
        alias: 'lc-rds-backups-key',
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body?.error).toMatchObject({
        message: 'An alias with the name alias/lc-rds-backups-key already exists.',
      });
      expect(kmsMock.commandCalls(CreateKeyCommand)).toHaveLength(0);
    });

    it('should refuse an alias in the reserved aws/ namespace', async () => {
      // Act
      const response = await callRoute(routes(), '/export/kms-keys', 'POST', {
        alias: 'alias/aws/mine',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(kmsMock.commandCalls(CreateKeyCommand)).toHaveLength(0);
    });
  });
});
