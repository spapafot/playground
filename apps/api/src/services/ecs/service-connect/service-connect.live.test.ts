import {
  DescribeServicesCommand,
  ECSClient,
  UpdateServiceCommand,
  type ServiceConnectConfiguration,
} from '@aws-sdk/client-ecs';
import { DeleteNamespaceCommand, ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  BUSYBOX_IMAGE,
  createEcsLiveFixture,
  NGINX_IMAGE,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

interface ServiceDetail {
  runningCount: number;
  rolloutState: string | null;
  serviceConnect: { namespace: string; endpoints: { portName: string }[] } | null;
}

describeLive('ECS Service Connect (live)', () => {
  const fixture = createEcsLiveFixture('connect');
  const namespace = uniqueName('lc-ecs-ns');
  const logGroupName = `/lc-ecs/${fixture.clusterName}`;
  const config = loadConfig();
  const clients = new ClientFactory(config, new EmulatorConnection(config));
  // Sets the Service Connect settings that Playground has no field for
  const getEcs = clients.provider('ecs-live-connect', (baseConfig) => new ECSClient(baseConfig));
  // Playground lists namespaces but does not delete them
  const getCloudMap = clients.provider(
    'ecs-live-cloud-map',
    (baseConfig) => new ServiceDiscoveryClient(baseConfig),
  );

  async function findNamespace(): Promise<{ id: string; type: string } | undefined> {
    const { namespaces } = await sendOk<{
      namespaces: { id: string; name: string; type: string }[];
    }>('/api/ecs/namespaces');
    return namespaces.find(({ name }) => name === namespace);
  }

  async function readService(name: string): Promise<ServiceDetail> {
    return (await sendOk<{ service: ServiceDetail }>(`${fixture.clusterPath}/services/${name}`))
      .service;
  }

  async function createService(serviceName: string, taskDefinition: string, endpoints: unknown[]) {
    await sendOk(`${fixture.clusterPath}/services`, 'POST', {
      serviceName,
      taskDefinition,
      desiredCount: 1,
      launchType: 'FARGATE',
      deployment: {
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: true, rollback: true },
      },
      network: await fixture.network(),
      serviceConnect: { namespace, endpoints },
    });
  }

  beforeAll(async () => {
    await fixture.createCluster({ defaultNamespace: namespace });
    await sendOk('/api/cloudwatch/log-groups', 'POST', { name: logGroupName });
  });

  afterAll(async () => {
    await fixture.cleanUp();
    await send(`/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE');
    // Cloud Map keeps a namespace that still has a service, so the deleted ECS services left none
    const created = await findNamespace();
    if (created) await getCloudMap().send(new DeleteNamespaceCommand({ Id: created.id }));
  });

  it('should make the default namespace of a new cluster', async () => {
    const { cluster } = await sendOk<{ cluster: { defaultNamespace: string } }>(
      fixture.clusterPath,
    );

    expect(cluster.defaultNamespace).toBe(namespace);
    expect(await findNamespace()).toMatchObject({ type: 'HTTP' });
  });

  it(
    'should let one service call another by its DNS name',
    async () => {
      // Arrange
      const server = await fixture.register({
        containerDefinitions: [
          {
            name: 'web',
            image: NGINX_IMAGE,
            essential: true,
            portMappings: [{ name: 'http', containerPort: 80 }],
          },
        ],
      });
      const client = await fixture.register({
        executionRoleArn: await fixture.createExecutionRole(),
        containerDefinitions: [
          {
            name: 'client',
            image: BUSYBOX_IMAGE,
            essential: true,
            command: ['sh', '-c', 'wget -qO- http://web.internal:8080/; sleep 5'],
            logConfiguration: {
              logDriver: 'awslogs',
              options: {
                'awslogs-group': logGroupName,
                'awslogs-region': 'us-east-1',
                'awslogs-stream-prefix': 'client',
              },
            },
          },
        ],
      });

      // Act
      await createService('web', server, [
        { portName: 'http', discoveryName: 'web', dnsName: 'web.internal', port: 8080 },
      ]);
      await waitUntil(
        () => readService('web'),
        ({ rolloutState }) => rolloutState === 'COMPLETED',
      );
      await createService('client', client, []);
      const page = await waitUntil(
        async () => (await send(`${fixture.clusterPath}/services/client/logs`)).text(),
        (text) => text.includes('Welcome to nginx'),
      );

      // Assert
      expect(page).toContain('Welcome to nginx');
      const { members } = await sendOk<{ members: { serviceName: string }[] }>(
        `/api/ecs/namespace-members?namespace=${namespace}`,
      );
      expect(members.map(({ serviceName }) => serviceName).sort()).toEqual(['client', 'web']);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  async function readConfiguration(): Promise<ServiceConnectConfiguration | undefined> {
    const { services } = await getEcs().send(
      new DescribeServicesCommand({ cluster: fixture.clusterName, services: ['web'] }),
    );
    return services?.[0]?.deployments?.find(({ status }) => status === 'PRIMARY')
      ?.serviceConnectConfiguration;
  }

  it('should keep the settings that the form does not show', async () => {
    // Arrange
    await getEcs().send(
      new UpdateServiceCommand({
        cluster: fixture.clusterName,
        service: 'web',
        serviceConnectConfiguration: {
          enabled: true,
          namespace,
          logConfiguration: { logDriver: 'awslogs', options: { 'awslogs-group': logGroupName } },
          services: [
            {
              portName: 'http',
              discoveryName: 'web',
              clientAliases: [{ port: 8080, dnsName: 'web.internal' }],
              ingressPortOverride: 15000,
              timeout: { idleTimeoutSeconds: 120, perRequestTimeoutSeconds: 30 },
            },
          ],
        },
      }),
    );
    const before = await readConfiguration();

    // Act
    await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', {
      serviceConnect: {
        namespace,
        endpoints: [
          { portName: 'http', discoveryName: 'web', dnsName: 'store.internal', port: 8080 },
        ],
      },
    });

    // Assert
    expect(before?.services?.[0]?.timeout?.idleTimeoutSeconds).toBe(120);
    expect(await readConfiguration()).toEqual({
      ...before,
      services: [
        { ...before?.services?.[0], clientAliases: [{ port: 8080, dnsName: 'store.internal' }] },
      ],
    });
  });

  it('should start an endpoint without a client alias and without the earlier settings', async () => {
    // Act: the user removes the port, adds it again and empties its port field
    await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', {
      serviceConnect: {
        namespace,
        endpoints: [{ portName: 'http', discoveryName: 'web', isNew: true }],
      },
    });

    // Assert
    expect((await readConfiguration())?.services).toEqual([
      { portName: 'http', discoveryName: 'web' },
    ]);
    expect((await readService('web')).serviceConnect?.endpoints).toEqual([
      {
        portName: 'http',
        discoveryName: 'web',
        dnsName: null,
        port: null,
        hasOtherSettings: false,
      },
    ]);
  });

  it('should turn Service Connect off, and on again under the same discovery name', async () => {
    // Arrange
    const endpoints = [{ portName: 'http', discoveryName: 'web', port: 8080 }];

    // Act
    await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', { serviceConnect: null });
    const turnedOff = await readService('web');
    await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', {
      serviceConnect: { namespace, endpoints },
    });

    // Assert
    expect(turnedOff.serviceConnect).toBeNull();
    expect((await readService('web')).serviceConnect).toMatchObject({ namespace, endpoints });
  });
});
