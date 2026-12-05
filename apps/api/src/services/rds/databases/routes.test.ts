import {
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DescribeDBClusterEndpointsCommand,
  DescribeDBClustersCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBInstancesCommand,
  DescribeDBLogFilesCommand,
  DescribeDBRecommendationsCommand,
  DescribeDBSnapshotsCommand,
  DescribeEventsCommand,
  DescribePendingMaintenanceActionsCommand,
  DownloadDBLogFilePortionCommand,
  FailoverDBClusterCommand,
  PromoteReadReplicaCommand,
  RDSClient,
  RebootDBInstanceCommand,
  StartDBClusterCommand,
  StartDBInstanceCommand,
  StopDBClusterCommand,
  StopDBInstanceCommand,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createDatabasesRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const INSTANCE_ARN = 'arn:aws:rds:us-east-1:000000000000:db:lc-rds-one';
const CLUSTER_ARN = 'arn:aws:rds:us-east-1:000000000000:cluster:lc-rds-cluster';

function routes() {
  return withApiErrors(createDatabasesRoutes(createTestRdsContext()));
}

describe('RDS databases routes', () => {
  beforeEach(() => {
    rdsMock.reset();
  });

  describe('POST /db-instances/:id/stop', () => {
    it('should stop the instance and save the snapshot it names', async () => {
      // Arrange
      rdsMock.on(StopDBInstanceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/db-instances/lc-rds-one/stop', 'POST', {
        snapshotId: 'lc-rds-one-before-stop',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(StopDBInstanceCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-rds-one',
        DBSnapshotIdentifier: 'lc-rds-one-before-stop',
      });
    });

    it('should refuse a snapshot name RDS would not accept', async () => {
      const response = await callRoute(routes(), '/db-instances/lc-rds-one/stop', 'POST', {
        snapshotId: '1-starts-with-a-digit',
      });

      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(StopDBInstanceCommand)).toHaveLength(0);
    });

    it('should answer 409 when the instance is not in a state that can stop', async () => {
      rdsMock
        .on(StopDBInstanceCommand)
        .rejects(rdsFault('InvalidDBInstanceStateFault', 400, 'Instance is not available.'));

      const response = await callRoute(routes(), '/db-instances/lc-rds-one/stop', 'POST', {});

      expect(response.status).toBe(409);
    });
  });

  describe('instance actions', () => {
    it('should start, reboot with failover and promote the instance', async () => {
      // Arrange
      rdsMock.on(StartDBInstanceCommand).resolves({});
      rdsMock.on(RebootDBInstanceCommand).resolves({});
      rdsMock.on(PromoteReadReplicaCommand).resolves({});

      // Act
      const started = await callRoute(routes(), '/db-instances/lc-rds-one/start', 'POST');
      const rebooted = await callRoute(routes(), '/db-instances/lc-rds-one/reboot', 'POST', {
        forceFailover: true,
      });
      const promoted = await callRoute(routes(), '/db-instances/lc-rds-one/promote', 'POST', {
        backupRetentionPeriod: 7,
      });

      // Assert
      expect([started.status, rebooted.status, promoted.status]).toEqual([204, 204, 204]);
      expect(rdsMock.commandCalls(RebootDBInstanceCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-rds-one',
        ForceFailover: true,
      });
      expect(rdsMock.commandCalls(PromoteReadReplicaCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-rds-one',
        BackupRetentionPeriod: 7,
      });
    });
  });

  describe('DELETE /db-instances/:id', () => {
    it('should take the final snapshot it is given and keep the automated backups', async () => {
      rdsMock.on(DeleteDBInstanceCommand).resolves({});

      const response = await callRoute(routes(), '/db-instances/lc-rds-one', 'DELETE', {
        finalSnapshotId: 'lc-rds-one-final',
        deleteAutomatedBackups: false,
      });

      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(DeleteDBInstanceCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-rds-one',
        FinalDBSnapshotIdentifier: 'lc-rds-one-final',
        DeleteAutomatedBackups: false,
      });
    });

    it('should skip the final snapshot when none is named', async () => {
      rdsMock.on(DeleteDBInstanceCommand).resolves({});

      await callRoute(routes(), '/db-instances/lc-rds-one', 'DELETE', {
        deleteAutomatedBackups: true,
      });

      expect(rdsMock.commandCalls(DeleteDBInstanceCommand)[0]?.args[0].input).toEqual({
        DBInstanceIdentifier: 'lc-rds-one',
        SkipFinalSnapshot: true,
        DeleteAutomatedBackups: true,
      });
    });
  });

  describe('DELETE /db-clusters/:id', () => {
    it('should delete the member instances before the cluster', async () => {
      // Arrange
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-rds-cluster', DeletionProtection: false }],
      });
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [
          { DBInstanceIdentifier: 'lc-rds-cluster-1', DBClusterIdentifier: 'lc-rds-cluster' },
          {
            DBInstanceIdentifier: 'lc-rds-cluster-2',
            DBClusterIdentifier: 'lc-rds-cluster',
            DBInstanceStatus: 'deleting',
          },
        ],
      });
      rdsMock.on(DescribeDBClusterSnapshotsCommand).resolves({ DBClusterSnapshots: [] });
      rdsMock.on(DeleteDBInstanceCommand).resolves({});
      rdsMock.on(DeleteDBClusterCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/db-clusters/lc-rds-cluster', 'DELETE', {
        finalSnapshotId: 'lc-rds-cluster-final',
        deleteAutomatedBackups: true,
      });

      // Assert
      expect(response.status).toBe(204);
      const deletedInstances = rdsMock
        .commandCalls(DeleteDBInstanceCommand)
        .map((call) => call.args[0].input.DBInstanceIdentifier);
      expect(deletedInstances).toEqual(['lc-rds-cluster-1']);
      expect(rdsMock.commandCalls(DeleteDBClusterCommand)[0]?.args[0].input).toEqual({
        DBClusterIdentifier: 'lc-rds-cluster',
        FinalDBSnapshotIdentifier: 'lc-rds-cluster-final',
        DeleteAutomatedBackups: true,
      });
    });

    it('should refuse a protected cluster without touching its instances', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-rds-cluster', DeletionProtection: true }],
      });

      const response = await callRoute(routes(), '/db-clusters/lc-rds-cluster', 'DELETE', {
        deleteAutomatedBackups: true,
      });

      expect(response.status).toBe(400);
      expect(rdsMock.commandCalls(DeleteDBInstanceCommand)).toHaveLength(0);
      expect(rdsMock.commandCalls(DeleteDBClusterCommand)).toHaveLength(0);
    });

    it('should answer 409 for a final snapshot name that is taken, before deleting anything', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-rds-cluster' }],
      });
      rdsMock.on(DescribeDBClusterSnapshotsCommand).resolves({
        DBClusterSnapshots: [{ DBClusterSnapshotIdentifier: 'taken' }],
      });

      const response = await callRoute(routes(), '/db-clusters/lc-rds-cluster', 'DELETE', {
        finalSnapshotId: 'taken',
        deleteAutomatedBackups: true,
      });

      expect(response.status).toBe(409);
      expect(rdsMock.commandCalls(DeleteDBInstanceCommand)).toHaveLength(0);
    });
  });

  describe('cluster actions', () => {
    it('should stop, start and fail over to the reader it names', async () => {
      rdsMock.on(StopDBClusterCommand).resolves({});
      rdsMock.on(StartDBClusterCommand).resolves({});
      rdsMock.on(FailoverDBClusterCommand).resolves({});

      const stopped = await callRoute(routes(), '/db-clusters/lc-rds-cluster/stop', 'POST');
      const started = await callRoute(routes(), '/db-clusters/lc-rds-cluster/start', 'POST');
      const failedOver = await callRoute(routes(), '/db-clusters/lc-rds-cluster/failover', 'POST', {
        targetInstanceId: 'lc-rds-cluster-2',
      });

      expect([stopped.status, started.status, failedOver.status]).toEqual([204, 204, 204]);
      expect(rdsMock.commandCalls(FailoverDBClusterCommand)[0]?.args[0].input).toEqual({
        DBClusterIdentifier: 'lc-rds-cluster',
        TargetDBInstanceIdentifier: 'lc-rds-cluster-2',
      });
    });
  });

  describe('GET /db-instances/:id/events', () => {
    it('should list the instance events newest first', async () => {
      rdsMock.on(DescribeEventsCommand).resolves({
        Events: [
          { Message: 'DB instance created', Date: new Date('2026-11-21T07:00:00Z') },
          { Message: 'DB instance stopped', Date: new Date('2026-11-21T08:00:00Z') },
        ],
      });

      const response = await callRoute(routes(), '/db-instances/lc-rds-one/events');

      expect(response.body?.events).toEqual([
        expect.objectContaining({ message: 'DB instance stopped' }),
        expect.objectContaining({ message: 'DB instance created' }),
      ]);
      expect(rdsMock.commandCalls(DescribeEventsCommand)[0]?.args[0].input).toMatchObject({
        SourceType: 'db-instance',
        SourceIdentifier: 'lc-rds-one',
      });
    });
  });

  describe('logs', () => {
    it('should list the log files with an ISO last written time', async () => {
      rdsMock.on(DescribeDBLogFilesCommand).resolves({
        DescribeDBLogFiles: [
          { LogFileName: 'error/postgresql.log', LastWritten: 1795247804928, Size: 175 },
        ],
      });

      const response = await callRoute(routes(), '/db-instances/lc-rds-one/logs');

      expect(response.body?.logFiles).toEqual([
        { name: 'error/postgresql.log', lastWritten: '2026-11-21T07:56:44.928Z', size: 175 },
      ]);
    });

    it('should join every portion of a log file', async () => {
      rdsMock
        .on(DownloadDBLogFilePortionCommand, { Marker: '0' })
        .resolves({ LogFileData: 'first\n', Marker: '1', AdditionalDataPending: true })
        .on(DownloadDBLogFilePortionCommand, { Marker: '1' })
        .resolves({ LogFileData: 'second\n', Marker: '2', AdditionalDataPending: false });

      const response = await callRoute(
        routes(),
        '/db-instances/lc-rds-one/logs/content?fileName=error%2Fpostgresql.log',
      );

      expect(response.body).toEqual({ content: 'first\nsecond\n' });
      expect(rdsMock.commandCalls(DownloadDBLogFilePortionCommand)[0]?.args[0].input).toMatchObject(
        { LogFileName: 'error/postgresql.log' },
      );
    });
  });

  describe('GET /db-instances/:id/snapshots', () => {
    it('should list the instance snapshots', async () => {
      rdsMock.on(DescribeDBSnapshotsCommand).resolves({
        DBSnapshots: [
          { DBSnapshotIdentifier: 'lc-rds-one-final', Status: 'available', SnapshotType: 'manual' },
        ],
      });

      const response = await callRoute(routes(), '/db-instances/lc-rds-one/snapshots');

      expect(response.body?.snapshots).toEqual([
        expect.objectContaining({ id: 'lc-rds-one-final', status: 'available', type: 'manual' }),
      ]);
    });
  });

  describe('GET /db-instances/:id/recommendations', () => {
    it('should keep only the recommendations for the instance', async () => {
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [{ DBInstanceIdentifier: 'lc-rds-one', DBInstanceArn: INSTANCE_ARN }],
      });
      rdsMock.on(DescribeDBRecommendationsCommand).resolves({
        DBRecommendations: [
          { RecommendationId: 'mine', ResourceArn: INSTANCE_ARN, Severity: 'high' },
          { RecommendationId: 'other', ResourceArn: CLUSTER_ARN, Severity: 'low' },
        ],
      });

      const response = await callRoute(routes(), '/db-instances/lc-rds-one/recommendations');

      expect(response.body?.recommendations).toEqual([
        expect.objectContaining({ id: 'mine', severity: 'high' }),
      ]);
    });

    it('should answer 404 for a missing instance', async () => {
      rdsMock
        .on(DescribeDBInstancesCommand)
        .rejects(rdsFault('DBInstanceNotFoundFault', 404, 'DBInstance lc-rds-nope not found.'));

      const response = await callRoute(routes(), '/db-instances/lc-rds-nope/recommendations');

      expect(response.status).toBe(404);
    });
  });

  describe('GET /db-clusters/:id/pending-maintenance-actions', () => {
    it('should flatten the actions of the cluster', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-rds-cluster', DBClusterArn: CLUSTER_ARN }],
      });
      rdsMock.on(DescribePendingMaintenanceActionsCommand).resolves({
        PendingMaintenanceActions: [
          {
            ResourceIdentifier: CLUSTER_ARN,
            PendingMaintenanceActionDetails: [
              { Action: 'system-update', OptInStatus: 'next-maintenance' },
            ],
          },
        ],
      });

      const response = await callRoute(
        routes(),
        '/db-clusters/lc-rds-cluster/pending-maintenance-actions',
      );

      expect(response.body?.actions).toEqual([
        expect.objectContaining({ action: 'system-update', optInStatus: 'next-maintenance' }),
      ]);
    });
  });

  describe('GET /db-clusters/:id/endpoints', () => {
    it('should give each endpoint the dialable host and the cluster port', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [{ DBClusterIdentifier: 'lc-rds-cluster', Port: 9304 }],
      });
      rdsMock.on(DescribeDBClusterEndpointsCommand).resolves({
        DBClusterEndpoints: [
          { Endpoint: '0.0.0.0', EndpointType: 'WRITER', Status: 'available' },
          { Endpoint: '0.0.0.0', EndpointType: 'READER', Status: 'available' },
        ],
      });

      const response = await callRoute(routes(), '/db-clusters/lc-rds-cluster/endpoints');

      expect(response.body?.endpoints).toEqual([
        expect.objectContaining({ type: 'WRITER', address: '127.0.0.1', port: 9304 }),
        expect.objectContaining({ type: 'READER', address: '127.0.0.1', port: 9304 }),
      ]);
    });
  });
});
