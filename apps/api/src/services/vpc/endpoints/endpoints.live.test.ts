import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLiveVpcContext } from '../vpc-live-context.js';
import type { VpcDetail } from '../vpcs/vpcs-service.js';
import type { EndpointServiceOption } from './endpoint-services-service.js';
import type { EndpointSummary } from './endpoints-service.js';

const VPC_CIDR = '10.76.0.0/16';
const S3 = 'com.amazonaws.us-east-1.s3';
const SQS = 'com.amazonaws.us-east-1.sqs';
const POLICY = '{"Statement":[{"Effect":"Allow","Principal":"*","Action":"s3:*","Resource":"*"}]}';

const live = createLiveVpcContext('endpoints');

async function read(endpointId: string): Promise<EndpointSummary> {
  const { status, body } = await live.send<{ endpoint: EndpointSummary }>(
    `vpc/endpoints/${endpointId}`,
  );
  expect(status).toBe(200);
  return body.endpoint;
}

async function create(input: object): Promise<string> {
  const { status, body } = await live.send<{ endpoint: EndpointSummary }>(
    'vpc/endpoints',
    'POST',
    input,
  );
  expect(status).toBe(201);
  return body.endpoint.endpointId;
}

async function update(endpointId: string, input: object): Promise<void> {
  const { status } = await live.send(`vpc/endpoints/${endpointId}`, 'PATCH', input);
  expect(status).toBe(204);
}

describeLive('VPC endpoints against the emulator', () => {
  it('should list S3 as a gateway and as an interface service', async () => {
    // Act
    const { body } = await live.send<{ services: EndpointServiceOption[] }>(
      'vpc/endpoints/services',
    );
    const unknown = await live.send('vpc/endpoints/services?serviceName=nope');

    // Assert
    const s3Types = body.services
      .filter((service) => service.serviceName === S3)
      .map((service) => service.serviceType);
    expect(s3Types.toSorted()).toEqual(['Gateway', 'Interface']);
    expect(unknown).toMatchObject({ status: 400, body: { error: { code: 'InvalidServiceName' } } });
  });

  it('should create, change and delete a gateway endpoint', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const { body } = await live.send<{ vpc: VpcDetail }>(`vpc/vpcs/${vpcId}`);
    const routeTableId = body.vpc.mainRouteTableId ?? '';

    // Act
    const endpointId = await create({ type: 'Gateway', vpcId, serviceName: S3 });
    await update(endpointId, { routeTableIds: { add: [routeTableId], remove: [] } });
    const { policyDocument: previous } = await read(endpointId);
    await update(endpointId, { policy: { document: POLICY, previous } });
    const changed = await read(endpointId);
    const stale = await live.send(`vpc/endpoints/${endpointId}`, 'PATCH', {
      policy: { document: null, previous },
    });
    await update(endpointId, {
      routeTableIds: { add: [], remove: [routeTableId] },
      policy: { document: null, previous: changed.policyDocument },
    });
    const reset = await read(endpointId);
    const deleted = await live.send(`vpc/endpoints/${endpointId}`, 'DELETE');
    const missing = await live.send(`vpc/endpoints/${endpointId}`);

    // Assert
    expect(changed).toMatchObject({ endpointType: 'Gateway', routeTableIds: [routeTableId] });
    expect(changed.policyDocument).toContain('s3:*');
    expect(stale).toMatchObject({ status: 409, body: { error: { code: 'CHANGED_SINCE_OPENED' } } });
    expect(reset.routeTableIds).toEqual([]);
    expect(reset.policyDocument).not.toContain('s3:*');
    expect([deleted.status, missing.status]).toEqual([204, 404]);
  });

  it('should create an interface endpoint and move it to another subnet of the zone', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const first = await live.createSubnet(vpcId, '10.76.1.0/24');
    const second = await live.createSubnet(vpcId, '10.76.2.0/24');

    // Act
    const endpointId = await create({
      type: 'Interface',
      vpcId,
      serviceName: SQS,
      subnets: [{ subnetId: first, ipv4Address: '10.76.1.50' }],
    });
    await expect.poll(async () => (await read(endpointId)).state).toBe('available');
    const created = await read(endpointId);
    await update(endpointId, { subnetIds: { add: [second], remove: [first] } });

    // Assert
    expect(created).toMatchObject({ subnetIds: [first], privateDnsEnabled: false });
    expect(created.securityGroupIds).toHaveLength(1);
    expect(created.networkInterfaceIds).toHaveLength(1);
    expect((await read(endpointId)).subnetIds).toEqual([second]);
  });

  it('should create, change and delete an Instance Connect endpoint', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const subnetId = await live.createSubnet(vpcId, '10.76.1.0/24');

    // Act
    const endpointId = await create({ type: 'InstanceConnect', name: live.name(), subnetId });
    await expect.poll(async () => (await read(endpointId)).state).toBe('create-complete');
    await update(endpointId, { preserveClientIp: true });
    const changed = await read(endpointId);
    const deleted = await live.send(`vpc/endpoints/${endpointId}`, 'DELETE');

    // Assert
    expect(changed).toMatchObject({ endpointType: 'InstanceConnect', preserveClientIp: true });
    expect(deleted.status).toBe(204);
    // A deleted Instance Connect endpoint stays listed
    await expect.poll(async () => (await read(endpointId)).state).toBe('delete-complete');
  });
});
