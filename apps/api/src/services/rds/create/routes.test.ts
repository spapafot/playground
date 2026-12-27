import {
  DescribeKeyCommand,
  KMSClient,
  ListAliasesCommand,
  ListKeysCommand,
} from '@aws-sdk/client-kms';
import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  CreateDBInstanceReadReplicaCommand,
  DeleteDBClusterCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  DescribeDBParameterGroupsCommand,
  DescribeDBSnapshotsCommand,
  DescribeOptionGroupsCommand,
  DescribeOrderableDBInstanceOptionsCommand,
  DescribeValidDBInstanceModificationsCommand,
  ModifyDBClusterCommand,
  ModifyDBInstanceCommand,
  RDSClient,
  RestoreDBClusterFromSnapshotCommand,
  RestoreDBInstanceToPointInTimeCommand,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createCreateRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const kmsMock = mockClient(KMSClient);
const CLUSTER_ID = 'lc-rds-create-apg';
const ZONES = ['us-east-1a', 'us-east-1b', 'us-east-1c'];

function routes() {
  return withApiErrors(createCreateRoutes(createTestRdsContext()));
}

function instanceResponse(id: string, overrides: Record<string, unknown> = {}) {
  return {
    DBInstance: {
      DBInstanceIdentifier: id,
      DBInstanceStatus: 'creating',
      Engine: 'postgres',
      Endpoint: { Address: '0.0.0.0', Port: 9300 },
      ...overrides,
    },
  };
}

function clusterResponse(overrides: Record<string, unknown> = {}) {
  return {
    DBCluster: {
      DBClusterIdentifier: CLUSTER_ID,
      Status: 'creating',
      Engine: 'aurora-postgresql',
      EngineVersion: '16.13',
      Endpoint: '0.0.0.0',
      Port: 9301,
      AvailabilityZones: ZONES,
      ...overrides,
    },
  };
}

describe('RDS create routes', () => {
  beforeEach(() => {
    rdsMock.reset();
    kmsMock.reset();
  });

  describe('POST /db-instances', () => {
    it('should create a lowercased instance with a managed password and answer 201', async () => {
      rdsMock.on(CreateDBInstanceCommand).resolves(instanceResponse('lc-rds-create-pg'));

      const response = await callRoute(routes(), '/db-instances', 'POST', {
        id: 'LC-RDS-Create-PG',
        engine: 'postgres',
        engineVersion: '18.3',
        instanceClass: 'db.t4g.micro',
        masterUsername: 'postgres',
        masterPassword: 'ignored-pass',
        manageMasterPassword: true,
        storageType: 'gp3',
        allocatedStorage: 20,
        vpcSecurityGroupIds: ['sg-1'],
        storageEncrypted: false,
        kmsKeyId: 'ignored-key',
        monitoring: { databaseInsightsMode: 'standard', performanceInsights: false },
        tags: [{ key: 'team', value: 'data' }],
      });

      expect(response.status).toBe(201);
      expect(response.body?.instance).toMatchObject({
        id: 'lc-rds-create-pg',
        endpoint: { address: '127.0.0.1', port: 9300 },
      });
      const input = rdsMock.commandCalls(CreateDBInstanceCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        DBInstanceIdentifier: 'lc-rds-create-pg',
        Engine: 'postgres',
        EngineVersion: '18.3',
        ManageMasterUserPassword: true,
        VpcSecurityGroupIds: ['sg-1'],
        DatabaseInsightsMode: 'standard',
        EnablePerformanceInsights: false,
        Tags: [{ Key: 'team', Value: 'data' }],
      });
      expect(input?.MasterUserPassword).toBeUndefined();
      expect(input?.KmsKeyId).toBeUndefined();
    });

    it('should add a reader with the version of its cluster and no cluster settings', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({ DBClusters: [clusterResponse().DBCluster] });
      rdsMock.on(CreateDBInstanceCommand).resolves(instanceResponse('lc-rds-create-reader'));

      const response = await callRoute(routes(), '/db-instances', 'POST', {
        id: 'lc-rds-create-reader',
        engine: 'aurora-postgresql',
        engineVersion: '17.9',
        clusterId: CLUSTER_ID,
        instanceClass: 'db.serverless',
        promotionTier: 2,
        masterUsername: 'postgres',
        backupRetentionPeriod: 7,
      });

      expect(response.status).toBe(201);
      const input = rdsMock.commandCalls(CreateDBInstanceCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ DBClusterIdentifier: CLUSTER_ID, PromotionTier: 2 });
      expect(input?.MasterUsername).toBeUndefined();
      expect(input?.BackupRetentionPeriod).toBeUndefined();
      expect(input?.EngineVersion).toBe('16.13');
    });

    it('should refuse an identifier with two consecutive hyphens without calling RDS', async () => {
      const response = await callRoute(routes(), '/db-instances', 'POST', {
        id: 'lc--bad',
        engine: 'mysql',
        instanceClass: 'db.t3.micro',
      });

      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(CreateDBInstanceCommand)).toHaveLength(0);
    });

    it('should answer 409 when the identifier is taken', async () => {
      rdsMock
        .on(CreateDBInstanceCommand)
        .rejects(rdsFault('DBInstanceAlreadyExistsFault', 400, 'DB instance already exists'));

      const response = await callRoute(routes(), '/db-instances', 'POST', {
        id: 'lc-rds-create-pg',
        engine: 'postgres',
        instanceClass: 'db.t3.micro',
      });

      expect(response.status).toBe(409);
    });
  });

  describe('POST /db-clusters', () => {
    it('should create the cluster, its writer and a replica in another zone', async () => {
      rdsMock.on(CreateDBClusterCommand).resolves(clusterResponse());
      rdsMock
        .on(CreateDBInstanceCommand)
        .resolvesOnce(
          instanceResponse(`${CLUSTER_ID}-instance-1`, { AvailabilityZone: 'us-east-1a' }),
        )
        .resolvesOnce(instanceResponse(`${CLUSTER_ID}-instance-1-us-east-1b`));
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ ...clusterResponse({ Status: 'available' }).DBCluster }],
      });

      const response = await callRoute(routes(), '/db-clusters', 'POST', {
        id: CLUSTER_ID,
        engine: 'aurora-postgresql',
        masterUsername: 'postgres',
        manageMasterPassword: true,
        serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 4 },
        writer: { instanceClass: 'db.serverless', publiclyAccessible: false },
        createReplica: true,
        enableHttpEndpoint: true,
        storageEncrypted: true,
      });

      expect(response.status).toBe(201);
      expect(response.body?.cluster).toMatchObject({ id: CLUSTER_ID, status: 'available' });
      expect(response.body?.instances).toHaveLength(2);
      expect(rdsMock.commandCalls(CreateDBClusterCommand)[0]?.args[0].input).toMatchObject({
        EnableHttpEndpoint: true,
        ServerlessV2ScalingConfiguration: { MinCapacity: 0.5, MaxCapacity: 4 },
        ManageMasterUserPassword: true,
        StorageEncrypted: true,
      });
      const [writer, replica] = rdsMock
        .commandCalls(CreateDBInstanceCommand)
        .map((call) => call.args[0].input);
      expect(writer).toMatchObject({
        DBInstanceIdentifier: `${CLUSTER_ID}-instance-1`,
        DBClusterIdentifier: CLUSTER_ID,
        DBInstanceClass: 'db.serverless',
        EngineVersion: '16.13',
      });
      expect(replica).toMatchObject({
        DBInstanceIdentifier: `${CLUSTER_ID}-instance-1-us-east-1b`,
        AvailabilityZone: 'us-east-1b',
        EngineVersion: '16.13',
      });
    });

    it('should delete the cluster again when its writer cannot be created', async () => {
      rdsMock.on(CreateDBClusterCommand).resolves(clusterResponse());
      rdsMock
        .on(CreateDBInstanceCommand)
        .rejects(rdsFault('InvalidParameterValue', 400, 'Invalid DB Instance class: db.x1'));
      rdsMock.on(DeleteDBClusterCommand).resolves({});

      const response = await callRoute(routes(), '/db-clusters', 'POST', {
        id: CLUSTER_ID,
        engine: 'aurora-postgresql',
        masterUsername: 'postgres',
        masterPassword: 'LcCreate-Pass1',
        writer: { instanceClass: 'db.x1' },
      });

      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(DeleteDBClusterCommand)[0]?.args[0].input).toEqual({
        DBClusterIdentifier: CLUSTER_ID,
        SkipFinalSnapshot: true,
      });
    });

    it('should say that the cluster stays when it cannot be deleted either', async () => {
      rdsMock.on(CreateDBClusterCommand).resolves(clusterResponse());
      rdsMock
        .on(CreateDBInstanceCommand)
        .rejects(rdsFault('InvalidParameterValue', 400, 'Invalid DB Instance class: db.x1'));
      rdsMock
        .on(DeleteDBClusterCommand)
        .rejects(rdsFault('InvalidDBClusterStateFault', 400, 'The cluster is creating.'));

      const response = await callRoute(routes(), '/db-clusters', 'POST', {
        id: CLUSTER_ID,
        engine: 'aurora-postgresql',
        masterUsername: 'postgres',
        masterPassword: 'LcCreate-Pass1',
        writer: { instanceClass: 'db.x1' },
      });

      expect(response.status).toBe(400);
      expect(response.body?.error).toMatchObject({
        message: expect.stringMatching(
          /^Invalid DB Instance class: db\.x1.*The DB cluster lc-rds-create-apg stays/,
        ),
      });
    });

    it('should keep the cluster and its writer when the reader cannot be created', async () => {
      rdsMock.on(CreateDBClusterCommand).resolves(clusterResponse());
      rdsMock
        .on(CreateDBInstanceCommand)
        .resolvesOnce(
          instanceResponse(`${CLUSTER_ID}-instance-1`, { AvailabilityZone: 'us-east-1a' }),
        )
        .rejects(rdsFault('InstanceQuotaExceeded', 400, 'Too many instances.'));

      const response = await callRoute(routes(), '/db-clusters', 'POST', {
        id: CLUSTER_ID,
        engine: 'aurora-postgresql',
        masterUsername: 'postgres',
        masterPassword: 'LcCreate-Pass1',
        writer: { instanceClass: 'db.serverless' },
        createReplica: true,
      });

      expect(response.status).toBe(400);
      expect(response.body?.error).toMatchObject({
        message: expect.stringContaining('was created with its writer, but without the reader'),
      });
      expect(rdsMock.commandCalls(DeleteDBClusterCommand)).toHaveLength(0);
    });

    it('should refuse a minimum capacity above the maximum', async () => {
      const response = await callRoute(routes(), '/db-clusters', 'POST', {
        id: CLUSTER_ID,
        engine: 'aurora-mysql',
        serverlessV2Scaling: { minCapacity: 8, maxCapacity: 2 },
        writer: { instanceClass: 'db.serverless' },
      });

      expect(response.status).toBe(400);
    });
  });

  describe('PATCH /db-instances/:id', () => {
    it('should send only the changes with the schedule and the log export change', async () => {
      rdsMock
        .on(ModifyDBInstanceCommand)
        .resolves(instanceResponse('lc-rds-create-pg', { DBInstanceStatus: 'modifying' }));

      const response = await callRoute(routes(), '/db-instances/lc-rds-create-pg', 'PATCH', {
        applyImmediately: false,
        instanceClass: 'db.t4g.small',
        port: 5433,
        logExports: { enable: ['upgrade'], disable: [] },
      });

      expect(response.status).toBe(200);
      expect(rdsMock.commandCalls(ModifyDBInstanceCommand)[0]?.args[0].input).toEqual(
        expect.objectContaining({
          DBInstanceIdentifier: 'lc-rds-create-pg',
          ApplyImmediately: false,
          DBInstanceClass: 'db.t4g.small',
          DBPortNumber: 5433,
          CloudwatchLogsExportConfiguration: { EnableLogTypes: ['upgrade'], DisableLogTypes: [] },
        }),
      );
    });

    it('should keep a security group that was added since the form was opened', async () => {
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [
          {
            DBInstanceIdentifier: 'lc-rds-create-pg',
            VpcSecurityGroups: [
              { VpcSecurityGroupId: 'sg-old', Status: 'active' },
              { VpcSecurityGroupId: 'sg-elsewhere', Status: 'active' },
              { VpcSecurityGroupId: 'sg-leaving', Status: 'removing' },
            ],
          },
        ],
      });
      rdsMock.on(ModifyDBInstanceCommand).resolves(instanceResponse('lc-rds-create-pg'));

      await callRoute(routes(), '/db-instances/lc-rds-create-pg', 'PATCH', {
        applyImmediately: true,
        vpcSecurityGroupIds: ['sg-new'],
        loaded: { vpcSecurityGroupIds: ['sg-old'] },
      });

      expect(
        rdsMock.commandCalls(ModifyDBInstanceCommand)[0]?.args[0].input.VpcSecurityGroupIds,
      ).toEqual(['sg-elsewhere', 'sg-new']);
    });

    it('should send a changed retention without the Performance Insights switch', async () => {
      rdsMock.on(ModifyDBInstanceCommand).resolves(instanceResponse('lc-rds-create-pg'));

      await callRoute(routes(), '/db-instances/lc-rds-create-pg', 'PATCH', {
        applyImmediately: true,
        monitoring: { performanceInsightsRetentionPeriod: 31 },
      });

      const input = rdsMock.commandCalls(ModifyDBInstanceCommand)[0]?.args[0].input;
      expect(input?.PerformanceInsightsRetentionPeriod).toBe(31);
      expect(input?.EnablePerformanceInsights).toBeUndefined();
    });

    describe('when the database changed since the form was opened', () => {
      const loaded = {
        vpcSecurityGroupIds: [],
        storage: {
          storageType: 'gp3',
          allocatedStorage: 20,
          iops: 3000,
          storageThroughput: 125,
          maxAllocatedStorage: null,
        },
        monitoring: {
          databaseInsightsMode: 'standard',
          performanceInsightsEnabled: false,
          performanceInsightsRetentionPeriod: null,
        },
        hasBackups: true,
        hasManagedPassword: false,
      };
      const stored = {
        DBInstanceIdentifier: 'lc-rds-create-pg',
        StorageType: 'gp3',
        AllocatedStorage: 20,
        Iops: 3000,
        StorageThroughput: 125,
        DatabaseInsightsMode: 'standard' as const,
        PerformanceInsightsEnabled: false,
        BackupRetentionPeriod: 7,
      };

      async function modify(elsewhere: object, edit: object) {
        rdsMock
          .on(DescribeDBInstancesCommand)
          .resolves({ DBInstances: [{ ...stored, ...elsewhere }] });
        rdsMock.on(ModifyDBInstanceCommand).resolves(instanceResponse('lc-rds-create-pg'));
        const response = await callRoute(routes(), '/db-instances/lc-rds-create-pg', 'PATCH', {
          applyImmediately: true,
          loaded,
          ...edit,
        });
        return { response, saves: rdsMock.commandCalls(ModifyDBInstanceCommand).length };
      }

      it.each([
        ['the size, and the user the IOPS', { AllocatedStorage: 500 }, { iops: 4000 }],
        [
          'the size, which waits for the maintenance window, and the user the threshold',
          { PendingModifiedValues: { AllocatedStorage: 500 } },
          { maxAllocatedStorage: 100 },
        ],
        [
          'the mode of Database Insights, and the user its retention',
          { DatabaseInsightsMode: 'advanced', PerformanceInsightsEnabled: true },
          { monitoring: { performanceInsightsRetentionPeriod: 31 } },
        ],
        [
          'the backups, which are off, and the user their window',
          { BackupRetentionPeriod: 0 },
          { preferredBackupWindow: '03:00-04:00' },
        ],
        [
          'the backups, which are off, and the user their retention',
          { BackupRetentionPeriod: 0 },
          { backupRetentionPeriod: 14 },
        ],
        [
          'the credentials, which Secrets Manager manages, and the user the password',
          { MasterUserSecret: { SecretArn: 'arn:aws:secretsmanager:::secret:rds' } },
          { masterPassword: 'longenough' },
        ],
      ])('should refuse the save when somebody changed %s', async (_case, elsewhere, edit) => {
        const { response, saves } = await modify(elsewhere, edit);

        expect(response.status).toBe(409);
        expect(response.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
        expect(saves).toBe(0);
      });

      it.each([
        ['the retention, and the user the window', { BackupRetentionPeriod: 14 }],
        ['the storage, and the user the window', { AllocatedStorage: 500 }],
      ])('should save when somebody changed %s', async (_case, elsewhere) => {
        const { response, saves } = await modify(elsewhere, {
          preferredBackupWindow: '03:00-04:00',
        });

        expect(response.status).toBe(200);
        expect(saves).toBe(1);
      });
    });
  });

  describe('PATCH /db-clusters/:id', () => {
    it('should turn on the Data API and change the capacity', async () => {
      rdsMock.on(ModifyDBClusterCommand).resolves(clusterResponse({ HttpEndpointEnabled: true }));

      const response = await callRoute(routes(), `/db-clusters/${CLUSTER_ID}`, 'PATCH', {
        applyImmediately: true,
        enableHttpEndpoint: true,
        serverlessV2Scaling: { minCapacity: 1, maxCapacity: 8 },
      });

      expect(response.body?.cluster).toMatchObject({ httpEndpointEnabled: true });
      expect(rdsMock.commandCalls(ModifyDBClusterCommand)[0]?.args[0].input).toMatchObject({
        ApplyImmediately: true,
        EnableHttpEndpoint: true,
        ServerlessV2ScalingConfiguration: { MinCapacity: 1, MaxCapacity: 8 },
      });
    });

    it('should send only the end of the capacity range that changed', async () => {
      rdsMock.on(ModifyDBClusterCommand).resolves(clusterResponse());

      const response = await callRoute(routes(), `/db-clusters/${CLUSTER_ID}`, 'PATCH', {
        applyImmediately: true,
        serverlessV2Scaling: { maxCapacity: 8 },
      });

      expect(response.status).toBe(200);
      expect(
        rdsMock.commandCalls(ModifyDBClusterCommand)[0]?.args[0].input
          .ServerlessV2ScalingConfiguration,
      ).toEqual({ MaxCapacity: 8 });
    });

    it('should refuse a new maximum capacity when somebody changed the minimum', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [
          {
            DBClusterIdentifier: CLUSTER_ID,
            ServerlessV2ScalingConfiguration: { MinCapacity: 4, MaxCapacity: 16 },
          },
        ],
      });

      const response = await callRoute(routes(), `/db-clusters/${CLUSTER_ID}`, 'PATCH', {
        applyImmediately: true,
        serverlessV2Scaling: { maxCapacity: 2 },
        loaded: { capacity: { minCapacity: 0.5, maxCapacity: 16 } },
      });

      expect(response.status).toBe(409);
      expect(rdsMock.commandCalls(ModifyDBClusterCommand)).toHaveLength(0);
    });
  });

  describe('GET /db-instances/:id/valid-modifications', () => {
    it('should answer the storage ranges per type', async () => {
      rdsMock.on(DescribeValidDBInstanceModificationsCommand).resolves({
        ValidDBInstanceModificationsMessage: {
          Storage: [
            {
              StorageType: 'io1',
              StorageSize: [{ From: 100, To: 65536, Step: 1 }],
              ProvisionedIops: [{ From: 1000, To: 256000, Step: 1 }],
              IopsToStorageRatio: [{ From: 0.5, To: 50 }],
              SupportsStorageAutoscaling: true,
            },
          ],
        },
      });

      const response = await callRoute(
        routes(),
        '/db-instances/lc-rds-create-pg/valid-modifications',
      );

      expect(response.body?.storage).toEqual([
        {
          storageType: 'io1',
          sizeRanges: [{ from: 100, to: 65536, step: 1 }],
          iopsRanges: [{ from: 1000, to: 256000, step: 1 }],
          iopsToStorageRatio: { from: 0.5, to: 50 },
          throughputRanges: [],
          supportsStorageAutoscaling: true,
        },
      ]);
    });
  });

  describe('POST /db-instances/:id/read-replicas', () => {
    it('should create the replica of the source', async () => {
      rdsMock
        .on(CreateDBInstanceReadReplicaCommand)
        .resolves(instanceResponse('lc-rds-create-pg-replica'));

      const response = await callRoute(
        routes(),
        '/db-instances/lc-rds-create-pg/read-replicas',
        'POST',
        {
          id: 'lc-rds-create-pg-replica',
          instanceClass: 'db.t4g.small',
          multiAZ: false,
        },
      );

      expect(response.status).toBe(201);
      expect(
        rdsMock.commandCalls(CreateDBInstanceReadReplicaCommand)[0]?.args[0].input,
      ).toMatchObject({
        DBInstanceIdentifier: 'lc-rds-create-pg-replica',
        SourceDBInstanceIdentifier: 'lc-rds-create-pg',
        DBInstanceClass: 'db.t4g.small',
      });
    });
  });

  describe('POST /db-instances/:id/restore-point-in-time', () => {
    it('should restore to the latest restorable time when no time is given', async () => {
      rdsMock
        .on(RestoreDBInstanceToPointInTimeCommand)
        .resolves(instanceResponse('lc-rds-create-pitr'));

      await callRoute(routes(), '/db-instances/lc-rds-create-pg/restore-point-in-time', 'POST', {
        id: 'lc-rds-create-pitr',
      });

      expect(
        rdsMock.commandCalls(RestoreDBInstanceToPointInTimeCommand)[0]?.args[0].input,
      ).toMatchObject({
        SourceDBInstanceIdentifier: 'lc-rds-create-pg',
        TargetDBInstanceIdentifier: 'lc-rds-create-pitr',
        UseLatestRestorableTime: true,
      });
    });

    it('should restore to a custom time', async () => {
      rdsMock
        .on(RestoreDBInstanceToPointInTimeCommand)
        .resolves(instanceResponse('lc-rds-create-pitr'));

      await callRoute(routes(), '/db-instances/lc-rds-create-pg/restore-point-in-time', 'POST', {
        id: 'lc-rds-create-pitr',
        restoreTime: '2026-11-21T08:00:00Z',
      });

      const input = rdsMock.commandCalls(RestoreDBInstanceToPointInTimeCommand)[0]?.args[0].input;
      expect(input?.RestoreTime).toEqual(new Date('2026-11-21T08:00:00Z'));
      expect(input?.UseLatestRestorableTime).toBeUndefined();
    });
  });

  describe('POST /db-cluster-snapshots/:id/restore', () => {
    it("should restore with the snapshot's engine and add the writer", async () => {
      rdsMock.on(DescribeDBClusterSnapshotsCommand).resolves({
        DBClusterSnapshots: [{ Engine: 'aurora-postgresql', EngineVersion: '17.9' }],
      });
      rdsMock.on(RestoreDBClusterFromSnapshotCommand).resolves(clusterResponse());
      rdsMock.on(CreateDBInstanceCommand).resolves(instanceResponse(`${CLUSTER_ID}-instance-1`));
      rdsMock.on(DescribeDBClustersCommand).resolves({ DBClusters: [clusterResponse().DBCluster] });

      const response = await callRoute(routes(), '/db-cluster-snapshots/lc-snap/restore', 'POST', {
        id: CLUSTER_ID,
        writer: { instanceClass: 'db.r6g.large' },
      });

      expect(response.status).toBe(201);
      expect(
        rdsMock.commandCalls(RestoreDBClusterFromSnapshotCommand)[0]?.args[0].input,
      ).toMatchObject({
        SnapshotIdentifier: 'lc-snap',
        DBClusterIdentifier: CLUSTER_ID,
        Engine: 'aurora-postgresql',
        EngineVersion: '17.9',
      });
      expect(rdsMock.commandCalls(CreateDBInstanceCommand)[0]?.args[0].input).toMatchObject({
        DBInstanceClass: 'db.r6g.large',
        DBClusterIdentifier: CLUSTER_ID,
      });
    });
  });

  describe('POST /db-snapshots/:id/migrate', () => {
    const MIGRATION = {
      id: CLUSTER_ID,
      engineVersion: '17.9',
      kmsKeyId: 'alias/aws/rds',
      writer: { instanceClass: 'db.r6g.large' },
    };

    it('should restore the ARN of the snapshot as an Aurora cluster with a writer', async () => {
      rdsMock.on(DescribeDBSnapshotsCommand).resolves({
        DBSnapshots: [{ DBSnapshotArn: 'arn:snapshot:lc-snap', Engine: 'postgres' }],
      });
      rdsMock.on(RestoreDBClusterFromSnapshotCommand).resolves(clusterResponse());
      rdsMock.on(CreateDBInstanceCommand).resolves(instanceResponse(`${CLUSTER_ID}-instance-1`));
      rdsMock.on(DescribeDBClustersCommand).resolves({ DBClusters: [clusterResponse().DBCluster] });

      const response = await callRoute(
        routes(),
        '/db-snapshots/lc-snap/migrate',
        'POST',
        MIGRATION,
      );

      expect(response.status).toBe(201);
      expect(
        rdsMock.commandCalls(RestoreDBClusterFromSnapshotCommand)[0]?.args[0].input,
      ).toMatchObject({
        SnapshotIdentifier: 'arn:snapshot:lc-snap',
        DBClusterIdentifier: CLUSTER_ID,
        Engine: 'aurora-postgresql',
        EngineVersion: '17.9',
        KmsKeyId: 'alias/aws/rds',
      });
      expect(rdsMock.commandCalls(CreateDBInstanceCommand)[0]?.args[0].input).toMatchObject({
        Engine: 'aurora-postgresql',
        DBClusterIdentifier: CLUSTER_ID,
      });
    });

    it.each([
      ['a snapshot of another engine', { DBSnapshots: [{ Engine: 'mariadb' }] }, 400],
      ['a missing snapshot', { DBSnapshots: [] }, 404],
    ])('should create nothing from %s', async (_reason, answer, status) => {
      rdsMock.on(DescribeDBSnapshotsCommand).resolves(answer);

      const response = await callRoute(
        routes(),
        '/db-snapshots/lc-snap/migrate',
        'POST',
        MIGRATION,
      );

      expect(response.status).toBe(status);
      expect(rdsMock.commandCalls(RestoreDBClusterFromSnapshotCommand)).toHaveLength(0);
    });
  });

  describe('GET /create-options', () => {
    it('should list the parameter groups of one family, the default first', async () => {
      rdsMock.on(DescribeDBParameterGroupsCommand).resolves({
        DBParameterGroups: [
          { DBParameterGroupName: 'custom-pg', DBParameterGroupFamily: 'postgres18' },
          { DBParameterGroupName: 'default.mysql8.4', DBParameterGroupFamily: 'mysql8.4' },
          { DBParameterGroupName: 'default.postgres18', DBParameterGroupFamily: 'postgres18' },
        ],
      });

      const response = await callRoute(
        routes(),
        '/create-options/parameter-groups?family=postgres18',
      );

      expect(
        (response.body?.parameterGroups as { name: string }[]).map((group) => group.name),
      ).toEqual(['default.postgres18', 'custom-pg']);
    });

    it('should answer no option groups for Aurora without calling RDS', async () => {
      const response = await callRoute(
        routes(),
        '/create-options/option-groups?engine=aurora-mysql&majorVersion=8.0',
      );

      expect(response.body?.optionGroups).toEqual([]);
      expect(rdsMock.commandCalls(DescribeOptionGroupsCommand)).toHaveLength(0);
    });

    it('should list the enabled keys with their aliases', async () => {
      kmsMock.on(ListAliasesCommand).resolves({
        Aliases: [{ AliasName: 'alias/aws/rds', TargetKeyId: 'key-1' }],
      });
      kmsMock.on(ListKeysCommand).resolves({
        Keys: [
          { KeyId: 'key-1', KeyArn: 'arn:aws:kms:us-east-1:000000000000:key/key-1' },
          { KeyId: 'key-2', KeyArn: 'arn:aws:kms:us-east-1:000000000000:key/key-2' },
        ],
      });
      kmsMock
        .on(DescribeKeyCommand, { KeyId: 'key-1' })
        .resolves({
          KeyMetadata: {
            KeyId: 'key-1',
            KeyState: 'Enabled',
            KeyUsage: 'ENCRYPT_DECRYPT',
            KeyManager: 'AWS',
          },
        })
        .on(DescribeKeyCommand, { KeyId: 'key-2' })
        .resolves({
          KeyMetadata: { KeyId: 'key-2', KeyState: 'Disabled', KeyUsage: 'ENCRYPT_DECRYPT' },
        });

      const response = await callRoute(routes(), '/create-options/kms-keys');

      expect(response.body?.keys).toEqual([
        {
          keyId: 'key-1',
          arn: 'arn:aws:kms:us-east-1:000000000000:key/key-1',
          aliases: ['aws/rds'],
          description: null,
          keyManager: 'AWS',
        },
      ]);
    });

    it('should answer the storage limits of each storage type', async () => {
      rdsMock.on(DescribeOrderableDBInstanceOptionsCommand).resolves({
        OrderableDBInstanceOptions: [
          { StorageType: 'gp3', MinStorageSize: 20, MaxStorageSize: 65536, SupportsIops: true },
          { StorageType: 'io1', MinStorageSize: 100, MaxStorageSize: 65536, MinIopsPerGib: 0.5 },
        ],
      });

      const response = await callRoute(
        routes(),
        '/create-options/storage-options?engine=postgres&engineVersion=18.3&instanceClass=db.t3.micro',
      );

      expect(response.body?.storageOptions).toEqual([
        expect.objectContaining({ storageType: 'gp3', minStorage: 20, supportsIops: true }),
        expect.objectContaining({ storageType: 'io1', minStorage: 100, minIopsPerGib: 0.5 }),
      ]);
    });

    it('should answer 404 for a snapshot that does not exist', async () => {
      rdsMock.on(DescribeDBSnapshotsCommand).resolves({ DBSnapshots: [] });

      const response = await callRoute(routes(), '/create-options/db-snapshots/lc-nope');

      expect(response.status).toBe(404);
    });
  });
});
