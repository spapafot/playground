import {
  CreateServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  UpdateServiceCommand,
} from '@aws-sdk/client-ecs';
import {
  CreatePrivateDnsNamespaceCommand,
  CreateServiceCommand as CreateDiscoveryServiceCommand,
  DeleteNamespaceCommand,
  DeleteServiceCommand as DeleteDiscoveryServiceCommand,
  DiscoverInstancesCommand,
  GetNamespaceCommand,
  GetOperationCommand,
  GetServiceCommand,
  ListNamespacesCommand,
  ListServicesCommand,
  ServiceDiscoveryClient,
} from '@aws-sdk/client-servicediscovery';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  answerServiceAfterCreate,
  callRoute,
  createTestEcsContext,
  ecsError,
  withApiErrors,
} from '../ecs-test-context.js';
import { createServicesRoutes } from '../services/routes.js';
import { createServiceDiscoveryRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const cloudMapMock = mockClient(ServiceDiscoveryClient);

const SERVICES_PATH = '/clusters/prod/services';
const SERVICE_PATH = `${SERVICES_PATH}/web`;
const REGISTRY_ARN = 'arn:aws:servicediscovery:us-east-1:000000000000:service/srv-1';
const DISCOVERY_SERVICE = {
  Id: 'srv-1',
  Arn: REGISTRY_ARN,
  Name: 'web',
  NamespaceId: 'ns-1',
  DnsConfig: { DnsRecords: [{ Type: 'A' as const, TTL: 15 }] },
};
const REGISTERED_SERVICE = {
  serviceName: 'web',
  status: 'ACTIVE',
  serviceRegistries: [{ registryArn: REGISTRY_ARN, containerName: 'web', containerPort: 80 }],
};
const NAMESPACE = { Id: 'ns-1', Name: 'shop.local', Type: 'DNS_PRIVATE' as const };
const NEW_SERVICE = {
  type: 'new',
  name: 'web',
  namespace: 'shop.local',
  vpcId: 'vpc-1',
  recordType: 'A',
  ttlSeconds: 15,
};
const CREATE_BODY = {
  serviceName: 'web',
  taskDefinition: 'web:1',
  desiredCount: 1,
  launchType: 'FARGATE',
  deployment: {
    minimumHealthyPercent: 100,
    maximumPercent: 200,
    circuitBreaker: { enable: true, rollback: true },
  },
  network: { subnets: ['subnet-1'], assignPublicIp: true },
};

describe('ECS service discovery', () => {
  const context = createTestEcsContext();
  const services = withApiErrors(createServicesRoutes(context));
  const discovery = withApiErrors(createServiceDiscoveryRoutes(context));

  beforeEach(() => {
    ecsMock.reset();
    cloudMapMock.reset();
    ecsMock.on(DescribeServicesCommand).resolves({ services: [REGISTERED_SERVICE] });
    ecsMock.on(CreateServiceCommand).resolves({});
    ecsMock.on(UpdateServiceCommand).resolves({});
    cloudMapMock.on(ListNamespacesCommand).resolves({ Namespaces: [NAMESPACE] });
    cloudMapMock.on(CreateDiscoveryServiceCommand).resolves({ Service: DISCOVERY_SERVICE });
    cloudMapMock.on(GetServiceCommand).resolves({ Service: DISCOVERY_SERVICE });
  });

  describe('POST a service', () => {
    beforeEach(() => {
      answerServiceAfterCreate(ecsMock, REGISTERED_SERVICE);
    });

    it('should register the tasks in a new Cloud Map service of an existing namespace', async () => {
      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceDiscovery: { service: NEW_SERVICE },
      });

      // Assert
      expect(response).toMatchObject({
        status: 201,
        body: {
          service: {
            serviceDiscovery: { serviceId: 'srv-1', containerName: 'web', containerPort: 80 },
          },
        },
      });
      expect(
        cloudMapMock.commandCalls(CreateDiscoveryServiceCommand)[0]?.args[0].input,
      ).toMatchObject({
        Name: 'web',
        NamespaceId: 'ns-1',
        DnsConfig: { RoutingPolicy: 'MULTIVALUE', DnsRecords: [{ Type: 'A', TTL: 15 }] },
        HealthCheckCustomConfig: { FailureThreshold: 1 },
      });
      expect(ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input).toMatchObject({
        serviceRegistries: [{ registryArn: REGISTRY_ARN }],
      });
    });

    it('should take back the new namespace and Cloud Map service when ECS refuses', async () => {
      // Arrange
      cloudMapMock
        .on(ListNamespacesCommand)
        .resolves({ Namespaces: [] })
        .on(CreatePrivateDnsNamespaceCommand)
        .resolves({ OperationId: 'operation-1' })
        .on(GetOperationCommand)
        .resolves({ Operation: { Status: 'SUCCESS', Targets: { NAMESPACE: 'ns-new' } } })
        .on(DeleteNamespaceCommand)
        .resolves({ OperationId: 'operation-2' });
      ecsMock.on(CreateServiceCommand).rejects(ecsError('ClientException', 'Refused.'));

      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceDiscovery: { service: NEW_SERVICE },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(
        cloudMapMock.commandCalls(CreatePrivateDnsNamespaceCommand)[0]?.args[0].input,
      ).toMatchObject({ Name: 'shop.local', Vpc: 'vpc-1' });
      expect(
        cloudMapMock.commandCalls(DeleteDiscoveryServiceCommand)[0]?.args[0].input,
      ).toMatchObject({ Id: 'srv-1' });
      expect(cloudMapMock.commandCalls(DeleteNamespaceCommand)[0]?.args[0].input).toMatchObject({
        Id: 'ns-new',
      });
      // A second try right away would still find the namespace while it is being deleted
      expect(cloudMapMock.commandCalls(GetOperationCommand).at(-1)?.args[0].input).toEqual({
        OperationId: 'operation-2',
      });
    });

    it('should answer 409 for a name the namespace has, and keep that service', async () => {
      // Arrange
      cloudMapMock.on(CreateDiscoveryServiceCommand).rejects(ecsError('ServiceAlreadyExists'));

      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceDiscovery: { service: NEW_SERVICE },
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'DiscoveryServiceAlreadyExistsException' } },
      });
      expect(cloudMapMock.commandCalls(DeleteDiscoveryServiceCommand)).toHaveLength(0);
      expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(0);
    });

    it('should refuse a namespace that answers API calls only', async () => {
      // Arrange
      cloudMapMock
        .on(ListNamespacesCommand)
        .resolves({ Namespaces: [{ ...NAMESPACE, Type: 'HTTP' }] });

      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceDiscovery: { service: NEW_SERVICE },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(cloudMapMock.commandCalls(CreatePrivateDnsNamespaceCommand)).toHaveLength(0);
    });

    it.each([
      ['an SRV record without a container', { service: { ...NEW_SERVICE, recordType: 'SRV' } }],
      ['a name with a space', { service: { ...NEW_SERVICE, name: 'my web' } }],
      ['a negative TTL', { service: { ...NEW_SERVICE, ttlSeconds: -1 } }],
      ['no existing service', { service: { type: 'existing', id: '' } }],
    ])('should answer 400 for %s', async (_label, serviceDiscovery) => {
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceDiscovery,
      });

      expect(response.status).toBe(400);
      expect(cloudMapMock.calls()).toHaveLength(0);
    });
  });

  describe('PATCH a service', () => {
    it('should use an existing Cloud Map service with the port of a container', async () => {
      // Act
      const response = await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceDiscovery: {
          service: { type: 'existing', id: 'srv-1' },
          container: { name: 'web', port: 80 },
        },
      });

      // Assert
      expect(response.status).toBe(200);
      expect(
        ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input.serviceRegistries,
      ).toEqual([{ registryArn: REGISTRY_ARN, containerName: 'web', containerPort: 80 }]);
    });

    it.each([
      ['take the service out of its registry for null', { serviceDiscovery: null }, []],
      ['keep the registry when it is left out', { desiredCount: 2 }, undefined],
    ])('should %s', async (_label, body, registries) => {
      await callRoute(services, SERVICE_PATH, 'PATCH', body);

      expect(
        ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input.serviceRegistries,
      ).toEqual(registries);
    });
  });

  describe('GET /discovery-services', () => {
    it('should list the services of every namespace with its name', async () => {
      // Arrange
      cloudMapMock
        .on(ListNamespacesCommand)
        .resolves({ Namespaces: [NAMESPACE, { Id: 'ns-2', Name: 'shop', Type: 'HTTP' }] })
        .on(ListServicesCommand)
        .resolvesOnce({ Services: [DISCOVERY_SERVICE] })
        .resolves({ Services: [{ Id: 'srv-2', Arn: 'arn:srv-2', Name: 'api' }] });

      // Act
      const response = await callRoute(discovery, '/discovery-services');

      // Assert
      expect(response.body).toEqual({
        discoveryServices: [
          {
            id: 'srv-1',
            arn: REGISTRY_ARN,
            name: 'web',
            namespaceName: 'shop.local',
            recordTypes: ['A'],
            ttlSeconds: 15,
          },
          {
            id: 'srv-2',
            arn: 'arn:srv-2',
            name: 'api',
            namespaceName: 'shop',
            recordTypes: [],
            ttlSeconds: null,
          },
        ],
      });
    });

    it('should show one service with the tasks that registered', async () => {
      // Arrange
      cloudMapMock
        .on(GetNamespaceCommand)
        .resolves({ Namespace: NAMESPACE })
        .on(DiscoverInstancesCommand)
        .resolves({
          Instances: [
            {
              InstanceId: 'task-1',
              HealthStatus: 'HEALTHY',
              Attributes: {
                ECS_CLUSTER_NAME: 'prod',
                ECS_SERVICE_NAME: 'web',
                AWS_INSTANCE_IPV4: '172.31.0.4',
                AWS_INSTANCE_PORT: '80',
              },
            },
          ],
        });

      // Act
      const response = await callRoute(discovery, '/discovery-services/srv-1');

      // Assert
      expect(response.body).toMatchObject({
        discoveryService: {
          name: 'web',
          namespaceName: 'shop.local',
          instances: [
            {
              id: 'task-1',
              clusterName: 'prod',
              serviceName: 'web',
              ipv4Address: '172.31.0.4',
              port: 80,
              healthStatus: 'HEALTHY',
            },
          ],
        },
      });
    });

    it('should answer 404 for a service that is gone', async () => {
      cloudMapMock.on(GetServiceCommand).rejects(ecsError('ServiceNotFound'));

      const response = await callRoute(discovery, '/discovery-services/srv-9');

      expect(response.status).toBe(404);
    });
  });
});
