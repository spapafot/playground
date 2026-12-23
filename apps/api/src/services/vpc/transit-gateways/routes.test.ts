import {
  CreateTransitGatewayCommand,
  DeleteTransitGatewayCommand,
  DescribeTransitGatewaysCommand,
  DescribeVpnConnectionsCommand,
  EC2Client,
  ModifyTransitGatewayCommand,
  type TransitGateway,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createTransitGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const GATEWAY_ID = 'tgw-0abc';
const TABLE_ID = 'tgw-rtb-0abc';
const GATEWAY: TransitGateway = {
  TransitGatewayId: GATEWAY_ID,
  State: 'available',
  Description: 'hub',
  Options: {
    AmazonSideAsn: 64512,
    DnsSupport: 'enable',
    VpnEcmpSupport: 'enable',
    SecurityGroupReferencingSupport: 'disable',
    DefaultRouteTableAssociation: 'enable',
    AssociationDefaultRouteTableId: TABLE_ID,
    DefaultRouteTablePropagation: 'disable',
    TransitGatewayCidrBlocks: ['10.99.0.0/24', '10.98.0.0/24'],
    EncryptionSupport: { EncryptionState: 'disabled' },
  },
};
const OPTIONS = {
  dnsSupport: true,
  vpnEcmpSupport: false,
  securityGroupReferencing: true,
  defaultRouteTableAssociation: true,
  defaultRouteTablePropagation: false,
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createTransitGatewaysRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/transit-gateways', () => {
  it('should read the options as booleans', async () => {
    // Arrange
    ec2Mock.on(DescribeTransitGatewaysCommand).resolves({ TransitGateways: [GATEWAY] });

    // Act
    const response = await call(`/${GATEWAY_ID}`);

    // Assert
    expect(response.body).toMatchObject({
      transitGateway: {
        transitGatewayId: GATEWAY_ID,
        dnsSupport: true,
        securityGroupReferencing: false,
        defaultRouteTableAssociation: true,
        associationDefaultRouteTableId: TABLE_ID,
        defaultRouteTablePropagation: false,
        propagationDefaultRouteTableId: null,
        encryptionState: 'disabled',
      },
    });
  });

  it('should answer 404 for a transit gateway that does not exist', async () => {
    // Arrange
    ec2Mock.on(DescribeTransitGatewaysCommand).resolves({ TransitGateways: [] });

    // Act
    const response = await call('/tgw-0bad');

    // Assert
    expect(response.status).toBe(404);
  });

  it('should create a transit gateway without the values that were left out', async () => {
    // Arrange
    ec2Mock.on(CreateTransitGatewayCommand).resolves({ TransitGateway: GATEWAY });

    // Act
    const response = await call('/', 'POST', { ...OPTIONS, cidrBlocks: [], name: 'hub' });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateTransitGatewayCommand)[0]?.args[0].input).toEqual({
      Description: undefined,
      Options: {
        AmazonSideAsn: undefined,
        DnsSupport: 'enable',
        VpnEcmpSupport: 'disable',
        SecurityGroupReferencingSupport: 'enable',
        DefaultRouteTableAssociation: 'enable',
        DefaultRouteTablePropagation: 'disable',
        TransitGatewayCidrBlocks: undefined,
      },
      TagSpecifications: [
        { ResourceType: 'transit-gateway', Tags: [{ Key: 'Name', Value: 'hub' }] },
      ],
    });
  });

  it('should send only the CIDR blocks and the encryption that changed', async () => {
    // Arrange
    ec2Mock.on(DescribeTransitGatewaysCommand).resolves({ TransitGateways: [GATEWAY] });
    ec2Mock.on(ModifyTransitGatewayCommand).resolves({});
    const input = {
      ...OPTIONS,
      description: '',
      amazonSideAsn: 64555,
      associationDefaultRouteTableId: TABLE_ID,
      cidrBlocks: { add: ['10.97.0.0/24'], remove: ['10.98.0.0/24'] },
    };

    // Act
    const unchanged = await call(`/${GATEWAY_ID}`, 'PATCH', { ...input, encryptionSupport: false });
    const encrypted = await call(`/${GATEWAY_ID}`, 'PATCH', { ...input, encryptionSupport: true });

    // Assert
    expect([unchanged.status, encrypted.status]).toEqual([204, 204]);
    const [first, second] = ec2Mock
      .commandCalls(ModifyTransitGatewayCommand)
      .map(({ args }) => args[0].input);
    expect(first).toMatchObject({
      Description: '',
      Options: {
        AmazonSideAsn: 64555,
        AssociationDefaultRouteTableId: TABLE_ID,
        AddTransitGatewayCidrBlocks: ['10.97.0.0/24'],
        RemoveTransitGatewayCidrBlocks: ['10.98.0.0/24'],
      },
    });
    expect(first?.Options?.EncryptionSupport).toBeUndefined();
    expect(second?.Options?.EncryptionSupport).toBe('enable');
  });

  it('should send only the settings it gets, so the ASN of a gateway in use stays out', async () => {
    // Arrange
    ec2Mock.on(DescribeTransitGatewaysCommand).resolves({ TransitGateways: [GATEWAY] });
    ec2Mock.on(ModifyTransitGatewayCommand).resolves({});

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'PATCH', { dnsSupport: false });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyTransitGatewayCommand)[0]?.args[0].input).toEqual({
      TransitGatewayId: GATEWAY_ID,
      Options: { DnsSupport: 'disable' },
    });
  });

  it('should keep a transit gateway that a VPN connection uses', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        { VpnConnectionId: 'vpn-0d', TransitGatewayId: GATEWAY_ID, State: 'deleted' },
        { VpnConnectionId: 'vpn-0a', TransitGatewayId: GATEWAY_ID, State: 'available' },
      ],
    });

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('vpn-0a') as string },
    });
    expect(ec2Mock.commandCalls(DeleteTransitGatewayCommand)).toHaveLength(0);
  });

  it('should delete a transit gateway without a VPN connection', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        { VpnConnectionId: 'vpn-0a', TransitGatewayId: 'tgw-0def', State: 'available' },
      ],
    });
    ec2Mock.on(DeleteTransitGatewayCommand).resolves({});

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
  });
});
