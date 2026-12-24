import {
  AcceptVpcPeeringConnectionCommand,
  CreateRouteCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteRouteCommand,
  DeleteVpcPeeringConnectionCommand,
  DescribeRouteTablesCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpcsCommand,
  EC2Client,
  ModifyVpcPeeringConnectionOptionsCommand,
  type VpcPeeringConnection,
  type VpcPeeringConnectionStateReasonCode,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createPeeringConnectionsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const PEERING_ID = 'pcx-0abc';
const REQUESTER_ID = 'vpc-0a';
const ACCEPTER_ID = 'vpc-0b';

function connection(code: VpcPeeringConnectionStateReasonCode): VpcPeeringConnection {
  return {
    VpcPeeringConnectionId: PEERING_ID,
    Status: { Code: code, Message: `Status ${code}` },
    RequesterVpcInfo: {
      VpcId: REQUESTER_ID,
      OwnerId: '000000000000',
      Region: 'us-east-1',
      CidrBlock: '10.0.0.0/16',
      CidrBlockSet: [{ CidrBlock: '10.0.0.0/16' }, { CidrBlock: '10.9.0.0/16' }],
      PeeringOptions: { AllowDnsResolutionFromRemoteVpc: true },
    },
    AccepterVpcInfo: { VpcId: ACCEPTER_ID, OwnerId: '000000000000', Region: 'us-east-1' },
    ExpirationTime: new Date('2026-12-29T10:00:00Z'),
  };
}

function vpc(vpcId: string, ...cidrBlocks: string[]) {
  return {
    VpcId: vpcId,
    CidrBlockAssociationSet: cidrBlocks.map((cidrBlock) => ({
      CidrBlock: cidrBlock,
      CidrBlockState: { State: 'associated' as const },
    })),
  };
}

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createPeeringConnectionsRoutes(createTestContext()), path, method, body);
}

function mockStatuses(...codes: VpcPeeringConnectionStateReasonCode[]): void {
  const describeCall = ec2Mock.on(DescribeVpcPeeringConnectionsCommand);
  for (const code of codes) {
    describeCall.resolvesOnce({ VpcPeeringConnections: [connection(code)] });
  }
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/peering-connections', () => {
  it('should show both VPCs with their blocks and DNS setting', async () => {
    // Arrange
    mockStatuses('pending-acceptance');

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toEqual({
      peeringConnections: [
        {
          peeringConnectionId: PEERING_ID,
          name: null,
          status: 'pending-acceptance',
          statusMessage: 'Status pending-acceptance',
          requester: {
            vpcId: REQUESTER_ID,
            ownerId: '000000000000',
            region: 'us-east-1',
            cidrBlocks: ['10.0.0.0/16', '10.9.0.0/16'],
            ipv6CidrBlocks: [],
            allowsRemoteDnsResolution: true,
          },
          accepter: {
            vpcId: ACCEPTER_ID,
            ownerId: '000000000000',
            region: 'us-east-1',
            cidrBlocks: [],
            ipv6CidrBlocks: [],
            allowsRemoteDnsResolution: false,
          },
          expiresAt: '2026-12-29T10:00:00.000Z',
          tags: [],
        },
      ],
    });
  });
});

describe('POST /api/vpc/peering-connections', () => {
  const INPUT = { name: 'app-to-data', requesterVpcId: REQUESTER_ID, accepterVpcId: ACCEPTER_ID };

  it('should wait until the emulator has checked the request', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [vpc(REQUESTER_ID, '10.0.0.0/16'), vpc(ACCEPTER_ID, '10.1.0.0/16')],
    });
    ec2Mock
      .on(CreateVpcPeeringConnectionCommand)
      .resolves({ VpcPeeringConnection: connection('initiating-request') });
    mockStatuses('initiating-request', 'pending-acceptance');

    // Act
    const response = await call('/', 'POST', INPUT);

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ peeringConnection: { status: 'pending-acceptance' } });
    expect(ec2Mock.commandCalls(CreateVpcPeeringConnectionCommand)[0]?.args[0].input).toMatchObject(
      { VpcId: REQUESTER_ID, PeerVpcId: ACCEPTER_ID },
    );
  });

  it('should refuse overlapping blocks before it creates anything', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [vpc(REQUESTER_ID, '10.0.0.0/16', '10.8.0.0/16'), vpc(ACCEPTER_ID, '10.8.4.0/24')],
    });

    // Act
    const response = await call('/', 'POST', INPUT);

    // Assert
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('10.8.0.0/16 and 10.8.4.0/24') as string },
    });
    expect(ec2Mock.commandCalls(CreateVpcPeeringConnectionCommand)).toHaveLength(0);
  });

  it('should refuse to peer a VPC with itself', async () => {
    // Act
    const response = await call('/', 'POST', { ...INPUT, accepterVpcId: REQUESTER_ID });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { message: 'Choose two different VPCs.' } },
    });
  });

  it('should answer 400 with the reason when the request fails afterwards', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc(REQUESTER_ID), vpc(ACCEPTER_ID)] });
    ec2Mock
      .on(CreateVpcPeeringConnectionCommand)
      .resolves({ VpcPeeringConnection: connection('initiating-request') });
    mockStatuses('failed');

    // Act
    const response = await call('/', 'POST', INPUT);

    // Assert
    expect(response).toMatchObject({ status: 400, body: { error: { message: 'Status failed' } } });
  });
});

describe('a peering connection', () => {
  it('should be active once an accept is answered', async () => {
    // Arrange
    ec2Mock.on(AcceptVpcPeeringConnectionCommand).resolves({});
    mockStatuses('provisioning', 'active');

    // Act
    const response = await call(`/${PEERING_ID}/accept`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DescribeVpcPeeringConnectionsCommand)).toHaveLength(2);
  });

  it('should send the DNS setting of each side', async () => {
    // Arrange
    mockStatuses('active');
    ec2Mock.on(ModifyVpcPeeringConnectionOptionsCommand).resolves({});

    // Act
    await call(`/${PEERING_ID}/dns-settings`, 'PATCH', { requester: true, accepter: false });

    // Assert
    expect(
      ec2Mock.commandCalls(ModifyVpcPeeringConnectionOptionsCommand)[0]?.args[0].input,
    ).toEqual({
      VpcPeeringConnectionId: PEERING_ID,
      RequesterPeeringConnectionOptions: { AllowDnsResolutionFromRemoteVpc: true },
      AccepterPeeringConnectionOptions: { AllowDnsResolutionFromRemoteVpc: false },
    });
  });

  it.each(['deleted', 'rejected', 'pending-acceptance'] as const)(
    'should refuse the DNS settings of a %s connection, which the emulator takes',
    async (status) => {
      // Arrange
      mockStatuses(status);

      // Act
      const response = await call(`/${PEERING_ID}/dns-settings`, 'PATCH', { requester: true });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: {
          error: {
            message: `The DNS settings of peering connection ${PEERING_ID} can only change while it is active. Its status is "${status}".`,
          },
        },
      });
      expect(ec2Mock.commandCalls(ModifyVpcPeeringConnectionOptionsCommand)).toHaveLength(0);
    },
  );

  it('should leave out the side that did not change', async () => {
    // Arrange
    mockStatuses('active');
    ec2Mock.on(ModifyVpcPeeringConnectionOptionsCommand).resolves({});

    // Act
    await call(`/${PEERING_ID}/dns-settings`, 'PATCH', { accepter: true });

    // Assert
    expect(
      ec2Mock.commandCalls(ModifyVpcPeeringConnectionOptionsCommand)[0]?.args[0].input,
    ).toEqual({
      VpcPeeringConnectionId: PEERING_ID,
      AccepterPeeringConnectionOptions: { AllowDnsResolutionFromRemoteVpc: true },
    });
  });

  it('should delete only its own routes, and only when asked', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcPeeringConnectionsCommand)
      .resolves({ VpcPeeringConnections: [connection('active')] });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({
      RouteTables: [
        {
          RouteTableId: 'rtb-0a',
          Routes: [
            { DestinationCidrBlock: '10.0.0.0/16', GatewayId: 'local' },
            { DestinationCidrBlock: '10.1.0.0/16', VpcPeeringConnectionId: PEERING_ID },
          ],
        },
        { RouteTableId: 'rtb-0other', Routes: [{ DestinationCidrBlock: '10.1.0.0/16' }] },
      ],
    });
    ec2Mock.on(DeleteVpcPeeringConnectionCommand).resolves({ Return: true });
    ec2Mock.on(DeleteRouteCommand).resolves({});

    // Act
    await call(`/${PEERING_ID}`, 'DELETE');
    const callsWithoutRoutes = ec2Mock.commandCalls(DeleteRouteCommand).length;
    const response = await call(`/${PEERING_ID}?deleteRoutes=true`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(callsWithoutRoutes).toBe(0);
    expect(ec2Mock.commandCalls(DeleteRouteCommand).map((entry) => entry.args[0].input)).toEqual([
      { RouteTableId: 'rtb-0a', DestinationCidrBlock: '10.1.0.0/16' },
    ]);
  });

  it('should put the routes back when the connection cannot be deleted', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcPeeringConnectionsCommand)
      .resolves({ VpcPeeringConnections: [connection('active')] });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({
      RouteTables: [
        {
          RouteTableId: 'rtb-0a',
          Routes: [{ DestinationCidrBlock: '10.1.0.0/16', VpcPeeringConnectionId: PEERING_ID }],
        },
      ],
    });
    ec2Mock.on(DeleteRouteCommand).resolves({});
    ec2Mock.on(CreateRouteCommand).resolves({});
    ec2Mock.on(DeleteVpcPeeringConnectionCommand).rejects(new Error('Not now'));

    // Act
    const response = await call(`/${PEERING_ID}?deleteRoutes=true`, 'DELETE');

    // Assert
    expect(response.status).toBe(500);
    expect(ec2Mock.commandCalls(CreateRouteCommand)[0]?.args[0].input).toEqual({
      RouteTableId: 'rtb-0a',
      DestinationCidrBlock: '10.1.0.0/16',
      VpcPeeringConnectionId: PEERING_ID,
    });
  });
});
