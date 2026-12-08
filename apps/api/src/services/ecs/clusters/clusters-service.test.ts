import { ECSClient, ListClustersCommand } from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEcsContext } from '../ecs-test-context.js';
import { countClusters, listClusterArns } from './clusters-service.js';

const ecsMock = mockClient(ECSClient);
const CLUSTER_ARN = 'arn:aws:ecs:us-east-1:000000000000:cluster';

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
});
