import { AllocateAddressCommand, ReleaseAddressCommand } from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { NetworkInterfaceSummary } from '../../ec2/network-interfaces/network-interfaces-service.js';
import { createLiveVpcContext } from '../vpc-live-context.js';
import type { NatGatewaySummary } from './nat-gateways-service.js';

const VPC_CIDR = '10.70.0.0/16';
const SUBNET_CIDR = '10.70.1.0/24';
const PRIVATE_IP = '10.70.1.20';
const SECONDARY_PRIVATE_IP = '10.70.1.21';

const live = createLiveVpcContext('nat-gateways');

interface NatGatewayBody {
  natGateway: NatGatewaySummary;
}

async function readGateway(natGatewayId: string): Promise<NatGatewaySummary> {
  const { status, body } = await live.send<NatGatewayBody>(`vpc/nat-gateways/${natGatewayId}`);
  expect(status).toBe(200);
  return body.natGateway;
}

async function createGateway(input: Record<string, unknown>): Promise<string> {
  const { status, body } = await live.send<NatGatewayBody>('vpc/nat-gateways', 'POST', input);
  expect(status).toBe(201);
  const { natGatewayId } = body.natGateway;
  await expect.poll(async () => (await readGateway(natGatewayId)).state).toBe('available');
  return natGatewayId;
}

async function allocateElasticIp(): Promise<string> {
  const { AllocationId = '' } = await live
    .client()
    .send(new AllocateAddressCommand({ Domain: 'vpc' }));
  live.onCleanup(() => live.client().send(new ReleaseAddressCommand({ AllocationId })));
  return AllocationId;
}

describeLive('NAT gateways against the emulator', () => {
  it('should create a public gateway, swap its secondary Elastic IP and delete it', async () => {
    // Arrange: the addresses are allocated first, so the cleanup releases them last
    const [primary, secondary] = [await allocateElasticIp(), await allocateElasticIp()];
    const vpcId = await live.createVpc(VPC_CIDR);
    const subnetId = await live.createSubnet(vpcId, SUBNET_CIDR);
    const name = live.name();

    // Act
    const natGatewayId = await createGateway({
      name,
      subnetId,
      allocationId: primary,
      secondaryAllocationIds: [secondary],
    });

    // Assert
    const gateway = await readGateway(natGatewayId);
    expect(gateway).toMatchObject({ name, vpcId, subnetId, connectivityType: 'public' });
    expect(gateway.addresses.map((address) => address.allocationId)).toEqual([primary, secondary]);

    // Act
    const removed = await live.send(
      `vpc/nat-gateways/${natGatewayId}/secondary-addresses/removal`,
      'POST',
      { associationIds: [gateway.addresses[1]?.associationId], maxDrainDurationSeconds: 1 },
    );

    // Assert
    expect(removed.status).toBe(204);
    await expect
      .poll(async () => (await readGateway(natGatewayId)).addresses.length, { timeout: 10_000 })
      .toBe(1);

    // Act
    const added = await live.send(`vpc/nat-gateways/${natGatewayId}/secondary-addresses`, 'POST', {
      allocationIds: [secondary],
    });
    const deleted = await live.send(`vpc/nat-gateways/${natGatewayId}`, 'DELETE');

    // Assert
    expect([added.status, deleted.status]).toEqual([204, 204]);
    await expect.poll(async () => (await readGateway(natGatewayId)).state).toBe('deleted');
  });

  it('should keep the private addresses of a private gateway', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const subnetId = await live.createSubnet(vpcId, SUBNET_CIDR);
    const natGatewayId = await createGateway({
      subnetId,
      connectivityType: 'private',
      privateIpAddress: PRIVATE_IP,
    });

    // Act
    const added = await live.send(`vpc/nat-gateways/${natGatewayId}/secondary-addresses`, 'POST', {
      privateIpAddresses: [SECONDARY_PRIVATE_IP],
    });

    // Assert
    expect(added.status).toBe(204);
    await expect
      .poll(async () =>
        (await readGateway(natGatewayId)).addresses.map((address) => [
          address.privateIp,
          address.publicIp,
        ]),
      )
      .toEqual([
        [PRIVATE_IP, null],
        [SECONDARY_PRIVATE_IP, null],
      ]);
  });

  it('should mark the interface of a gateway as managed, and delete a VPC that has one', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const subnetId = await live.createSubnet(vpcId, SUBNET_CIDR);
    await createGateway({ subnetId, connectivityType: 'private', privateIpAddress: PRIVATE_IP });

    // Act
    const { body } = await live.send<{ networkInterfaces: NetworkInterfaceSummary[] }>(
      'ec2/network-interfaces',
    );
    const deleted = await live.send(`vpc/vpcs/${vpcId}`, 'DELETE');

    // Assert
    expect(body.networkInterfaces.filter((item) => item.vpcId === vpcId)).toEqual([
      expect.objectContaining({
        interfaceType: 'nat_gateway',
        requesterManaged: true,
        privateIpAddress: PRIVATE_IP,
        status: 'in-use',
      }),
    ]);
    expect(deleted.status).toBe(204);
  });

  it('should answer 404 for a missing gateway', async () => {
    // Act
    const { status } = await live.send('vpc/nat-gateways/nat-0123456789abcdef0');

    // Assert
    expect(status).toBe(404);
  });
});
