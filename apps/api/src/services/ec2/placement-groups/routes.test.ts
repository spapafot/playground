import {
  CreatePlacementGroupCommand,
  DeletePlacementGroupCommand,
  DescribePlacementGroupsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createPlacementGroupsRoutes } from './routes.js';

const PARENT_GROUP_ID = 'pg-0000000000000000c';

const ec2Mock = mockClient(EC2Client);
const routes = createPlacementGroupsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 placement groups routes', () => {
  it('should list the groups with their strategy details', async () => {
    // Arrange
    ec2Mock.on(DescribePlacementGroupsCommand).resolves({
      PlacementGroups: [
        {
          GroupName: 'hpc',
          GroupId: 'pg-0000000000000000a',
          Strategy: 'partition',
          PartitionCount: 3,
          State: 'available',
          GroupArn: 'arn:aws:ec2:us-east-1:000000000000:placement-group/hpc',
          Tags: [],
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    expect(response.body).toEqual({
      placementGroups: [
        {
          groupName: 'hpc',
          groupId: 'pg-0000000000000000a',
          strategy: 'partition',
          partitionCount: 3,
          spreadLevel: null,
          parentGroupId: null,
          state: 'available',
          groupArn: 'arn:aws:ec2:us-east-1:000000000000:placement-group/hpc',
          tags: [],
        },
      ],
    });
  });

  it.each([
    ['cluster', { ParentGroupId: PARENT_GROUP_ID }],
    ['precision-time', {}],
  ])('should send the parent group for the strategy "%s": %o', async (strategy, expected) => {
    // Arrange
    ec2Mock.on(CreatePlacementGroupCommand).resolves({
      PlacementGroup: { GroupName: 'web', GroupId: 'pg-0000000000000000b' },
    });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      groupName: 'web',
      strategy,
      parentGroupId: PARENT_GROUP_ID,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreatePlacementGroupCommand)[0]?.args[0].input).toEqual({
      GroupName: 'web',
      Strategy: strategy,
      ...expected,
    });
  });

  it('should send the spread level only for the spread strategy', async () => {
    // Arrange
    ec2Mock.on(CreatePlacementGroupCommand).resolves({
      PlacementGroup: { GroupName: 'web', GroupId: 'pg-0000000000000000b' },
    });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      groupName: 'web',
      strategy: 'cluster',
      spreadLevel: 'rack',
      partitionCount: 2,
    });

    // Assert
    expect(response).toEqual({
      status: 201,
      body: { placementGroup: { groupName: 'web', groupId: 'pg-0000000000000000b' } },
    });
    expect(ec2Mock.commandCalls(CreatePlacementGroupCommand)[0]?.args[0].input).toEqual({
      GroupName: 'web',
      Strategy: 'cluster',
    });
  });

  it('should refuse more than 7 partitions before calling the emulator', async () => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      groupName: 'hpc',
      strategy: 'partition',
      partitionCount: 8,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should answer 404 when the group is already gone', async () => {
    // Arrange
    ec2Mock.on(DeletePlacementGroupCommand).rejects(
      Object.assign(new Error("The Placement Group 'hpc' is unknown."), {
        name: 'InvalidPlacementGroup.Unknown',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/hpc', 'DELETE');

    // Assert
    expect(response.status).toBe(404);
  });
});
