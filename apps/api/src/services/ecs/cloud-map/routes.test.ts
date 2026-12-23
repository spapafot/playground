import { ECSClient, ListServicesByNamespaceCommand } from '@aws-sdk/client-ecs';
import { ListNamespacesCommand, ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, withApiErrors } from '../ecs-test-context.js';
import { createCloudMapRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const cloudMapMock = mockClient(ServiceDiscoveryClient);

describe('ECS Cloud Map routes', () => {
  const routes = withApiErrors(createCloudMapRoutes(createTestEcsContext()));

  beforeEach(() => {
    ecsMock.reset();
    cloudMapMock.reset();
  });

  it('should list the namespaces of every page', async () => {
    // Arrange
    cloudMapMock
      .on(ListNamespacesCommand)
      .resolvesOnce({
        Namespaces: [{ Id: 'ns-1', Arn: 'arn:ns-1', Name: 'shop', Type: 'HTTP' }],
        NextToken: 'more',
      })
      .resolves({
        Namespaces: [{ Id: 'ns-2', Arn: 'arn:ns-2', Name: 'shop.local', Type: 'DNS_PRIVATE' }],
      });

    // Act
    const response = await callRoute(routes, '/namespaces');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        namespaces: [
          { id: 'ns-1', arn: 'arn:ns-1', name: 'shop', type: 'HTTP' },
          { id: 'ns-2', arn: 'arn:ns-2', name: 'shop.local', type: 'DNS_PRIVATE' },
        ],
      },
    });
  });

  it('should name the service and the cluster of every member of a namespace', async () => {
    // Arrange
    ecsMock.on(ListServicesByNamespaceCommand).resolves({
      serviceArns: ['arn:aws:ecs:us-east-1:000000000000:service/prod/web'],
    });

    // Act
    const response = await callRoute(routes, '/namespace-members?namespace=arn:ns/ns-1');

    // Assert
    expect(response.body).toEqual({ members: [{ serviceName: 'web', clusterName: 'prod' }] });
    expect(ecsMock.commandCalls(ListServicesByNamespaceCommand)[0]?.args[0].input).toMatchObject({
      namespace: 'arn:ns/ns-1',
    });
  });

  it('should answer 400 without a namespace', async () => {
    expect((await callRoute(routes, '/namespace-members')).status).toBe(400);
  });
});
