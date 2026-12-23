import {
  DeleteNamespaceCommand,
  DeleteServiceCommand,
  ServiceDiscoveryClient,
} from '@aws-sdk/client-servicediscovery';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  createEcsLiveFixture,
  NGINX_IMAGE,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';
import type {
  DiscoveryServiceDetail,
  DiscoveryServiceSummary,
  ServiceDiscoverySettings,
} from './service-discovery-service.js';

const CONTAINER_PORT = 80;
const TTL_SECONDS = 30;

describeLive('ECS service discovery (live)', () => {
  const fixture = createEcsLiveFixture('discovery');
  const namespace = `${uniqueName('lc-ecs-sd')}.local`;
  const config = loadConfig();
  // Playground shows what is in Cloud Map but does not delete it
  const getCloudMap = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'ecs-live-discovery',
    (baseConfig) => new ServiceDiscoveryClient(baseConfig),
  );
  let taskDefinition = '';
  let vpcId = '';

  async function listDiscoveryServices(): Promise<DiscoveryServiceSummary[]> {
    const { discoveryServices } = await sendOk<{ discoveryServices: DiscoveryServiceSummary[] }>(
      '/api/ecs/discovery-services',
    );
    return discoveryServices.filter(({ namespaceName }) => namespaceName === namespace);
  }

  async function findNamespaceId(): Promise<string | undefined> {
    const { namespaces } = await sendOk<{ namespaces: { id: string; name: string }[] }>(
      '/api/ecs/namespaces',
    );
    return namespaces.find(({ name }) => name === namespace)?.id;
  }

  async function createBody(serviceName: string, serviceDiscovery: unknown) {
    return {
      serviceName,
      taskDefinition,
      desiredCount: 1,
      launchType: 'FARGATE',
      deployment: {
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: false, rollback: false },
      },
      network: await fixture.network(),
      serviceDiscovery,
    };
  }

  function newService(name: string, recordType: 'A' | 'SRV') {
    return { type: 'new', name, namespace, vpcId, recordType, ttlSeconds: TTL_SECONDS };
  }

  async function readRegistry(serviceName: string): Promise<ServiceDiscoverySettings | null> {
    const { service } = await sendOk<{
      service: { serviceDiscovery: ServiceDiscoverySettings | null };
    }>(`${fixture.clusterPath}/services/${serviceName}`);
    return service.serviceDiscovery;
  }

  beforeAll(async () => {
    await fixture.createCluster({});
    const { vpcs } = await sendOk<{ vpcs: { vpcId: string; isDefault: boolean }[] }>(
      '/api/ec2/network/vpcs',
    );
    vpcId = vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
    taskDefinition = await fixture.register({
      containerDefinitions: [
        {
          name: 'web',
          image: NGINX_IMAGE,
          essential: true,
          portMappings: [{ name: 'http', containerPort: CONTAINER_PORT }],
        },
      ],
    });
  });

  afterAll(async () => {
    await fixture.cleanUp();
    for (const { id } of await listDiscoveryServices()) {
      await getCloudMap().send(new DeleteServiceCommand({ Id: id }));
    }
    const namespaceId = await findNamespaceId();
    if (namespaceId) await getCloudMap().send(new DeleteNamespaceCommand({ Id: namespaceId }));
  });

  it('should leave nothing in Cloud Map when ECS refuses the service', async () => {
    // Act
    const response = await send(
      `${fixture.clusterPath}/services`,
      'POST',
      await createBody('refused', {
        service: newService('refused', 'SRV'),
        container: { name: 'not-in-the-task-definition', port: CONTAINER_PORT },
      }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(await findNamespaceId()).toBeUndefined();
  });

  it(
    'should register the task, and take the service out of its registry again',
    async () => {
      // Arrange
      await sendOk(
        `${fixture.clusterPath}/services`,
        'POST',
        await createBody('web', {
          service: newService('web', 'SRV'),
          container: { name: 'web', port: CONTAINER_PORT },
        }),
      );
      const registry = await readRegistry('web');
      const detailPath = `/api/ecs/discovery-services/${registry?.serviceId}`;

      // Act
      const registered = await waitUntil(
        async () => {
          await readRegistry('web');
          return (await sendOk<{ discoveryService: DiscoveryServiceDetail }>(detailPath))
            .discoveryService;
        },
        ({ instances }) => instances.length > 0,
      );
      const taken = await send(
        `${fixture.clusterPath}/services`,
        'POST',
        await createBody('web-2', { service: newService('web', 'A') }),
      );
      await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', { serviceDiscovery: null });

      // Assert
      expect(registry).toMatchObject({ containerName: 'web', containerPort: CONTAINER_PORT });
      expect(registered).toMatchObject({
        name: 'web',
        namespaceName: namespace,
        recordTypes: ['SRV'],
        ttlSeconds: TTL_SECONDS,
        instances: [
          {
            clusterName: fixture.clusterName,
            serviceName: 'web',
            port: CONTAINER_PORT,
            healthStatus: 'HEALTHY',
          },
        ],
      });
      expect(registered.instances[0]?.ipv4Address).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
      expect(taken.status).toBe(409);
      expect(await readRegistry('web')).toBeNull();
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});
