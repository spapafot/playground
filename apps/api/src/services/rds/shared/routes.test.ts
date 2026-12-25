import {
  AddTagsToResourceCommand,
  DescribeDBClustersCommand,
  DescribeDBEngineVersionsCommand,
  DescribeDBInstancesCommand,
  DescribeOrderableDBInstanceOptionsCommand,
  ListTagsForResourceCommand,
  RDSClient,
  RemoveTagsFromResourceCommand,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createSharedRoutes } from './routes.js';
import { compareInstanceClasses } from './shared-service.js';

const rdsMock = mockClient(RDSClient);
const INSTANCE_ARN = 'arn:aws:rds:us-east-1:000000000000:db:lc-rds-one';

function routes() {
  return withApiErrors(createSharedRoutes(createTestRdsContext()));
}

describe('RDS shared routes', () => {
  beforeEach(() => {
    rdsMock.reset();
  });

  describe('GET /db-instances', () => {
    it('should list instances with a dialable endpoint', async () => {
      rdsMock.on(DescribeDBInstancesCommand).resolves({
        DBInstances: [
          {
            DBInstanceIdentifier: 'lc-rds-one',
            DBInstanceArn: INSTANCE_ARN,
            DBInstanceStatus: 'available',
            Engine: 'postgres',
            EngineVersion: '16.4',
            DBInstanceClass: 'db.t3.micro',
            Endpoint: { Address: '0.0.0.0', Port: 9300 },
            PendingModifiedValues: { DBInstanceClass: 'db.t3.small', MasterUserPassword: 'secret' },
            UpgradeRolloutOrder: 'second',
            DatabaseInsightsMode: 'advanced',
            PerformanceInsightsEnabled: true,
            PerformanceInsightsRetentionPeriod: 465,
          },
        ],
      });

      const response = await callRoute(routes(), '/db-instances');

      expect(response.status).toBe(200);
      const [instance] = response.body?.instances as Record<string, unknown>[];
      expect(instance).toMatchObject({
        id: 'lc-rds-one',
        status: 'available',
        endpoint: { address: '127.0.0.1', port: 9300 },
        pendingModifiedValues: { DBInstanceClass: 'db.t3.small', MasterUserPassword: '****' },
        upgradeRolloutOrder: 'second',
        databaseInsightsMode: 'advanced',
        performanceInsightsEnabled: true,
        performanceInsightsRetentionPeriod: 465,
      });
    });
  });

  describe('GET /db-instances/:id', () => {
    it('should answer 404 for a missing instance', async () => {
      rdsMock
        .on(DescribeDBInstancesCommand)
        .rejects(rdsFault('DBInstanceNotFoundFault', 404, 'DBInstance lc-rds-nope not found.'));

      const response = await callRoute(routes(), '/db-instances/lc-rds-nope');

      expect(response.status).toBe(404);
    });
  });

  describe('GET /db-clusters/:id', () => {
    it('should map the writer and reader endpoints to the cluster port', async () => {
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [
          {
            DBClusterIdentifier: 'lc-rds-cluster',
            Status: 'available',
            Engine: 'aurora-postgresql',
            Endpoint: '0.0.0.0',
            ReaderEndpoint: '0.0.0.0',
            Port: 9304,
            DBClusterMembers: [{ DBInstanceIdentifier: 'lc-rds-cluster-1', IsClusterWriter: true }],
          },
        ],
      });

      const response = await callRoute(routes(), '/db-clusters/lc-rds-cluster');

      expect(response.body?.cluster).toMatchObject({
        endpoint: { address: '127.0.0.1', port: 9304 },
        readerEndpoint: { address: '127.0.0.1', port: 9304 },
        members: [{ instanceId: 'lc-rds-cluster-1', isWriter: true }],
      });
    });
  });

  describe('GET /engine-versions', () => {
    it('should mark the default version of an engine', async () => {
      rdsMock
        .on(DescribeDBEngineVersionsCommand, { Engine: 'postgres', DefaultOnly: true })
        .resolves({ DBEngineVersions: [{ Engine: 'postgres', EngineVersion: '18.3' }] })
        .on(DescribeDBEngineVersionsCommand, { Engine: 'postgres', DefaultOnly: undefined })
        .resolves({
          DBEngineVersions: [
            { Engine: 'postgres', EngineVersion: '17.2' },
            { Engine: 'postgres', EngineVersion: '18.3' },
          ],
        });

      const response = await callRoute(routes(), '/engine-versions?engine=postgres');

      expect(response.body?.versions).toEqual([
        expect.objectContaining({ version: '17.2', isDefault: false }),
        expect.objectContaining({ version: '18.3', isDefault: true }),
      ]);
    });

    it('should refuse an engine the emulator does not serve', async () => {
      const response = await callRoute(routes(), '/engine-versions?engine=oracle-ee');

      expect(response.status).toBe(400);
    });
  });

  describe('GET /orderable-instance-classes', () => {
    it('should merge the rows of one class across storage types', async () => {
      rdsMock.on(DescribeOrderableDBInstanceOptionsCommand).resolves({
        OrderableDBInstanceOptions: [
          { DBInstanceClass: 'db.t3.micro', StorageType: 'gp2', MinStorageSize: 20 },
          { DBInstanceClass: 'db.t3.micro', StorageType: 'gp3', MinStorageSize: 20 },
          { DBInstanceClass: 'db.m5.large', StorageType: 'gp3' },
        ],
      });

      const response = await callRoute(
        routes(),
        '/orderable-instance-classes?engine=postgres&engineVersion=16.4',
      );

      expect(response.body?.instanceClasses).toEqual([
        expect.objectContaining({ instanceClass: 'db.m5.large', storageTypes: ['gp3'] }),
        expect.objectContaining({ instanceClass: 'db.t3.micro', storageTypes: ['gp2', 'gp3'] }),
      ]);
    });
  });

  describe('compareInstanceClasses', () => {
    it('should sort by family, then by size rather than by text', () => {
      const classes = [
        'db.t3.metal',
        'db.t3.12xlarge',
        'db.t3.2xlarge',
        'db.t3.large',
        'db.m5.large',
        'db.t3.micro',
        'db.t3.xlarge',
      ];

      const sorted = [...classes].sort(compareInstanceClasses);

      expect(sorted).toEqual([
        'db.m5.large',
        'db.t3.micro',
        'db.t3.large',
        'db.t3.xlarge',
        'db.t3.2xlarge',
        'db.t3.12xlarge',
        'db.t3.metal',
      ]);
    });
  });

  describe('PUT /tags', () => {
    it('should remove the keys that are gone and add the rest', async () => {
      rdsMock.on(ListTagsForResourceCommand).resolves({
        TagList: [
          { Key: 'keep', Value: 'a' },
          { Key: 'drop', Value: 'b' },
        ],
      });
      rdsMock.on(RemoveTagsFromResourceCommand).resolves({});
      rdsMock.on(AddTagsToResourceCommand).resolves({});

      const response = await callRoute(routes(), '/tags', 'PUT', {
        resourceArn: INSTANCE_ARN,
        tags: [{ key: 'keep', value: 'changed' }],
      });

      expect(response.status).toBe(204);
      const removed = rdsMock.commandCalls(RemoveTagsFromResourceCommand)[0]?.args[0].input;
      const added = rdsMock.commandCalls(AddTagsToResourceCommand)[0]?.args[0].input;
      expect(removed).toEqual({ ResourceName: INSTANCE_ARN, TagKeys: ['drop'] });
      expect(added).toEqual({
        ResourceName: INSTANCE_ARN,
        Tags: [{ Key: 'keep', Value: 'changed' }],
      });
    });

    it('should save only what changed since the form was opened', async () => {
      // Arrange: "elsewhere" was added after the form was opened
      rdsMock.on(ListTagsForResourceCommand).resolves({
        TagList: [
          { Key: 'keep', Value: 'a' },
          { Key: 'elsewhere', Value: 'b' },
        ],
      });
      rdsMock.on(AddTagsToResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/tags', 'PUT', {
        resourceArn: INSTANCE_ARN,
        tags: [
          { key: 'keep', value: 'a' },
          { key: 'mine', value: 'c' },
        ],
        loaded: [{ key: 'keep', value: 'a' }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(rdsMock.commandCalls(RemoveTagsFromResourceCommand)).toHaveLength(0);
      expect(rdsMock.commandCalls(AddTagsToResourceCommand)[0]?.args[0].input.Tags).toEqual([
        { Key: 'mine', Value: 'c' },
      ]);
    });
  });
});
