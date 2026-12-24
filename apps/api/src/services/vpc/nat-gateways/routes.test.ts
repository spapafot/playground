import {
  AssignPrivateNatGatewayAddressCommand,
  AssociateNatGatewayAddressCommand,
  CreateNatGatewayCommand,
  DeleteNatGatewayCommand,
  DescribeNatGatewaysCommand,
  DisassociateNatGatewayAddressCommand,
  EC2Client,
  UnassignPrivateNatGatewayAddressCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createNatGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const NAT_ID = 'nat-0aaa';

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createNatGatewaysRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.onAnyCommand().resolves({});
});

describe('GET /api/vpc/nat-gateways', () => {
  it('should map the gateways with their primary address first and keep deleted ones', async () => {
    // Arrange
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({
      NatGateways: [
        {
          NatGatewayId: NAT_ID,
          ConnectivityType: 'public',
          State: 'available',
          VpcId: 'vpc-0aaa',
          SubnetId: 'subnet-0aaa',
          CreateTime: new Date('2026-12-22T10:00:00Z'),
          NatGatewayAddresses: [
            { AllocationId: 'eipalloc-0bbb', PublicIp: '203.0.113.2', IsPrimary: false },
            {
              AllocationId: 'eipalloc-0aaa',
              AssociationId: 'eipassoc-0aaa',
              PublicIp: '203.0.113.1',
              PrivateIp: '10.0.0.5',
              NetworkInterfaceId: 'eni-0aaa',
              IsPrimary: true,
              Status: 'succeeded',
            },
          ],
          Tags: [{ Key: 'Name', Value: 'egress' }],
        },
        {
          NatGatewayId: 'nat-0old',
          State: 'deleted',
          DeleteTime: new Date('2026-12-22T11:00:00Z'),
        },
      ],
    });

    // Act
    const response = await call('/');

    // Assert
    expect(response.status).toBe(200);
    const { natGateways } = response.body as { natGateways: unknown[] };
    expect(natGateways[0]).toMatchObject({
      natGatewayId: NAT_ID,
      name: 'egress',
      connectivityType: 'public',
      createdAt: '2026-12-22T10:00:00.000Z',
      deletedAt: null,
      addresses: [
        { isPrimary: true, publicIp: '203.0.113.1', privateIp: '10.0.0.5', status: 'succeeded' },
        { isPrimary: false, publicIp: '203.0.113.2', privateIp: null },
      ],
    });
    expect(natGateways[1]).toMatchObject({
      state: 'deleted',
      deletedAt: '2026-12-22T11:00:00.000Z',
      addresses: [],
    });
  });

  it('should answer 404 for a gateway the emulator does not list', async () => {
    // Arrange
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({ NatGateways: [] });

    // Act
    const response = await call(`/${NAT_ID}`);

    // Assert
    expect(response).toEqual({
      status: 404,
      body: {
        error: {
          code: 'NatGatewayNotFound',
          message: "The NAT gateway 'nat-0aaa' does not exist",
        },
      },
    });
  });
});

describe('POST /api/vpc/nat-gateways', () => {
  beforeEach(() => {
    ec2Mock
      .on(CreateNatGatewayCommand)
      .resolves({ NatGateway: { NatGatewayId: NAT_ID, State: 'pending' } });
  });

  it('should create a public gateway with its Elastic IPs and tags', async () => {
    // Act
    const response = await call('/', 'POST', {
      name: 'egress',
      subnetId: 'subnet-0aaa',
      allocationId: 'eipalloc-0aaa',
      secondaryAllocationIds: ['eipalloc-0bbb'],
      tags: [{ key: 'team', value: 'web' }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ natGateway: { natGatewayId: NAT_ID, state: 'pending' } });
    expect(ec2Mock.commandCalls(CreateNatGatewayCommand)[0]?.args[0].input).toEqual({
      SubnetId: 'subnet-0aaa',
      ConnectivityType: 'public',
      AllocationId: 'eipalloc-0aaa',
      SecondaryAllocationIds: ['eipalloc-0bbb'],
      PrivateIpAddress: undefined,
      TagSpecifications: [
        {
          ResourceType: 'natgateway',
          Tags: [
            { Key: 'Name', Value: 'egress' },
            { Key: 'team', Value: 'web' },
          ],
        },
      ],
    });
  });

  it('should create a private gateway with a chosen address', async () => {
    // Act
    const response = await call('/', 'POST', {
      subnetId: 'subnet-0aaa',
      connectivityType: 'private',
      privateIpAddress: '10.0.0.9',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateNatGatewayCommand)[0]?.args[0].input).toMatchObject({
      ConnectivityType: 'private',
      PrivateIpAddress: '10.0.0.9',
      SecondaryAllocationIds: undefined,
    });
  });

  it.each([
    ['a public gateway without an Elastic IP', { subnetId: 'subnet-0aaa' }],
    [
      'a private gateway with an Elastic IP',
      { subnetId: 'subnet-0aaa', connectivityType: 'private', allocationId: 'eipalloc-0aaa' },
    ],
    ['no subnet', { allocationId: 'eipalloc-0aaa' }],
    [
      'an address that is not one',
      { subnetId: 'subnet-0aaa', connectivityType: 'private', privateIpAddress: '10.0.0' },
    ],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const response = await call('/', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('secondary addresses', () => {
  it('should associate Elastic IPs with a public gateway', async () => {
    // Act
    const response = await call(`/${NAT_ID}/secondary-addresses`, 'POST', {
      allocationIds: ['eipalloc-0bbb'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(AssociateNatGatewayAddressCommand)[0]?.args[0].input).toEqual({
      NatGatewayId: NAT_ID,
      AllocationIds: ['eipalloc-0bbb'],
    });
  });

  it.each([
    [{ privateIpAddresses: ['10.0.0.8'] }, { PrivateIpAddresses: ['10.0.0.8'] }],
    [{ privateIpAddressCount: 2 }, { PrivateIpAddressCount: 2 }],
  ])('should assign private addresses for %o', async (body, expected) => {
    // Act
    const response = await call(`/${NAT_ID}/secondary-addresses`, 'POST', body);

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(AssignPrivateNatGatewayAddressCommand)[0]?.args[0].input,
    ).toMatchObject({ NatGatewayId: NAT_ID, ...expected });
  });

  it('should remove addresses with the drain duration', async () => {
    // Act
    const publicResponse = await call(`/${NAT_ID}/secondary-addresses/removal`, 'POST', {
      associationIds: ['eipassoc-0bbb'],
      maxDrainDurationSeconds: 5,
    });
    const privateResponse = await call(`/${NAT_ID}/secondary-addresses/removal`, 'POST', {
      privateIpAddresses: ['10.0.0.8'],
    });

    // Assert
    expect([publicResponse.status, privateResponse.status]).toEqual([204, 204]);
    expect(ec2Mock.commandCalls(DisassociateNatGatewayAddressCommand)[0]?.args[0].input).toEqual({
      NatGatewayId: NAT_ID,
      AssociationIds: ['eipassoc-0bbb'],
      MaxDrainDurationSeconds: 5,
    });
    expect(
      ec2Mock.commandCalls(UnassignPrivateNatGatewayAddressCommand)[0]?.args[0].input,
    ).toMatchObject({ NatGatewayId: NAT_ID, PrivateIpAddresses: ['10.0.0.8'] });
  });

  it.each([
    ['both kinds of address', { allocationIds: ['eipalloc-0a'], privateIpAddresses: ['10.0.0.8'] }],
    ['an empty list', { allocationIds: [] }],
    ['too many addresses', { privateIpAddressCount: 8 }],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const response = await call(`/${NAT_ID}/secondary-addresses`, 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('DELETE /api/vpc/nat-gateways/:natGatewayId', () => {
  it('should delete the gateway', async () => {
    // Act
    const response = await call(`/${NAT_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteNatGatewayCommand)[0]?.args[0].input).toEqual({
      NatGatewayId: NAT_ID,
    });
  });
});
