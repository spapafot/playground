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
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { createClustersRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const NAME = 'lc-ecs-cl';
const CLUSTER_ARN = `arn:aws:ecs:us-east-1:000000000000:cluster/${NAME}`;

const ACTIVE_CLUSTER: Cluster = {
  clusterName: NAME,
  clusterArn: CLUSTER_ARN,
  status: 'ACTIVE',
  settings: [{ name: 'containerInsights', value: 'enabled' }],
  capacityProviders: [],
};

function routes() {
  return withApiErrors(createClustersRoutes(createTestEcsContext()));
}

describe('ECS clusters routes', () => {
  beforeEach(() => {
    ecsMock.reset();
    ecsMock.on(DescribeCapacityProvidersCommand).resolves({ capacityProviders: [] });
  });

  describe('GET /clusters', () => {
    it('should answer 200 with the active clusters under "clusters"', async () => {
      // Arrange
      ecsMock.on(ListClustersCommand).resolves({ clusterArns: [CLUSTER_ARN] });
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [ACTIVE_CLUSTER] });

      // Act
      const response = await callRoute(routes(), '/clusters');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        clusters: [{ clusterName: NAME, clusterArn: CLUSTER_ARN, status: 'ACTIVE' }],
      });
    });
  });

  describe('POST /clusters', () => {
    it('should answer 201 with the created cluster', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolvesOnce({ clusters: [] })
        .resolves({ clusters: [ACTIVE_CLUSTER] });
      ecsMock.on(CreateClusterCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/clusters', 'POST', {
        clusterName: NAME,
        containerInsights: 'enabled',
        executeCommand: { logging: 'DEFAULT', kmsKeyId: '' },
        tags: { team: 'ecs' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ cluster: { clusterName: NAME } });
      const sent = ecsMock.commandCalls(CreateClusterCommand)[0]?.args[0].input;
      // An empty key field means no key
      expect(sent?.configuration?.executeCommandConfiguration).toEqual({
        kmsKeyId: undefined,
        logging: 'DEFAULT',
        logConfiguration: undefined,
      });
      expect(sent?.tags).toEqual([{ key: 'team', value: 'ecs' }]);
    });

    it('should answer 409 when an active cluster already has the name', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [ACTIVE_CLUSTER] });

      // Act
      const response = await callRoute(routes(), '/clusters', 'POST', {
        clusterName: NAME,
        containerInsights: 'disabled',
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'ClusterAlreadyExistsException',
          message: `A cluster named ${NAME} already exists.`,
        },
      });
    });

    it('should say that deleted clusters count too when the emulator is full', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });
      ecsMock
        .on(CreateClusterCommand)
        .rejects(
          ecsError(
            'ClientException',
            'this emulator holds at most 64 clusters; delete one before creating another',
          ),
        );

      // Act
      const response = await callRoute(routes(), '/clusters', 'POST', {
        clusterName: NAME,
        containerInsights: 'disabled',
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'LimitExceededException',
            message:
              'The emulator holds at most 64 clusters, and deleted ones count too. Only a new emulator, which starts empty, clears them.',
          },
        },
      });
    });

    it.each([
      ['a name with spaces', { clusterName: 'bad name', containerInsights: 'disabled' }],
      ['an unknown Container Insights level', { clusterName: NAME, containerInsights: 'on' }],
      [
        'override logging without a destination',
        {
          clusterName: NAME,
          containerInsights: 'disabled',
          executeCommand: { logging: 'OVERRIDE' },
        },
      ],
      [
        'more than 50 tags',
        {
          clusterName: NAME,
          containerInsights: 'disabled',
          tags: Object.fromEntries(Array.from({ length: 51 }, (_item, index) => [`k${index}`, ''])),
        },
      ],
    ])('should answer 400 for %s', async (_label, body) => {
      // Act
      const response = await callRoute(routes(), '/clusters', 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(ecsMock.commandCalls(CreateClusterCommand)).toHaveLength(0);
    });
  });

  describe('GET /clusters/:cluster', () => {
    it('should answer 200 with the cluster under "cluster"', async () => {
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [ACTIVE_CLUSTER] });

      const response = await callRoute(routes(), `/clusters/${NAME}`);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        cluster: { clusterName: NAME, containerInsights: 'enabled', tags: {} },
      });
    });

    it('should answer 404 for a cluster the emulator reports MISSING', async () => {
      // Arrange
      ecsMock
        .on(DescribeClustersCommand)
        .resolves({ clusters: [], failures: [{ arn: CLUSTER_ARN, reason: 'MISSING' }] });

      // Act
      const response = await callRoute(routes(), `/clusters/${NAME}`);

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'ClusterNotFoundException' } });
    });
  });

  describe('PATCH /clusters/:cluster', () => {
    it('should answer 200 with the updated cluster', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [ACTIVE_CLUSTER] });
      ecsMock.on(UpdateClusterCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/clusters/${NAME}`, 'PATCH', {
        containerInsights: 'enhanced',
        managedStorage: { kmsKeyId: 'alias/managed' },
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ cluster: { clusterName: NAME } });
      expect(ecsMock.commandCalls(UpdateClusterCommand)[0]?.args[0].input).toMatchObject({
        cluster: NAME,
        settings: [{ name: 'containerInsights', value: 'enhanced' }],
        configuration: {
          managedStorageConfiguration: {
            kmsKeyId: 'alias/managed',
            fargateEphemeralStorageKmsKeyId: undefined,
          },
        },
      });
    });

    it('should keep the encryption of the ECS Exec logs, which the form does not show', async () => {
      // Arrange
      const logConfiguration = {
        cloudWatchLogGroupName: 'exec',
        cloudWatchEncryptionEnabled: true,
        s3BucketName: 'exec-logs',
        s3EncryptionEnabled: true,
      };
      ecsMock.on(DescribeClustersCommand).resolves({
        clusters: [
          {
            ...ACTIVE_CLUSTER,
            configuration: {
              executeCommandConfiguration: { logging: 'OVERRIDE', logConfiguration },
            },
          },
        ],
      });
      ecsMock.on(UpdateClusterCommand).resolves({});

      // Act
      await callRoute(routes(), `/clusters/${NAME}`, 'PATCH', {
        containerInsights: 'enhanced',
        executeCommand: {
          logging: 'OVERRIDE',
          cloudWatchLogGroupName: 'exec',
          s3BucketName: 'exec-logs',
        },
      });

      // Assert
      const [update] = ecsMock.commandCalls(UpdateClusterCommand);
      expect(
        update?.args[0].input.configuration?.executeCommandConfiguration?.logConfiguration,
      ).toEqual(logConfiguration);
      expect(ecsMock.commandCalls(DescribeClustersCommand)[0]?.args[0].input.include).toContain(
        'CONFIGURATIONS',
      );
    });

    it('should answer 400 without Container Insights', async () => {
      const response = await callRoute(routes(), `/clusters/${NAME}`, 'PATCH', {});

      expect(response.status).toBe(400);
    });

    it('should answer 404 for a missing cluster', async () => {
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });

      const response = await callRoute(routes(), `/clusters/${NAME}`, 'PATCH', {
        containerInsights: 'disabled',
      });

      expect(response.status).toBe(404);
      expect(ecsMock.commandCalls(UpdateClusterCommand)).toHaveLength(0);
    });
  });

  describe('DELETE /clusters/:cluster', () => {
    it('should answer 204 when the cluster is deleted', async () => {
      ecsMock.on(DeleteClusterCommand).resolves({});

      const response = await callRoute(routes(), `/clusters/${NAME}`, 'DELETE');

      expect(response).toEqual({ status: 204, body: null });
    });

    it.each([
      [
        'ClusterContainsServicesException',
        'The Cluster cannot be deleted while Services are active.',
      ],
      ['ClusterContainsTasksException', "You can't delete a cluster that has active tasks."],
      ['UpdateInProgressException', 'The specified cluster is in a busy state.'],
    ])('should answer 409 with the message when ECS answers %s', async (name, message) => {
      // Arrange
      ecsMock.on(DeleteClusterCommand).rejects(ecsError(name, message));

      // Act
      const response = await callRoute(routes(), `/clusters/${NAME}`, 'DELETE');

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: { code: name, message } });
    });

    it('should answer 404 when ECS answers ClusterNotFoundException', async () => {
      ecsMock
        .on(DeleteClusterCommand)
        .rejects(ecsError('ClusterNotFoundException', 'Cluster not found.'));

      const response = await callRoute(routes(), `/clusters/${NAME}`, 'DELETE');

      expect(response.status).toBe(404);
    });
  });

  describe('PUT /clusters/:cluster/tags', () => {
    it('should answer 204 after replacing the tags', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [ACTIVE_CLUSTER] });
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [] });
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/clusters/${NAME}/tags`, 'PUT', {
        tags: { team: 'ecs' },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: CLUSTER_ARN,
        tags: [{ key: 'team', value: 'ecs' }],
      });
      expect(ecsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    });

    it('should answer 400 without a tags object', async () => {
      const response = await callRoute(routes(), `/clusters/${NAME}/tags`, 'PUT', {});

      expect(response.status).toBe(400);
    });
  });
});
