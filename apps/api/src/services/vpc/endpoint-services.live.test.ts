import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  ElasticLoadBalancingV2Client,
  type LoadBalancerTypeEnum,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive } from '../../test/live-emulator.js';
import type { EndpointConnection } from './endpoint-services/endpoint-connections-service.js';
import type { EndpointServiceSummary } from './endpoint-services/endpoint-services-service.js';
import type { ServiceLoadBalancer } from './endpoint-services/load-balancers-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const WAIT = { timeout: 15_000, interval: 300 };
/** A load balancer name has at most 32 characters. */
const LOAD_BALANCER_NAME_LENGTH = 32;

interface ErrorBody {
  error: { code: string; message: string };
}

describeLive('VPC endpoint services against the emulator', () => {
  const live = createLiveVpcContext('endpoint-services');
  const config = loadConfig();
  const elb = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'vpc-endpoint-services-elb-live',
    (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
  );

  async function createLoadBalancer(type: LoadBalancerTypeEnum, subnetId: string) {
    const name = live.name().slice(-LOAD_BALANCER_NAME_LENGTH);
    const output = await elb().send(
      new CreateLoadBalancerCommand({
        Name: name.replace(/^-+/, ''),
        Type: type,
        Scheme: type === 'gateway' ? undefined : 'internal',
        Subnets: [subnetId],
      }),
    );
    const arn = output.LoadBalancers?.[0]?.LoadBalancerArn ?? '';
    live.onCleanup(() => elb().send(new DeleteLoadBalancerCommand({ LoadBalancerArn: arn })));
    return arn;
  }

  async function createService(input: Record<string, unknown>): Promise<EndpointServiceSummary> {
    const response = await live.send<{ endpointService: EndpointServiceSummary }>(
      'vpc/endpoint-services',
      'POST',
      input,
    );
    expect(response.status).toBe(201);
    const { endpointService } = response.body;
    live.onCleanup(() => live.send(`vpc/endpoint-services/${endpointService.serviceId}`, 'DELETE'));
    return endpointService;
  }

  async function getService(serviceId: string): Promise<EndpointServiceSummary> {
    const path = `vpc/endpoint-services/${serviceId}`;
    const response = await live.send<{ endpointService: EndpointServiceSummary }>(path);
    return response.body.endpointService;
  }

  async function connectionStates(serviceId: string): Promise<Record<string, string | null>> {
    const response = await live.send<{ endpointConnections: EndpointConnection[] }>(
      `vpc/endpoint-services/${serviceId}/connections`,
    );
    return Object.fromEntries(
      response.body.endpointConnections.map(({ endpointId, state }) => [endpointId, state]),
    );
  }

  it('should change the load balancers, the acceptance and the private DNS name', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.96.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.96.1.0/24', 'us-east-1a');
    const firstArn = await createLoadBalancer('network', subnetId);
    const secondArn = await createLoadBalancer('network', subnetId);

    // Act
    const service = await createService({
      name: live.name(),
      loadBalancerArns: [firstArn],
      privateDnsName: 'orders.lc-example.com',
    });
    const path = `vpc/endpoint-services/${service.serviceId}`;
    const inUse = await live.send<ErrorBody>('vpc/endpoint-services', 'POST', {
      loadBalancerArns: [firstArn],
    });
    const change = await live.send(path, 'PATCH', {
      loadBalancerArns: { add: [secondArn], remove: [firstArn] },
      acceptanceRequired: false,
    });
    const verification = await live.send(`${path}/private-dns-verification`, 'POST');

    // Assert
    expect(service).toMatchObject({
      serviceType: 'Interface',
      acceptanceRequired: true,
      privateDnsVerification: { state: 'pendingVerification', type: 'TXT' },
    });
    expect(inUse).toMatchObject({ status: 409, body: { error: { code: 'LoadBalancerInUse' } } });
    expect([change.status, verification.status]).toEqual([204, 204]);
    await expect
      .poll(async () => getService(service.serviceId), WAIT)
      .toMatchObject({
        loadBalancerArns: [secondArn],
        acceptanceRequired: false,
        privateDnsVerification: { state: 'verified' },
      });
    const loadBalancers = await live.send<{ loadBalancers: ServiceLoadBalancer[] }>(
      'vpc/endpoint-services/load-balancers',
    );
    expect(loadBalancers.body.loadBalancers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ loadBalancerArn: firstArn, endpointServiceId: null }),
        expect.objectContaining({
          loadBalancerArn: secondArn,
          endpointServiceId: service.serviceId,
        }),
      ]),
    );

    // Act: remove the name
    await live.send(path, 'PATCH', { privateDnsName: null });

    // Assert
    expect(await getService(service.serviceId)).toMatchObject({
      privateDnsName: null,
      privateDnsVerification: null,
    });
  });

  it('should accept and reject endpoints, and keep a service with connections', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.97.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.97.1.0/24', 'us-east-1a');
    const service = await createService({
      loadBalancerArns: [await createLoadBalancer('network', subnetId)],
    });
    const path = `vpc/endpoint-services/${service.serviceId}`;
    const connect = async () => {
      const response = await live.send<{ endpoint: { endpointId: string } }>(
        'vpc/endpoints',
        'POST',
        {
          type: 'Interface',
          vpcId,
          serviceName: service.serviceName,
          subnets: [{ subnetId }],
        },
      );
      const { endpointId } = response.body.endpoint;
      live.onCleanup(() => live.send(`vpc/endpoints/${endpointId}`, 'DELETE'));
      return endpointId;
    };
    const acceptedId = await connect();
    const rejectedId = await connect();

    // Act
    await live.send(`${path}/connections/${acceptedId}`, 'PUT', { answer: 'accept' });
    await live.send(`${path}/connections/${rejectedId}`, 'PUT', { answer: 'reject' });

    // Assert
    await expect
      .poll(() => connectionStates(service.serviceId), WAIT)
      .toEqual({ [acceptedId]: 'available', [rejectedId]: 'rejected' });
    const refused = await live.send<ErrorBody>(path, 'DELETE');
    expect(refused).toMatchObject({
      status: 409,
      body: { error: { code: 'ExistingVpcEndpointConnections' } },
    });

    // Act: only the rejected connection is left
    await live.send(`vpc/endpoints/${acceptedId}`, 'DELETE');
    await expect
      .poll(() => connectionStates(service.serviceId), WAIT)
      .toEqual({ [rejectedId]: 'rejected' });
    const deletion = await live.send(path, 'DELETE');

    // Assert
    expect(deletion.status).toBe(204);
    expect((await live.send(path)).status).toBe(404);
  });

  it('should put a service on a Gateway Load Balancer', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.98.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.98.1.0/24', 'us-east-1a');
    const loadBalancerArn = await createLoadBalancer('gateway', subnetId);

    // Act
    const service = await createService({ loadBalancerArns: [loadBalancerArn] });
    const privateName = await live.send(`vpc/endpoint-services/${service.serviceId}`, 'PATCH', {
      privateDnsName: 'fw.lc-example.com',
    });

    // Assert
    expect(service).toMatchObject({
      serviceType: 'GatewayLoadBalancer',
      loadBalancerArns: [loadBalancerArn],
    });
    expect(privateName.status).toBe(409);
  });
});
