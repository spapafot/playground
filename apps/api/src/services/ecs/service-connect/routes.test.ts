import { ApplicationAutoScalingClient } from '@aws-sdk/client-application-auto-scaling';
import {
  CreateClusterCommand,
  CreateServiceCommand,
  DescribeClustersCommand,
  DescribeServicesCommand,
  ECSClient,
  type ServiceConnectService,
  UpdateClusterCommand,
  UpdateServiceCommand,
} from '@aws-sdk/client-ecs';
import {
  CreateHttpNamespaceCommand,
  DeleteNamespaceCommand,
  DeleteServiceCommand as DeleteCloudMapServiceCommand,
  GetOperationCommand,
  ListNamespacesCommand,
  ServiceDiscoveryClient,
} from '@aws-sdk/client-servicediscovery';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createClustersRoutes } from '../clusters/routes.js';
import {
  answerServiceAfterCreate,
  callRoute,
  createTestEcsContext,
  ecsError,
  withApiErrors,
} from '../ecs-test-context.js';
import { createServicesRoutes } from '../services/routes.js';

const ecsMock = mockClient(ECSClient);
const cloudMapMock = mockClient(ServiceDiscoveryClient);
// A delete takes the service out of auto scaling first
mockClient(ApplicationAutoScalingClient);

const SERVICES_PATH = '/clusters/prod/services';
const SERVICE_PATH = `${SERVICES_PATH}/web`;
const NAMESPACE_ARN = 'arn:aws:servicediscovery:us-east-1:000000000000:namespace/ns-1';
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
const SERVICE_CONNECT = {
  namespace: 'shop',
  endpoints: [{ portName: 'http', discoveryName: 'web', dnsName: 'web.shop', port: 8080 }],
};
const SDK_SERVICE_CONNECT = {
  enabled: true,
  namespace: 'shop',
  services: [
    {
      portName: 'http',
      discoveryName: 'web',
      clientAliases: [{ port: 8080, dnsName: 'web.shop' }],
    },
  ],
};
const CONNECTED_SERVICE = {
  serviceName: 'web',
  status: 'ACTIVE',
  deployments: [{ status: 'PRIMARY', serviceConnectConfiguration: SDK_SERVICE_CONNECT }],
};
function connectedService(...endpoints: ServiceConnectService[]) {
  return {
    ...CONNECTED_SERVICE,
    deployments: [
      {
        status: 'PRIMARY',
        serviceConnectConfiguration: { ...SDK_SERVICE_CONNECT, services: endpoints },
      },
    ],
  };
}
const CLUSTER_BODY = { clusterName: 'prod', containerInsights: 'disabled' };

function createServiceInput() {
  return ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input;
}

function updateServiceInput() {
  return ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input;
}

describe('ECS Service Connect', () => {
  const context = createTestEcsContext();
  const services = withApiErrors(createServicesRoutes(context));
  const clusters = withApiErrors(createClustersRoutes(context));

  beforeEach(() => {
    ecsMock.reset();
    cloudMapMock.reset();
    answerServiceAfterCreate(ecsMock, CONNECTED_SERVICE);
    cloudMapMock
      .on(ListNamespacesCommand)
      .resolves({ Namespaces: [{ Id: 'ns-1', Arn: NAMESPACE_ARN, Name: 'shop', Type: 'HTTP' }] });
    cloudMapMock.on(CreateHttpNamespaceCommand).resolves({ OperationId: 'op-1' });
    cloudMapMock.on(DeleteCloudMapServiceCommand).resolves({});
    cloudMapMock
      .on(GetOperationCommand)
      .resolves({ Operation: { Status: 'SUCCESS', Targets: { NAMESPACE: 'ns-new' } } });
  });

  describe('of a service', () => {
    it('should put the service in an existing namespace and read its endpoints back', async () => {
      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceConnect: SERVICE_CONNECT,
      });

      // Assert
      expect(response).toMatchObject({
        status: 201,
        body: {
          service: {
            serviceConnect: {
              ...SERVICE_CONNECT,
              endpoints: [{ ...SERVICE_CONNECT.endpoints[0], hasOtherSettings: false }],
            },
          },
        },
      });
      expect(createServiceInput()?.serviceConnectConfiguration).toEqual(SDK_SERVICE_CONNECT);
      expect(cloudMapMock.commandCalls(CreateHttpNamespaceCommand)).toHaveLength(0);
    });

    it('should read a service without Service Connect as turned off', async () => {
      // Arrange
      ecsMock.on(DescribeServicesCommand).resolves({
        services: [
          {
            serviceName: 'web',
            status: 'ACTIVE',
            deployments: [{ status: 'PRIMARY', serviceConnectConfiguration: { enabled: false } }],
          },
        ],
      });

      // Act
      const response = await callRoute(services, SERVICE_PATH);

      // Assert
      expect(response.body).toMatchObject({ service: { serviceConnect: null } });
    });

    it('should make a namespace nobody has yet, and delete it when the service is refused', async () => {
      // Arrange
      ecsMock.on(CreateServiceCommand).rejects(ecsError('InvalidParameterException', 'No.'));

      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceConnect: { namespace: 'new-shop', endpoints: [] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(cloudMapMock.commandCalls(CreateHttpNamespaceCommand)[0]?.args[0].input).toMatchObject(
        { Name: 'new-shop' },
      );
      expect(cloudMapMock.commandCalls(DeleteNamespaceCommand)[0]?.args[0].input).toEqual({
        Id: 'ns-new',
      });
    });

    it('should answer 400 for the ARN of a namespace that does not exist', async () => {
      // Act
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceConnect: { namespace: `${NAMESPACE_ARN}-gone`, endpoints: [] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(0);
    });

    it.each([
      ['a port named twice', [SERVICE_CONNECT.endpoints[0], SERVICE_CONNECT.endpoints[0]]],
      ['an upper case discovery name', [{ portName: 'http', discoveryName: 'Web', port: 80 }]],
      ['a DNS name with a space', [{ portName: 'http', dnsName: 'my web', port: 80 }]],
      ['a port of 0', [{ portName: 'http', port: 0 }]],
    ])('should answer 400 for %s', async (_case, endpoints) => {
      const response = await callRoute(services, SERVICES_PATH, 'POST', {
        ...CREATE_BODY,
        serviceConnect: { namespace: 'shop', endpoints },
      });

      expect(response.status).toBe(400);
    });

    it('should keep the settings that the form does not show, by port name', async () => {
      // Arrange
      const logConfiguration = {
        logDriver: 'awslogs' as const,
        options: { 'awslogs-group': 'sc' },
      };
      const kept = {
        ingressPortOverride: 15000,
        timeout: { idleTimeoutSeconds: 120 },
        tls: { issuerCertificateAuthority: { awsPcaAuthorityArn: 'arn:aws:acm-pca:::ca/1' } },
      };
      const otherAlias = { port: 9090, dnsName: 'old-web.shop' };
      ecsMock.on(DescribeServicesCommand).resolves({
        services: [
          {
            serviceName: 'web',
            status: 'ACTIVE',
            deployments: [
              {
                status: 'PRIMARY',
                serviceConnectConfiguration: {
                  enabled: true,
                  namespace: 'shop',
                  logConfiguration,
                  services: [
                    {
                      portName: 'admin',
                      ingressPortOverride: 15001,
                      clientAliases: [{ port: 81 }],
                    },
                    {
                      portName: 'http',
                      discoveryName: 'web',
                      clientAliases: [{ port: 8080, dnsName: 'web.shop' }, otherAlias],
                      ...kept,
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      // Act: the user removes "admin", renames "http" and adds "grpc"
      await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceConnect: {
          namespace: 'shop',
          endpoints: [
            { portName: 'http', discoveryName: 'web', dnsName: 'store.shop', port: 8080 },
            { portName: 'grpc', port: 50051 },
          ],
        },
      });

      // Assert
      expect(updateServiceInput()?.serviceConnectConfiguration).toEqual({
        enabled: true,
        namespace: 'shop',
        logConfiguration,
        services: [
          {
            portName: 'http',
            discoveryName: 'web',
            clientAliases: [{ port: 8080, dnsName: 'store.shop' }, otherAlias],
            ...kept,
          },
          { portName: 'grpc', clientAliases: [{ port: 50051 }] },
        ],
      });
    });

    it('should start a port that was removed and added again without the earlier settings', async () => {
      // Arrange
      const endpoint = { portName: 'http', clientAliases: [{ port: 80 }] };
      ecsMock.on(DescribeServicesCommand).resolves({
        services: [connectedService({ ...endpoint, ingressPortOverride: 15000 })],
      });

      // Act
      await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceConnect: {
          namespace: 'shop',
          endpoints: [{ portName: 'http', port: 80, isNew: true }],
        },
      });

      // Assert
      expect(updateServiceInput()?.serviceConnectConfiguration?.services).toEqual([endpoint]);
    });

    it('should read and keep an endpoint without a client alias', async () => {
      // Arrange
      const timeout = { idleTimeoutSeconds: 120 };
      ecsMock
        .on(DescribeServicesCommand)
        .resolves({ services: [connectedService({ portName: 'http', timeout })] });

      // Act
      const read = await callRoute(services, SERVICE_PATH);
      await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceConnect: {
          namespace: 'shop',
          endpoints: [{ portName: 'http', discoveryName: 'web' }],
        },
      });

      // Assert
      expect(read.body).toMatchObject({
        service: { serviceConnect: { endpoints: [{ dnsName: null, port: null }] } },
      });
      expect(updateServiceInput()?.serviceConnectConfiguration?.services).toEqual([
        { portName: 'http', discoveryName: 'web', timeout },
      ]);
    });

    it('should remove only the first alias when its port is emptied', async () => {
      // Arrange
      const otherAlias = { port: 9090, dnsName: 'old-web.shop' };
      ecsMock.on(DescribeServicesCommand).resolves({
        services: [
          connectedService({ portName: 'http', clientAliases: [{ port: 80 }, otherAlias] }),
        ],
      });

      // Act
      await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceConnect: { namespace: 'shop', endpoints: [{ portName: 'http' }] },
      });

      // Assert
      expect(updateServiceInput()?.serviceConnectConfiguration?.services).toEqual([
        { portName: 'http', clientAliases: [otherAlias] },
      ]);
    });

    it('should refuse a DNS name without a port, which ECS would drop', async () => {
      // Act
      const response = await callRoute(services, SERVICE_PATH, 'PATCH', {
        serviceConnect: {
          namespace: 'shop',
          endpoints: [{ portName: 'http', dnsName: 'web.shop' }],
        },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(UpdateServiceCommand)).toHaveLength(0);
    });

    it.each<[string, Partial<ServiceConnectService>, boolean]>([
      ['only what the form shows', { clientAliases: [{ port: 80, dnsName: 'web' }] }, false],
      ['a timeout', { timeout: { idleTimeoutSeconds: 120 } }, true],
      ['TLS', { tls: { issuerCertificateAuthority: {} } }, true],
      ['a port override', { ingressPortOverride: 15000 }, true],
      ['a second alias', { clientAliases: [{ port: 80 }, { port: 81 }] }, true],
      [
        'test traffic rules',
        { clientAliases: [{ port: 80, testTrafficRules: { header: { name: 'x-test' } } }] },
        true,
      ],
    ])(
      'should tell whether an endpoint has settings without a field: %s',
      async (_case, settings, hasOtherSettings) => {
        // Arrange
        ecsMock
          .on(DescribeServicesCommand)
          .resolves({ services: [connectedService({ portName: 'http', ...settings })] });

        // Act
        const response = await callRoute(services, SERVICE_PATH);

        // Assert
        expect(response.body).toMatchObject({
          service: { serviceConnect: { endpoints: [{ hasOtherSettings }] } },
        });
      },
    );

    it('should answer the name of a namespace that ECS took from the cluster as an ARN', async () => {
      // Arrange
      const service = connectedService({ portName: 'http' });
      service.deployments[0]!.serviceConnectConfiguration.namespace = NAMESPACE_ARN;
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service] });

      // Act
      const response = await callRoute(services, SERVICE_PATH);

      // Assert
      expect(response.body).toMatchObject({ service: { serviceConnect: { namespace: 'shop' } } });
    });

    it.each([
      ['turn Service Connect off for null', null, { enabled: false }],
      ['leave Service Connect alone when it is not sent', undefined, undefined],
    ])('should %s', async (_case, serviceConnect, sent) => {
      // Arrange
      ecsMock.on(DescribeServicesCommand).resolves({ services: [CONNECTED_SERVICE] });

      // Act
      const response = await callRoute(services, SERVICE_PATH, 'PATCH', { serviceConnect });

      // Assert
      expect(response.status).toBe(200);
      expect(updateServiceInput()?.serviceConnectConfiguration).toEqual(sent);
    });

    describe('with Cloud Map services of its endpoints', () => {
      const publishing = (...names: string[]) => ({
        ...CONNECTED_SERVICE,
        deployments: [
          {
            ...CONNECTED_SERVICE.deployments[0],
            serviceConnectResources: names.map((name) => ({
              discoveryName: name,
              discoveryArn: `arn:aws:servicediscovery:us-east-1:000000000000:service/srv-${name}`,
            })),
          },
        ],
      });

      function deletedCloudMapServices() {
        return cloudMapMock
          .commandCalls(DeleteCloudMapServiceCommand)
          .map(({ args }) => args[0].input.Id);
      }

      it('should free the discovery name that an update drops', async () => {
        // Arrange
        ecsMock
          .on(DescribeServicesCommand)
          .resolvesOnce({ services: [publishing('web', 'api')] })
          .resolves({ services: [publishing('web')] });

        // Act
        const response = await callRoute(services, SERVICE_PATH, 'PATCH', {
          serviceConnect: SERVICE_CONNECT,
        });

        // Assert
        expect(response.status).toBe(200);
        expect(deletedCloudMapServices()).toEqual(['srv-api']);
      });

      it('should free no name when ECS refuses the update', async () => {
        // Arrange
        ecsMock.on(DescribeServicesCommand).resolves({ services: [publishing('web')] });
        ecsMock.on(UpdateServiceCommand).rejects(new Error('refused'));

        // Act
        await callRoute(services, SERVICE_PATH, 'PATCH', { serviceConnect: null });

        // Assert
        expect(deletedCloudMapServices()).toEqual([]);
      });

      it('should free the names of a deleted service, also when Cloud Map keeps one', async () => {
        // Arrange
        ecsMock.on(DescribeServicesCommand).resolves({ services: [publishing('web', 'api')] });
        cloudMapMock
          .on(DeleteCloudMapServiceCommand)
          .rejectsOnce(new Error('ResourceInUse'))
          .resolves({});

        // Act
        const response = await callRoute(services, `${SERVICE_PATH}?force=true`, 'DELETE');

        // Assert
        expect(response.status).toBe(204);
        expect(deletedCloudMapServices()).toEqual(['srv-web', 'srv-api']);
      });
    });
  });

  describe('default namespace of a cluster', () => {
    function mockCluster(): void {
      ecsMock
        .on(DescribeClustersCommand)
        .resolves({ clusters: [{ clusterName: 'prod', status: 'ACTIVE' }] });
    }

    it.each([
      ['its name', NAMESPACE_ARN, 'shop'],
      ['the ARN of one that is gone', `${NAMESPACE_ARN}-gone`, `${NAMESPACE_ARN}-gone`],
    ])('should answer %s, although ECS stores an ARN', async (_case, namespace, answered) => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({
        clusters: [
          { clusterName: 'prod', status: 'ACTIVE', serviceConnectDefaults: { namespace } },
        ],
      });

      // Act
      const response = await callRoute(clusters, '/clusters/prod');

      // Assert
      expect(response.body).toMatchObject({ cluster: { defaultNamespace: answered } });
    });

    it('should make the namespace before the cluster, and delete it when the cluster is refused', async () => {
      // Arrange
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });
      ecsMock.on(CreateClusterCommand).rejects(ecsError('InvalidParameterException', 'No.'));

      // Act
      const response = await callRoute(clusters, '/clusters', 'POST', {
        ...CLUSTER_BODY,
        defaultNamespace: 'new-shop',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(
        ecsMock.commandCalls(CreateClusterCommand)[0]?.args[0].input.serviceConnectDefaults,
      ).toEqual({ namespace: 'new-shop' });
      expect(cloudMapMock.commandCalls(DeleteNamespaceCommand)).toHaveLength(1);
    });

    it('should report why Cloud Map could not make the namespace', async () => {
      // Arrange
      mockCluster();
      cloudMapMock
        .on(GetOperationCommand)
        .resolves({ Operation: { Status: 'FAIL', ErrorMessage: 'Too many namespaces.' } });

      // Act
      const response = await callRoute(clusters, '/clusters/prod', 'PATCH', {
        ...CLUSTER_BODY,
        defaultNamespace: 'new-shop',
      });

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: { error: { message: 'Too many namespaces.' } },
      });
      expect(ecsMock.commandCalls(UpdateClusterCommand)).toHaveLength(0);
    });

    it.each([
      ['clear it for null', null, { namespace: '' }],
      ['keep it when it is not sent', undefined, undefined],
      ['set an existing one', 'shop', { namespace: 'shop' }],
    ])('should %s', async (_case, defaultNamespace, sent) => {
      // Arrange
      mockCluster();

      // Act
      await callRoute(clusters, '/clusters/prod', 'PATCH', { ...CLUSTER_BODY, defaultNamespace });

      // Assert
      expect(
        ecsMock.commandCalls(UpdateClusterCommand)[0]?.args[0].input.serviceConnectDefaults,
      ).toEqual(sent);
    });
  });
});
