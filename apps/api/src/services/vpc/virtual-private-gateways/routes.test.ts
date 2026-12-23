import {
  AttachVpnGatewayCommand,
  CreateVpnGatewayCommand,
  DeleteVpnGatewayCommand,
  DescribeVpnConnectionsCommand,
  DescribeVpnGatewaysCommand,
  DetachVpnGatewayCommand,
  EC2Client,
  type VpnGateway,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createVirtualPrivateGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const GATEWAY_ID = 'vgw-0abc';
const VPC_ID = 'vpc-0abc';

function gateway(overrides: Partial<VpnGateway> = {}): VpnGateway {
  return {
    VpnGatewayId: GATEWAY_ID,
    State: 'available',
    Type: 'ipsec.1',
    AmazonSideAsn: 64512,
    VpcAttachments: [],
    ...overrides,
  };
}
const ATTACHED = gateway({
  VpcAttachments: [
    { VpcId: 'vpc-0old', State: 'detached' },
    { VpcId: VPC_ID, State: 'attached' },
  ],
});

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createVirtualPrivateGatewaysRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/virtual-private-gateways', () => {
  it('should show the current attachment and not a released one', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnGatewaysCommand).resolves({
      VpnGateways: [
        ATTACHED,
        gateway({ VpnGatewayId: 'vgw-0d', VpcAttachments: [{ VpcId: VPC_ID, State: 'detached' }] }),
      ],
    });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toMatchObject({
      virtualPrivateGateways: [
        { virtualPrivateGatewayId: GATEWAY_ID, vpcId: VPC_ID, attachmentState: 'attached' },
        { virtualPrivateGatewayId: 'vgw-0d', vpcId: null, attachmentState: 'detached' },
      ],
    });
  });

  it('should create a gateway with a custom ASN', async () => {
    // Arrange
    ec2Mock.on(CreateVpnGatewayCommand).resolves({ VpnGateway: gateway({ State: 'pending' }) });

    // Act
    const response = await call('/', 'POST', { name: 'hub', amazonSideAsn: 64555 });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateVpnGatewayCommand)[0]?.args[0].input).toEqual({
      Type: 'ipsec.1',
      AmazonSideAsn: 64555,
      TagSpecifications: [{ ResourceType: 'vpn-gateway', Tags: [{ Key: 'Name', Value: 'hub' }] }],
    });
  });

  it('should attach a gateway to a VPC', async () => {
    // Arrange
    ec2Mock.on(AttachVpnGatewayCommand).resolves({});
    ec2Mock.on(DescribeVpnGatewaysCommand).resolves({ VpnGateways: [ATTACHED] });

    // Act
    const response = await call(`/${GATEWAY_ID}/attachment`, 'PUT', { vpcId: VPC_ID });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(AttachVpnGatewayCommand)[0]?.args[0].input).toEqual({
      VpnGatewayId: GATEWAY_ID,
      VpcId: VPC_ID,
    });
  });

  it('should detach a gateway from its current VPC', async () => {
    // Arrange
    ec2Mock.on(DetachVpnGatewayCommand).resolves({});
    ec2Mock
      .on(DescribeVpnGatewaysCommand)
      .resolvesOnce({ VpnGateways: [ATTACHED] })
      .resolves({ VpnGateways: [gateway()] });

    // Act
    const response = await call(`/${GATEWAY_ID}/attachment`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DetachVpnGatewayCommand)[0]?.args[0].input).toEqual({
      VpnGatewayId: GATEWAY_ID,
      VpcId: VPC_ID,
    });
  });

  it('should answer 409 when a detached gateway is detached again', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnGatewaysCommand).resolves({ VpnGateways: [gateway()] });

    // Act
    const response = await call(`/${GATEWAY_ID}/attachment`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    expect(ec2Mock.commandCalls(DetachVpnGatewayCommand)).toHaveLength(0);
  });

  it('should keep a gateway that a VPN connection uses', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        { VpnConnectionId: 'vpn-0d', VpnGatewayId: GATEWAY_ID, State: 'deleted' },
        { VpnConnectionId: 'vpn-0a', VpnGatewayId: GATEWAY_ID, State: 'available' },
      ],
    });

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('vpn-0a') as string },
    });
    expect(ec2Mock.commandCalls(DeleteVpnGatewayCommand)).toHaveLength(0);
  });

  it('should delete a gateway whose VPN connections are gone', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [{ VpnConnectionId: 'vpn-0d', VpnGatewayId: GATEWAY_ID, State: 'deleted' }],
    });
    ec2Mock.on(DeleteVpnGatewayCommand).resolves({});

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteVpnGatewayCommand)).toHaveLength(1);
  });
});
