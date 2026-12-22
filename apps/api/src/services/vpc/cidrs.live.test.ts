import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { CidrReservationSummary } from './subnets/subnet-cidrs-service.js';
import type { CreateSubnetsResult, SubnetSummary } from './subnets/subnets-service.js';
import type { WorkflowResult } from './vpc-workflows/workflow-runner.js';
import { createLiveVpcContext } from './vpc-live-context.js';
import { nthIpv6Subnet } from './vpc-workflows/workflow-cidr.js';
import type { VpcDetail } from './vpcs/vpcs-service.js';

const VPC_CIDR = '10.73.0.0/16';
const SECONDARY_CIDR = '10.74.0.0/16';
const WORKFLOW_CIDR = '10.75.0.0/16';

const live = createLiveVpcContext('cidrs');

async function readVpc(vpcId: string): Promise<VpcDetail> {
  const { status, body } = await live.send<{ vpc: VpcDetail }>(`vpc/vpcs/${vpcId}`);
  expect(status).toBe(200);
  return body.vpc;
}

async function readSubnet(subnetId: string): Promise<SubnetSummary> {
  const { body } = await live.send<{ subnet: SubnetSummary }>(`vpc/subnets/${subnetId}`);
  return body.subnet;
}

async function addIpv6Block(vpcId: string): Promise<string> {
  const { status, body } = await live.send<{ cidrBlock: { cidrBlock: string } }>(
    `vpc/vpcs/${vpcId}/cidr-blocks`,
    'POST',
    { ipVersion: 'ipv6' },
  );
  expect(status).toBe(201);
  await expect
    .poll(async () => (await readVpc(vpcId)).ipv6CidrBlocks[0])
    .toMatchObject({ state: 'associated', networkBorderGroup: 'us-east-1' });
  return body.cidrBlock.cidrBlock;
}

describeLive('CIDR blocks against the emulator', () => {
  it('should add a secondary block, refuse to remove it while a subnet uses it, then remove it', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);

    // Act
    const added = await live.send<{ cidrBlock: { associationId: string } }>(
      `vpc/vpcs/${vpcId}/cidr-blocks`,
      'POST',
      { ipVersion: 'ipv4', cidrBlock: SECONDARY_CIDR },
    );
    const { associationId } = added.body.cidrBlock;
    const subnetId = await live.createSubnet(vpcId, '10.74.1.0/24');

    // Assert
    expect(added.status).toBe(201);
    expect((await readVpc(vpcId)).ipv4CidrBlocks).toMatchObject([
      { cidrBlock: VPC_CIDR, isPrimary: true },
      { cidrBlock: SECONDARY_CIDR, isPrimary: false },
    ]);
    const removal = `vpc/vpcs/${vpcId}/cidr-blocks/${associationId}`;
    expect((await live.send(removal, 'DELETE')).status).toBeGreaterThanOrEqual(400);
    await live.send(`vpc/subnets/${subnetId}`, 'DELETE');
    expect((await live.send(removal, 'DELETE')).status).toBe(204);
    expect((await readVpc(vpcId)).ipv4CidrBlocks).toHaveLength(1);
  });

  it('should give subnets IPv6 blocks, change their settings and reserve addresses', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const vpcIpv6 = await addIpv6Block(vpcId);

    // Act
    const { body } = await live.send<CreateSubnetsResult>('vpc/subnets', 'POST', {
      vpcId,
      subnets: [
        { cidrBlock: '10.73.1.0/24', ipv6CidrBlock: nthIpv6Subnet(vpcIpv6, 1) },
        { cidrBlock: '10.73.2.0/24' },
      ],
    });
    const [first = '', second = ''] = body.subnets.map((subnet) => subnet.subnetId);
    const settings = { assignIpv6AddressOnCreation: true, enableDns64: true };
    await live.send(`vpc/subnets/${first}/settings`, 'PATCH', settings);
    const added = await live.send(`vpc/subnets/${second}/ipv6-cidr-blocks`, 'POST', {
      cidrBlock: nthIpv6Subnet(vpcIpv6, 2),
    });

    // Assert
    expect(await readSubnet(first)).toMatchObject({
      ipv6CidrBlock: nthIpv6Subnet(vpcIpv6, 1),
      ...settings,
    });
    expect(added.status).toBe(201);
    const { ipv6CidrBlock, ipv6CidrAssociationId } = await readSubnet(second);
    expect(ipv6CidrBlock).toBe(nthIpv6Subnet(vpcIpv6, 2));

    // Act
    const reservations = `vpc/subnets/${first}/cidr-reservations`;
    await live.send(reservations, 'POST', {
      reservationType: 'prefix',
      cidrBlock: '10.73.1.16/28',
      description: 'pods',
    });
    await live.send(reservations, 'POST', {
      reservationType: 'explicit',
      cidrBlock: nthIpv6Subnet(vpcIpv6, 1).replace('::/64', ':1::/80'),
    });

    // Assert
    const read = async () =>
      (await live.send<{ cidrReservations: CidrReservationSummary[] }>(reservations)).body
        .cidrReservations;
    expect(await read()).toMatchObject([
      { ipVersion: 'ipv4', cidrBlock: '10.73.1.16/28', description: 'pods' },
      { ipVersion: 'ipv6', reservationType: 'explicit' },
    ]);
    const [reservation] = await read();
    const removed = await live.send(`${reservations}/${reservation?.reservationId}`, 'DELETE');
    expect(removed.status).toBe(204);
    expect(await read()).toHaveLength(1);

    // Act and assert: a subnet can give its IPv6 block back
    const removal = `vpc/subnets/${second}/ipv6-cidr-blocks/${ipv6CidrAssociationId}`;
    expect((await live.send(removal, 'DELETE')).status).toBe(204);
    expect((await readSubnet(second)).ipv6CidrBlock).toBeNull();
  });

  it('should create "VPC and more" with IPv6 subnets and an egress-only internet gateway', async () => {
    // Act
    const { status, body } = await live.send<{ workflow: WorkflowResult }>(
      'vpc/vpc-workflows',
      'POST',
      {
        namePrefix: live.name(),
        cidrBlock: WORKFLOW_CIDR,
        availabilityZones: ['us-east-1a'],
        publicSubnetCidrs: ['10.75.0.0/20'],
        privateSubnetCidrs: ['10.75.128.0/20'],
        ipv6: 'amazon',
        egressOnlyInternetGateway: true,
      },
    );
    const vpcId = body.workflow.vpcId ?? '';
    live.onCleanup(() => live.send(`vpc/vpcs/${vpcId}`, 'DELETE'));

    // Assert
    expect(status).toBe(201);
    expect(body.workflow.steps.filter((step) => step.status !== 'complete')).toEqual([]);
    const [vpcBlock] = (await readVpc(vpcId)).ipv6CidrBlocks;
    const { subnets } = (
      await live.send<{ subnets: SubnetSummary[] }>(`vpc/subnets?vpcId=${vpcId}`)
    ).body;
    expect(subnets.map((subnet) => subnet.ipv6CidrBlock).sort()).toEqual([
      nthIpv6Subnet(vpcBlock?.cidrBlock ?? '', 0),
      nthIpv6Subnet(vpcBlock?.cidrBlock ?? '', 1),
    ]);
  });
});
