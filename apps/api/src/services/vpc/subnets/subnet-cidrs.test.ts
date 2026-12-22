import {
  AssociateSubnetCidrBlockCommand,
  CreateSubnetCidrReservationCommand,
  CreateSubnetCommand,
  DeleteSubnetCidrReservationCommand,
  DescribeSubnetsCommand,
  DisassociateSubnetCidrBlockCommand,
  EC2Client,
  GetSubnetCidrReservationsCommand,
  ModifySubnetAttributeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createSubnetsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0a';
const SUBNET_ID = 'subnet-0a';
const ASSOCIATION_ID = 'subnet-cidr-assoc-01';
const IPV6_CIDR = '2600:1f00:4:f01::/64';
const IPV6_PATH = `/${SUBNET_ID}/ipv6-cidr-blocks`;
const RESERVATIONS_PATH = `/${SUBNET_ID}/cidr-reservations`;

const routes = createSubnetsRoutes(createTestContext());

function mockSubnetWithIpv6(state: 'associated' | 'disassociated'): void {
  ec2Mock.on(DescribeSubnetsCommand).resolves({
    Subnets: [
      {
        SubnetId: SUBNET_ID,
        Ipv6CidrBlockAssociationSet: [
          {
            AssociationId: ASSOCIATION_ID,
            Ipv6CidrBlock: IPV6_CIDR,
            Ipv6CidrBlockState: { State: state },
          },
        ],
      },
    ],
  });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('IPv6 blocks of a subnet', () => {
  it('should create a subnet with an IPv6 block', async () => {
    // Arrange
    ec2Mock.on(CreateSubnetCommand).resolves({ Subnet: { SubnetId: SUBNET_ID } });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      vpcId: VPC_ID,
      subnets: [{ cidrBlock: '10.0.1.0/24', ipv6CidrBlock: IPV6_CIDR }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateSubnetCommand)[0]?.args[0].input).toMatchObject({
      CidrBlock: '10.0.1.0/24',
      Ipv6CidrBlock: IPV6_CIDR,
    });
  });

  it('should add a block and answer its association', async () => {
    // Arrange
    ec2Mock.on(AssociateSubnetCidrBlockCommand).resolves({
      Ipv6CidrBlockAssociation: { AssociationId: ASSOCIATION_ID, Ipv6CidrBlock: IPV6_CIDR },
    });

    // Act
    const response = await callRoutes(routes, IPV6_PATH, 'POST', { cidrBlock: IPV6_CIDR });

    // Assert
    expect(response).toEqual({
      status: 201,
      body: { ipv6CidrBlock: { associationId: ASSOCIATION_ID, cidrBlock: IPV6_CIDR } },
    });
  });

  it('should refuse a block that is not a /64', async () => {
    // Act
    const response = await callRoutes(routes, IPV6_PATH, 'POST', {
      cidrBlock: '2600:1f00:4:f00::/60',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should remove the block the subnet has', async () => {
    // Arrange
    mockSubnetWithIpv6('associated');
    ec2Mock.on(DisassociateSubnetCidrBlockCommand).resolves({});

    // Act
    const response = await callRoutes(routes, `${IPV6_PATH}/${ASSOCIATION_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DisassociateSubnetCidrBlockCommand)[0]?.args[0].input).toEqual({
      AssociationId: ASSOCIATION_ID,
    });
  });

  it('should answer 404 for a block that is already removed', async () => {
    // Arrange
    mockSubnetWithIpv6('disassociated');

    // Act
    const response = await callRoutes(routes, `${IPV6_PATH}/${ASSOCIATION_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(DisassociateSubnetCidrBlockCommand)).toHaveLength(0);
  });

  it('should send the IPv6 settings one attribute at a time', async () => {
    // Arrange
    mockSubnetWithIpv6('associated');
    ec2Mock.on(ModifySubnetAttributeCommand).resolves({});

    // Act
    const response = await callRoutes(routes, `/${SUBNET_ID}/settings`, 'PATCH', {
      assignIpv6AddressOnCreation: true,
      enableDns64: false,
      enableResourceNameDnsAAAARecord: true,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(ModifySubnetAttributeCommand).map((call) => call.args[0].input),
    ).toEqual([
      { SubnetId: SUBNET_ID, AssignIpv6AddressOnCreation: { Value: true } },
      { SubnetId: SUBNET_ID, EnableDns64: { Value: false } },
      { SubnetId: SUBNET_ID, EnableResourceNameDnsAAAARecordOnLaunch: { Value: true } },
    ]);
  });
});

describe('CIDR reservations of a subnet', () => {
  it('should list the reservations of every page, IPv4 first', async () => {
    // Arrange
    const reservation = (id: string, cidr: string) => ({
      SubnetCidrReservationId: id,
      SubnetId: SUBNET_ID,
      Cidr: cidr,
      ReservationType: 'prefix' as const,
    });
    ec2Mock
      .on(GetSubnetCidrReservationsCommand)
      .resolvesOnce({
        SubnetIpv4CidrReservations: [reservation('scr-01', '10.0.1.16/28')],
        SubnetIpv6CidrReservations: [reservation('scr-06', '2600:1f00:4:f01:1::/80')],
        NextToken: 'next',
      })
      .resolves({ SubnetIpv4CidrReservations: [reservation('scr-02', '10.0.1.32/28')] });

    // Act
    const response = await callRoutes(routes, RESERVATIONS_PATH);

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      cidrReservations: [
        { reservationId: 'scr-01', ipVersion: 'ipv4', description: null },
        { reservationId: 'scr-02', ipVersion: 'ipv4' },
        { reservationId: 'scr-06', ipVersion: 'ipv6', cidrBlock: '2600:1f00:4:f01:1::/80' },
      ],
    });
  });

  it('should create a reservation and leave out an empty description', async () => {
    // Arrange
    ec2Mock.on(CreateSubnetCidrReservationCommand).resolves({
      SubnetCidrReservation: { SubnetCidrReservationId: 'scr-01', Cidr: '10.0.1.16/28' },
    });

    // Act
    const response = await callRoutes(routes, RESERVATIONS_PATH, 'POST', {
      reservationType: 'explicit',
      cidrBlock: '10.0.1.16/28',
      description: ' ',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateSubnetCidrReservationCommand)[0]?.args[0].input).toEqual({
      SubnetId: SUBNET_ID,
      ReservationType: 'explicit',
      Cidr: '10.0.1.16/28',
      Description: undefined,
    });
  });

  it.each([
    ['an unknown type', { reservationType: 'other', cidrBlock: '10.0.1.16/28' }],
    ['an address without a size', { reservationType: 'prefix', cidrBlock: '10.0.1.16' }],
  ])('should refuse %s', async (_case, body) => {
    // Act
    const response = await callRoutes(routes, RESERVATIONS_PATH, 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should delete only a reservation of this subnet', async () => {
    // Arrange
    ec2Mock.on(GetSubnetCidrReservationsCommand).resolves({
      SubnetIpv4CidrReservations: [{ SubnetCidrReservationId: 'scr-01', Cidr: '10.0.1.16/28' }],
    });
    ec2Mock.on(DeleteSubnetCidrReservationCommand).resolves({});

    // Act
    const deleted = await callRoutes(routes, `${RESERVATIONS_PATH}/scr-01`, 'DELETE');
    const missing = await callRoutes(routes, `${RESERVATIONS_PATH}/scr-0ff`, 'DELETE');

    // Assert
    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
    expect(ec2Mock.commandCalls(DeleteSubnetCidrReservationCommand)).toHaveLength(1);
  });
});
