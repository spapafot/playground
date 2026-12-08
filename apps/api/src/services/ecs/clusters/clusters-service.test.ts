import {
  CreateClusterCommand,
  DeleteClusterCommand,
  DescribeCapacityProvidersCommand,
  DescribeClustersCommand,
  ECSClient,
  ListClustersCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateClusterCommand,
  type Cluster,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEcsContext } from '../ecs-test-context.js';
import {
  countClusters,
  createCluster,
  deleteCluster,
  getCluster,
  listClusterArns,
  listClusters,
  setClusterTags,
  toClusterDetail,
  toClusterSummary,
  updateCluster,
} from './clusters-service.js';

const ecsMock = mockClient(ECSClient);
const CLUSTER_ARN = 'arn:aws:ecs:us-east-1:000000000000:cluster';
const NAME = 'lc-ecs-cl';

function cluster(overrides: Partial<Cluster> = {}): Cluster {
  return {
    clusterName: NAME,
    clusterArn: `${CLUSTER_ARN}/${NAME}`,
    status: 'ACTIVE',
    activeServicesCount: 1,
    runningTasksCount: 2,
    pendingTasksCount: 3,
    registeredContainerInstancesCount: 0,
    settings: [{ name: 'containerInsights', value: 'enhanced' }],
    capacityProviders: ['FARGATE', 'FARGATE_SPOT'],
    defaultCapacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
    ...overrides,
  };
}

describe('clusters-service', () => {
  beforeEach(() => {
    ecsMock.reset();
  });

  it('should list cluster ARNs over every page', async () => {
    // Arrange
    ecsMock
      .on(ListClustersCommand, { nextToken: undefined })
      .resolves({ clusterArns: [`${CLUSTER_ARN}/a`], nextToken: 'page-2' })
      .on(ListClustersCommand, { nextToken: 'page-2' })
      .resolves({ clusterArns: [`${CLUSTER_ARN}/b`] });

    // Act
    const arns = await listClusterArns(createTestEcsContext());

    // Assert
    expect(arns).toEqual([`${CLUSTER_ARN}/a`, `${CLUSTER_ARN}/b`]);
  });

  it('should count zero clusters when none exist', async () => {
    ecsMock.on(ListClustersCommand).resolves({});

    const count = await countClusters(createTestEcsContext());

    expect(count).toBe(0);
  });

  describe('toClusterSummary', () => {
    it('should map counts, the Container Insights setting and the default strategy', () => {
      // Act
      const summary = toClusterSummary(cluster());

      // Assert
      expect(summary).toEqual({
        clusterName: NAME,
        clusterArn: `${CLUSTER_ARN}/${NAME}`,
        status: 'ACTIVE',
        activeServicesCount: 1,
        runningTasksCount: 2,
        pendingTasksCount: 3,
        registeredContainerInstancesCount: 0,
        containerInsights: 'enhanced',
        capacityProviders: ['FARGATE', 'FARGATE_SPOT'],
        defaultCapacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
      });
    });

    it('should fall back to the ARN name and zero counts when fields are missing', () => {
      // Act
      const summary = toClusterSummary({ clusterArn: `${CLUSTER_ARN}/from-arn` });

      // Assert
      expect(summary).toMatchObject({
        clusterName: 'from-arn',
        status: '',
        activeServicesCount: 0,
        containerInsights: null,
        capacityProviders: [],
        defaultCapacityProviderStrategy: [],
      });
    });
  });

  describe('toClusterDetail', () => {
    it('should add draining services, configuration, providers and tags', () => {
      // Arrange
      const source = cluster({
        statistics: [
          { name: 'drainingFargateServiceCount', value: '2' },
          { name: 'drainingEC2ServiceCount', value: '1' },
          { name: 'activeFargateServiceCount', value: '5' },
        ],
        configuration: {
          executeCommandConfiguration: {
            kmsKeyId: 'alias/exec',
            logging: 'OVERRIDE',
            logConfiguration: { cloudWatchLogGroupName: '/ecs/exec', s3BucketName: 'bucket' },
          },
          managedStorageConfiguration: { fargateEphemeralStorageKmsKeyId: 'alias/storage' },
        },
        tags: [{ key: 'team', value: 'ecs' }],
      });
      const providers = [{ name: 'FARGATE', type: 'FARGATE', status: 'ACTIVE' }];

      // Act
      const detail = toClusterDetail(source, providers);

      // Assert
      expect(detail).toMatchObject({
        drainingServicesCount: 3,
        executeCommand: {
          kmsKeyId: 'alias/exec',
          logging: 'OVERRIDE',
          cloudWatchLogGroupName: '/ecs/exec',
          s3BucketName: 'bucket',
          s3KeyPrefix: null,
        },
        managedStorage: { kmsKeyId: null, fargateEphemeralStorageKmsKeyId: 'alias/storage' },
        capacityProviderDetails: providers,
        tags: { team: 'ecs' },
      });
    });

    it('should answer null for draining services and settings the cluster does not have', () => {
      // Act
      const detail = toClusterDetail(cluster(), []);

      // Assert
      expect(detail).toMatchObject({
        drainingServicesCount: null,
        executeCommand: null,
        managedStorage: null,
        tags: {},
      });
    });
  });

  describe('listClusters', () => {
    it('should describe the listed clusters with their settings and leave INACTIVE ones out', async () => {
      // Arrange
      ecsMock
        .on(ListClustersCommand)
        .resolves({ clusterArns: [`${CLUSTER_ARN}/a`, `${CLUSTER_ARN}/b`] });
      ecsMock.on(DescribeClustersCommand).resolves({
        clusters: [
          cluster({ clusterName: 'a' }),
          cluster({ clusterName: 'b', status: 'INACTIVE' }),
        ],
      });

      // Act
      const clusters = await listClusters(createTestEcsContext());

      // Assert
      expect(clusters.map((item) => item.clusterName)).toEqual(['a']);
      expect(ecsMock.commandCalls(DescribeClustersCommand)[0]?.args[0].input).toEqual({
        clusters: [`${CLUSTER_ARN}/a`, `${CLUSTER_ARN}/b`],
        include: ['SETTINGS'],
      });
    });

    it('should describe clusters in batches of 100', async () => {
      // Arrange
      const arns = Array.from({ length: 150 }, (_item, index) => `${CLUSTER_ARN}/c${index}`);
      ecsMock.on(ListClustersCommand).resolves({ clusterArns: arns });
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });

      // Act
      await listClusters(createTestEcsContext());

      // Assert
      const batchSizes = ecsMock
        .commandCalls(DescribeClustersCommand)
        .map((call) => call.args[0].input.clusters?.length);
      expect(batchSizes).toEqual([100, 50]);
    });

    it('should not describe anything when there are no clusters', async () => {
      ecsMock.on(ListClustersCommand).resolves({ clusterArns: [] });

      const clusters = await listClusters(createTestEcsContext());

      expect(clusters).toEqual([]);
      expect(ecsMock.commandCalls(DescribeClustersCommand)).toHaveLength(0);
    });
  });

  describe('getCluster', () => {
    it('should describe the cluster with every detail and its capacity providers', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [cluster()] });
      ecsMock.on(DescribeCapacityProvidersCommand).resolves({
        capacityProviders: [{ name: 'FARGATE', type: 'FARGATE', status: 'ACTIVE' }],
      });

      // Act
      const detail = await getCluster(createTestEcsContext(), NAME);

      // Assert
      expect(ecsMock.commandCalls(DescribeClustersCommand)[0]?.args[0].input).toEqual({
        clusters: [NAME],
        include: ['SETTINGS', 'CONFIGURATIONS', 'STATISTICS', 'TAGS'],
      });
      expect(detail.capacityProviderDetails).toEqual([
        { name: 'FARGATE', type: 'FARGATE', status: 'ACTIVE' },
        { name: 'FARGATE_SPOT', type: null, status: null },
      ]);
    });

    it('should skip DescribeCapacityProviders when the cluster has no providers', async () => {
      ecsMock
        .on(DescribeClustersCommand)
        .resolves({ clusters: [cluster({ capacityProviders: [] })] });

      const detail = await getCluster(createTestEcsContext(), NAME);

      expect(detail.capacityProviderDetails).toEqual([]);
      expect(ecsMock.commandCalls(DescribeCapacityProvidersCommand)).toHaveLength(0);
    });

    it('should throw a 404 error for a MISSING cluster', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({
        clusters: [],
        failures: [{ arn: `${CLUSTER_ARN}/${NAME}`, reason: 'MISSING' }],
      });

      // Act
      const result = getCluster(createTestEcsContext(), NAME);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'ClusterNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    });

    it('should throw a 404 error for a deleted (INACTIVE) cluster', async () => {
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [cluster({ status: 'INACTIVE' })] });

      const result = getCluster(createTestEcsContext(), NAME);

      await expect(result).rejects.toMatchObject({ name: 'ClusterNotFoundException' });
    });
  });

  describe('createCluster', () => {
    const input = {
      clusterName: NAME,
      containerInsights: 'enabled' as const,
      executeCommand: {
        kmsKeyId: null,
        logging: 'OVERRIDE' as const,
        cloudWatchLogGroupName: '/ecs/exec',
        s3BucketName: null,
        s3KeyPrefix: null,
      },
      managedStorage: { kmsKeyId: 'alias/managed', fargateEphemeralStorageKmsKeyId: null },
      tags: { team: 'ecs' },
    };

    it('should create a Fargate cluster with both capacity providers and FARGATE as default', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolvesOnce({ clusters: [], failures: [{ reason: 'MISSING' }] })
        .resolves({ clusters: [cluster({ capacityProviders: [] })] });
      ecsMock.on(CreateClusterCommand).resolves({});

      // Act
      const detail = await createCluster(createTestEcsContext(), input);

      // Assert
      expect(detail.clusterName).toBe(NAME);
      expect(ecsMock.commandCalls(CreateClusterCommand)[0]?.args[0].input).toEqual({
        clusterName: NAME,
        settings: [{ name: 'containerInsights', value: 'enabled' }],
        configuration: {
          executeCommandConfiguration: {
            kmsKeyId: undefined,
            logging: 'OVERRIDE',
            logConfiguration: {
              cloudWatchLogGroupName: '/ecs/exec',
              s3BucketName: undefined,
              s3KeyPrefix: undefined,
            },
          },
          managedStorageConfiguration: {
            kmsKeyId: 'alias/managed',
            fargateEphemeralStorageKmsKeyId: undefined,
          },
        },
        capacityProviders: ['FARGATE', 'FARGATE_SPOT'],
        defaultCapacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });

    it('should leave the configuration and tags out when none are given', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolvesOnce({ clusters: [] })
        .resolves({ clusters: [cluster({ capacityProviders: [] })] });
      ecsMock.on(CreateClusterCommand).resolves({});

      // Act
      await createCluster(createTestEcsContext(), {
        clusterName: NAME,
        containerInsights: 'disabled',
        executeCommand: null,
        managedStorage: null,
        tags: {},
      });

      // Assert
      const sent = ecsMock.commandCalls(CreateClusterCommand)[0]?.args[0].input;
      expect(sent?.configuration).toBeUndefined();
      expect(sent?.tags).toBeUndefined();
    });

    it('should throw a 409 error without creating when an ACTIVE cluster has the name', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [cluster()] });

      // Act
      const result = createCluster(createTestEcsContext(), input);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'ClusterAlreadyExistsException',
        $metadata: { httpStatusCode: 409 },
      });
      expect(ecsMock.commandCalls(CreateClusterCommand)).toHaveLength(0);
    });

    it('should create again when the only cluster with the name is INACTIVE', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolvesOnce({ clusters: [cluster({ status: 'INACTIVE' })] })
        .resolves({ clusters: [cluster({ capacityProviders: [] })] });
      ecsMock.on(CreateClusterCommand).resolves({});

      // Act
      await createCluster(createTestEcsContext(), input);

      // Assert
      expect(ecsMock.commandCalls(CreateClusterCommand)).toHaveLength(1);
    });
  });

  describe('updateCluster', () => {
    it('should send the settings and configuration and answer the updated cluster', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolves({ clusters: [cluster({ capacityProviders: [] })] });
      ecsMock.on(UpdateClusterCommand).resolves({});

      // Act
      await updateCluster(createTestEcsContext(), NAME, {
        containerInsights: 'disabled',
        executeCommand: {
          kmsKeyId: 'alias/exec',
          logging: 'NONE',
          cloudWatchLogGroupName: '/ignored',
          s3BucketName: null,
          s3KeyPrefix: null,
        },
        managedStorage: null,
      });

      // Assert
      expect(ecsMock.commandCalls(UpdateClusterCommand)[0]?.args[0].input).toEqual({
        cluster: NAME,
        settings: [{ name: 'containerInsights', value: 'disabled' }],
        configuration: {
          executeCommandConfiguration: {
            kmsKeyId: 'alias/exec',
            logging: 'NONE',
            logConfiguration: undefined,
          },
          managedStorageConfiguration: undefined,
        },
      });
    });

    it('should throw a 404 error without updating a missing cluster', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });

      // Act
      const result = updateCluster(createTestEcsContext(), NAME, {
        containerInsights: 'enabled',
        executeCommand: null,
        managedStorage: null,
      });

      // Assert
      await expect(result).rejects.toMatchObject({ name: 'ClusterNotFoundException' });
      expect(ecsMock.commandCalls(UpdateClusterCommand)).toHaveLength(0);
    });
  });

  describe('deleteCluster', () => {
    it('should send DeleteCluster with the name', async () => {
      ecsMock.on(DeleteClusterCommand).resolves({});

      await deleteCluster(createTestEcsContext(), NAME);

      expect(ecsMock.commandCalls(DeleteClusterCommand)[0]?.args[0].input).toEqual({
        cluster: NAME,
      });
    });
  });

  describe('setClusterTags', () => {
    it('should replace the tags on the cluster ARN', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [cluster()] });
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'old', value: '1' }] });
      ecsMock.on(UntagResourceCommand).resolves({});
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      await setClusterTags(createTestEcsContext(), NAME, { team: 'ecs' });

      // Assert
      const arn = `${CLUSTER_ARN}/${NAME}`;
      expect(ecsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: arn,
        tagKeys: ['old'],
      });
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: arn,
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });
  });
});
