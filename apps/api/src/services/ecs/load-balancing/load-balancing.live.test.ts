import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  createEcsLiveFixture,
  NGINX_IMAGE,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

const HTTP_PORT = 80;
const LISTENER_PORT = 8080;

interface Target {
  state: string | null;
}

describeLive('ECS load balancing (live)', () => {
  const fixture = createEcsLiveFixture('lb');
  // Load balancer and target group names stop at 32 characters
  const loadBalancerName = uniqueName('lc-ecs-lb').slice(0, 32);
  const targetGroupName = uniqueName('lc-ecs-tg').slice(0, 32);
  const servicePath = `${fixture.clusterPath}/services/web`;
  let taskDefinition = '';
  let network: Awaited<ReturnType<typeof fixture.network>>;

  function serviceInput(serviceName: string, loadBalancing: Record<string, unknown>) {
    return {
      serviceName,
      taskDefinition,
      desiredCount: 1,
      launchType: 'FARGATE',
      deployment: {
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: true, rollback: true },
      },
      network,
      loadBalancing,
    };
  }

  function newLoadBalancing(overrides: Record<string, unknown> = {}) {
    return {
      type: 'application',
      containerName: 'web',
      containerPort: HTTP_PORT,
      healthCheckGracePeriodSeconds: 15,
      loadBalancer: { kind: 'new', name: loadBalancerName, subnetIds: network.subnets },
      listener: { kind: 'new', port: LISTENER_PORT },
      targetGroup: {
        kind: 'new',
        name: targetGroupName,
        vpcId: network.vpcId,
        healthCheckPath: '/',
      },
      ...overrides,
    };
  }

  beforeAll(async () => {
    network = await fixture.network();
    taskDefinition = await fixture.register({
      containerDefinitions: [
        {
          name: 'web',
          image: NGINX_IMAGE,
          essential: true,
          portMappings: [{ containerPort: HTTP_PORT, name: 'http' }],
        },
      ],
    });
    await fixture.createCluster();
  });

  afterAll(async () => {
    await fixture.cleanUp();
    await send(`/api/ec2/load-balancers/elbv2/${loadBalancerName}`, 'DELETE');
    await send(`/api/ec2/target-groups/${targetGroupName}`, 'DELETE');
  });

  it('should leave no load balancer or target group when ECS refuses the service', async () => {
    // Act
    const response = await send(
      `${fixture.clusterPath}/services`,
      'POST',
      serviceInput('refused', newLoadBalancing({ containerName: 'missing' })),
    );

    // Assert
    expect(response.status).toBe(400);
    const group = await send(`/api/ec2/target-groups/${targetGroupName}`);
    const loadBalancer = await send(`/api/ec2/load-balancers/elbv2/${loadBalancerName}`);
    expect([group.status, loadBalancer.status]).toEqual([404, 404]);
  });

  it(
    'should answer requests through a new load balancer, then take the service out of it',
    async () => {
      // Act
      const { service } = await sendOk<{ service: { loadBalancers: unknown[] } }>(
        `${fixture.clusterPath}/services`,
        'POST',
        serviceInput('web', newLoadBalancing()),
      );
      const targets = await waitUntil(
        async () =>
          (await sendOk<{ targets: Target[] }>(`/api/ec2/target-groups/${targetGroupName}/targets`))
            .targets,
        (current) => current.some((target) => target.state === 'healthy'),
      );
      const { loadBalancer } = await sendOk<{ loadBalancer: { dnsName: string } }>(
        `/api/ec2/load-balancers/elbv2/${loadBalancerName}`,
      );
      const page = await fetch(`http://${loadBalancer.dnsName}`);

      // Assert
      expect(service).toMatchObject({
        healthCheckGracePeriodSeconds: 15,
        loadBalancers: [{ targetGroupName, containerName: 'web', containerPort: HTTP_PORT }],
      });
      expect(targets).toEqual([expect.objectContaining({ state: 'healthy' })]);
      expect(await page.text()).toContain('nginx');

      // Act: load balancing off
      const updated = await sendOk<{ service: { loadBalancers: unknown[] } }>(
        servicePath,
        'PATCH',
        { loadBalancing: null },
      );

      // Assert
      expect(updated.service.loadBalancers).toEqual([]);

      // Act: a service that ECS would refuse, with a listener that exists with the same settings
      const repeated = await send(
        `${fixture.clusterPath}/services`,
        'POST',
        serviceInput(
          'refused',
          newLoadBalancing({
            containerName: 'missing',
            loadBalancer: { kind: 'existing', name: loadBalancerName },
            targetGroup: { kind: 'existing', name: targetGroupName },
          }),
        ),
      );

      // Assert
      const { listeners } = await sendOk<{ listeners: { port: number }[] }>(
        `/api/ec2/load-balancers/elbv2/${loadBalancerName}/listeners`,
      );
      expect(listeners).toEqual([expect.objectContaining({ port: LISTENER_PORT })]);
      expect(repeated.status).toBe(409);
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});
