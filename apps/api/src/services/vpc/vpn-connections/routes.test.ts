import {
  CreateCustomerGatewayCommand,
  CreateVpnConnectionCommand,
  CreateVpnConnectionRouteCommand,
  DeleteCustomerGatewayCommand,
  DeleteVpnConnectionCommand,
  DeleteVpnConnectionRouteCommand,
  DescribeCustomerGatewaysCommand,
  DescribeVpnConnectionsCommand,
  EC2Client,
  ModifyVpnConnectionOptionsCommand,
  ModifyVpnTunnelCertificateCommand,
  ModifyVpnTunnelOptionsCommand,
  type VpnConnection,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createVpnConnectionsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const CONNECTION_ID = 'vpn-0abc';
const CUSTOMER_GATEWAY_ID = 'cgw-0abc';
const VIRTUAL_GATEWAY_ID = 'vgw-0abc';
const TUNNEL_ADDRESS = '203.0.113.1';
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:/vpn/tunnels';
const PRE_SHARED_KEY = 'example_key_1';

function connection(overrides: Partial<VpnConnection> = {}): VpnConnection {
  return {
    VpnConnectionId: CONNECTION_ID,
    State: 'available',
    Type: 'ipsec.1',
    Category: 'VPN',
    CustomerGatewayId: CUSTOMER_GATEWAY_ID,
    VpnGatewayId: VIRTUAL_GATEWAY_ID,
    CustomerGatewayConfiguration: '<vpn_connection/>',
    Options: {
      StaticRoutesOnly: true,
      TunnelInsideIpVersion: 'ipv4',
      LocalIpv4NetworkCidr: '0.0.0.0/0',
      RemoteIpv4NetworkCidr: '10.0.0.0/16',
      TunnelOptions: [
        {
          OutsideIpAddress: TUNNEL_ADDRESS,
          TunnelInsideCidr: '169.254.10.0/30',
          PreSharedKey: PRE_SHARED_KEY,
          IkeVersions: [{ Value: 'ikev2' }],
          StartupAction: 'add',
        },
      ],
    },
    Routes: [
      { DestinationCidrBlock: '192.168.0.0/24', State: 'available' },
      { DestinationCidrBlock: '192.168.9.0/24', State: 'deleted' },
    ],
    VgwTelemetry: [
      { OutsideIpAddress: TUNNEL_ADDRESS, Status: 'DOWN', StatusMessage: 'IPSEC IS DOWN' },
    ],
    ...overrides,
  };
}

const CREATE_INPUT = {
  target: { virtualPrivateGatewayId: VIRTUAL_GATEWAY_ID },
  customerGateway: { id: CUSTOMER_GATEWAY_ID },
  staticRoutesOnly: true,
  staticRoutes: ['192.168.0.0/24'],
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createVpnConnectionsRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({
    CustomerGateways: [
      { CustomerGatewayId: CUSTOMER_GATEWAY_ID, IpAddress: '198.51.100.7', State: 'available' },
    ],
  });
  ec2Mock.on(DescribeVpnConnectionsCommand).resolves({ VpnConnections: [connection()] });
});

describe('/api/vpc/vpn-connections', () => {
  it('should list connections with the customer address and without the pre-shared keys', async () => {
    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toMatchObject({
      vpnConnections: [
        {
          vpnConnectionId: CONNECTION_ID,
          customerGatewayAddress: '198.51.100.7',
          virtualPrivateGatewayId: VIRTUAL_GATEWAY_ID,
          transitGatewayId: null,
          staticRoutesOnly: true,
        },
      ],
    });
    expect(JSON.stringify(response.body)).not.toContain(PRE_SHARED_KEY);
  });

  it('should describe the tunnels with their status and leave out deleted routes', async () => {
    // Act
    const response = await call(`/${CONNECTION_ID}`);

    // Assert
    expect(response.body).toMatchObject({
      vpnConnection: {
        remoteNetworkCidr: '10.0.0.0/16',
        tunnels: [
          {
            outsideIpAddress: TUNNEL_ADDRESS,
            status: 'DOWN',
            statusMessage: 'IPSEC IS DOWN',
            settings: {
              insideCidr: '169.254.10.0/30',
              preSharedKey: PRE_SHARED_KEY,
              ikeVersions: ['ikev2'],
              startupAction: 'add',
            },
          },
        ],
        staticRoutes: [{ destinationCidrBlock: '192.168.0.0/24', state: 'available' }],
      },
    });
  });

  it('should describe a log that is off as null, also when EC2 kept its log group', async () => {
    // Arrange
    const [tunnel] = connection().Options?.TunnelOptions ?? [];
    const logs = {
      LogEnabled: true,
      LogGroupArn: LOG_GROUP_ARN,
      BgpLogEnabled: false,
      BgpLogGroupArn: LOG_GROUP_ARN,
    };
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        connection({
          Options: { TunnelOptions: [{ ...tunnel, LogOptions: { CloudWatchLogOptions: logs } }] },
        }),
      ],
    });

    // Act
    const response = await call(`/${CONNECTION_ID}`);

    // Assert
    const { vpnConnection } = response.body as {
      vpnConnection: { tunnels: Array<{ settings: unknown }> };
    };
    expect(vpnConnection.tunnels[0]?.settings).toMatchObject({
      activityLog: { logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' },
      bgpLog: null,
    });
  });

  it('should answer 404 for a missing connection', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({ VpnConnections: [] });

    // Act
    const responses = await Promise.all([
      call(`/${CONNECTION_ID}`),
      call(`/${CONNECTION_ID}`, 'DELETE'),
    ]);

    // Assert
    expect(responses.map(({ status }) => status)).toEqual([404, 404]);
    expect(ec2Mock.commandCalls(DeleteVpnConnectionCommand)).toHaveLength(0);
  });

  it('should answer the configuration file, and refuse when the connection has none', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpnConnectionsCommand)
      .resolvesOnce({ VpnConnections: [connection()] })
      .resolves({
        VpnConnections: [connection({ CustomerGatewayConfiguration: undefined, State: 'deleted' })],
      });

    // Act
    const found = await call(`/${CONNECTION_ID}/configuration`);
    const missing = await call(`/${CONNECTION_ID}/configuration`);

    // Assert
    expect(found.body).toEqual({ configuration: '<vpn_connection/>' });
    expect(missing.status).toBe(409);
  });
});

describe('POST /api/vpc/vpn-connections', () => {
  it('should create the connection with its tunnel options and static routes', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpnConnectionsCommand)
      .resolvesOnce({ VpnConnections: [connection({ State: 'deleted' })] })
      .resolves({ VpnConnections: [connection()] });
    ec2Mock.on(CreateVpnConnectionCommand).resolves({ VpnConnection: connection() });
    ec2Mock.on(CreateVpnConnectionRouteCommand).resolves({});

    // Act
    const response = await call('/', 'POST', {
      ...CREATE_INPUT,
      name: 'office',
      tunnels: [{ insideCidr: '169.254.10.0/30', phase1DhGroupNumbers: [14, 20] }, {}],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateVpnConnectionCommand)[0]?.args[0].input).toMatchObject({
      Type: 'ipsec.1',
      CustomerGatewayId: CUSTOMER_GATEWAY_ID,
      VpnGatewayId: VIRTUAL_GATEWAY_ID,
      Options: {
        StaticRoutesOnly: true,
        TunnelInsideIpVersion: 'ipv4',
        TunnelOptions: [
          {
            TunnelInsideCidr: '169.254.10.0/30',
            Phase1DHGroupNumbers: [{ Value: 14 }, { Value: 20 }],
          },
          {},
        ],
      },
      TagSpecifications: [
        { ResourceType: 'vpn-connection', Tags: [{ Key: 'Name', Value: 'office' }] },
      ],
    });
    expect(ec2Mock.commandCalls(CreateVpnConnectionRouteCommand)[0]?.args[0].input).toEqual({
      VpnConnectionId: CONNECTION_ID,
      DestinationCidrBlock: '192.168.0.0/24',
    });
  });

  it('should refuse a second connection between the same gateways', async () => {
    // Act
    const response = await call('/', 'POST', CREATE_INPUT);

    // Assert
    expect(response.status).toBe(409);
    expect(JSON.stringify(response.body)).toContain(CONNECTION_ID);
    expect(ec2Mock.commandCalls(CreateVpnConnectionCommand)).toHaveLength(0);
  });

  it('should send the outside address type and the bandwidth for a transit gateway', async () => {
    // Arrange
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({
      CustomerGateways: [
        { CustomerGatewayId: CUSTOMER_GATEWAY_ID, IpAddress: '2001:db8::7', State: 'available' },
      ],
    });
    ec2Mock.on(CreateVpnConnectionCommand).resolves({ VpnConnection: connection() });

    // Act
    const response = await call('/', 'POST', {
      target: { transitGatewayId: 'tgw-0abc' },
      customerGateway: { id: CUSTOMER_GATEWAY_ID },
      staticRoutesOnly: false,
      outsideIpAddressType: 'Ipv6',
      tunnelBandwidth: 'large',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateVpnConnectionCommand)[0]?.args[0].input).toMatchObject({
      TransitGatewayId: 'tgw-0abc',
      Options: { OutsideIpAddressType: 'Ipv6', TunnelBandwidth: 'large' },
    });
  });

  it.each([
    ['large bandwidth on a virtual private gateway', { tunnelBandwidth: 'large' }],
    ['IPv6 outside for an IPv4 customer gateway', { outsideIpAddressType: 'Ipv6' }],
    [
      'IPv4 outside for a new IPv6 customer gateway',
      {
        target: { transitGatewayId: 'tgw-0abc' },
        customerGateway: { ipAddress: '2001:db8::7', bgpAsn: 65010 },
      },
    ],
    [
      'an IPv6 customer gateway on a virtual private gateway',
      {
        customerGateway: { ipAddress: '2001:db8::7', bgpAsn: 65010 },
        outsideIpAddressType: 'Ipv6',
      },
    ],
  ])('should refuse %s and create nothing', async (_case, changes) => {
    // Act
    const response = await call('/', 'POST', { ...CREATE_INPUT, ...changes });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateVpnConnectionCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(CreateCustomerGatewayCommand)).toHaveLength(0);
  });

  it('should delete a new customer gateway when the connection fails', async () => {
    // Arrange
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({ CustomerGateways: [] });
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({ VpnConnections: [] });
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({
      CustomerGateway: { CustomerGatewayId: 'cgw-0new', State: 'available' },
    });
    ec2Mock.on(CreateVpnConnectionCommand).rejects(new Error('boom'));
    ec2Mock.on(DeleteCustomerGatewayCommand).resolves({});

    // Act
    const response = await call('/', 'POST', {
      ...CREATE_INPUT,
      customerGateway: { ipAddress: '198.51.100.8', bgpAsn: 65010 },
    });

    // Assert
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(ec2Mock.commandCalls(DeleteCustomerGatewayCommand)[0]?.args[0].input).toEqual({
      CustomerGatewayId: 'cgw-0new',
    });
  });

  it('should refuse the settings of an existing customer gateway and delete nothing', async () => {
    // Arrange
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({
      CustomerGateways: [
        {
          CustomerGatewayId: CUSTOMER_GATEWAY_ID,
          IpAddress: '198.51.100.7',
          BgpAsn: '65000',
          Type: 'ipsec.1',
          State: 'available',
        },
      ],
    });
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({
      CustomerGateway: { CustomerGatewayId: CUSTOMER_GATEWAY_ID },
    });

    // Act
    const response = await call('/', 'POST', {
      ...CREATE_INPUT,
      customerGateway: { ipAddress: '198.51.100.7', bgpAsn: 65000 },
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CustomerGatewayAlreadyExists' } },
    });
    expect(ec2Mock.commandCalls(CreateVpnConnectionCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(DeleteCustomerGatewayCommand)).toHaveLength(0);
  });

  it('should keep a new customer gateway when only reading the new connection fails', async () => {
    // Arrange
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({
      CustomerGateway: { CustomerGatewayId: 'cgw-0new' },
    });
    ec2Mock
      .on(CreateVpnConnectionCommand)
      .resolves({ VpnConnection: { VpnConnectionId: CONNECTION_ID } });
    ec2Mock.on(DescribeVpnConnectionsCommand).rejects(new Error('timeout'));

    // Act
    const response = await call('/', 'POST', {
      ...CREATE_INPUT,
      customerGateway: { ipAddress: '198.51.100.8', bgpAsn: 65000 },
      staticRoutes: [],
    });

    // Assert
    expect(response.status).toBe(500);
    expect(ec2Mock.commandCalls(DeleteCustomerGatewayCommand)).toHaveLength(0);
  });

  it('should name the inside block that another tunnel has', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({ VpnConnections: [] });
    ec2Mock
      .on(CreateVpnConnectionCommand)
      .rejects(
        Object.assign(
          new Error(
            'Value (169.254.71.0/30) for parameter tunnelInsideCidr is invalid. Expected: a CIDR block no other VPN tunnel of this account uses.',
          ),
          { name: 'InvalidParameterValue', $metadata: { httpStatusCode: 400 } },
        ),
      );

    // Act
    const response = await call('/', 'POST', {
      ...CREATE_INPUT,
      tunnels: [{ insideCidr: '169.254.71.0/30' }],
    });

    // Assert
    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'TUNNEL_INSIDE_CIDR_IN_USE',
          message:
            'Another VPN tunnel has the inside CIDR block 169.254.71.0/30. The tunnels of deleted connections keep their blocks.',
        },
      },
    });
  });

  it('should delete the connection when a static route fails', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpnConnectionsCommand)
      .resolvesOnce({ VpnConnections: [] })
      .resolves({ VpnConnections: [connection()] });
    ec2Mock.on(CreateVpnConnectionCommand).resolves({ VpnConnection: connection() });
    ec2Mock.on(CreateVpnConnectionRouteCommand).rejects(new Error('boom'));
    ec2Mock.on(DeleteVpnConnectionCommand).resolves({});

    // Act
    const response = await call('/', 'POST', CREATE_INPUT);

    // Assert
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(ec2Mock.commandCalls(DeleteVpnConnectionCommand)).toHaveLength(1);
  });

  it.each([
    ['a key that starts with 0', { preSharedKey: '0example_key' }],
    ['a short key', { preSharedKey: 'short' }],
    ['an unknown algorithm', { phase1EncryptionAlgorithms: ['DES'] }],
    [
      'a log without a log group ARN',
      { activityLog: { logGroupArn: '/vpn', outputFormat: 'json' } },
    ],
    ['an unknown log format', { bgpLog: { logGroupArn: LOG_GROUP_ARN, outputFormat: 'xml' } }],
  ])('should refuse %s', async (_label, tunnel) => {
    // Act
    const response = await call('/', 'POST', { ...CREATE_INPUT, tunnels: [tunnel] });

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('changes of a VPN connection', () => {
  it('should add and delete only the static routes that changed', async () => {
    // Arrange
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        connection({
          Routes: [
            { DestinationCidrBlock: '192.168.0.0/24', State: 'available' },
            { DestinationCidrBlock: '192.168.1.0/24', State: 'available' },
          ],
        }),
      ],
    });
    ec2Mock.on(CreateVpnConnectionRouteCommand).resolves({});
    ec2Mock.on(DeleteVpnConnectionRouteCommand).resolves({});

    // Act
    const response = await call(`/${CONNECTION_ID}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.1.0/24', '192.168.2.0/24'],
      previousCidrBlocks: ['192.168.0.0/24', '192.168.1.0/24'],
    });

    // Assert
    expect(response.status).toBe(204);
    const added = ec2Mock.commandCalls(CreateVpnConnectionRouteCommand);
    const deleted = ec2Mock.commandCalls(DeleteVpnConnectionRouteCommand);
    expect(added.map(({ args }) => args[0].input.DestinationCidrBlock)).toEqual(['192.168.2.0/24']);
    expect(deleted.map(({ args }) => args[0].input.DestinationCidrBlock)).toEqual([
      '192.168.0.0/24',
    ]);
  });

  it('should keep a static route that is sent with host bits', async () => {
    // Arrange
    ec2Mock.on(CreateVpnConnectionRouteCommand).resolves({});
    ec2Mock.on(DeleteVpnConnectionRouteCommand).resolves({});

    // Act
    const response = await call(`/${CONNECTION_ID}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.0.7/24'],
      previousCidrBlocks: ['192.168.0.0/24'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(CreateVpnConnectionRouteCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(DeleteVpnConnectionRouteCommand)).toHaveLength(0);
  });

  it('should answer 409 when a static route was added after the page opened', async () => {
    // Act
    const response = await call(`/${CONNECTION_ID}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.2.0/24'],
      previousCidrBlocks: [],
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(DeleteVpnConnectionRouteCommand)).toHaveLength(0);
  });

  it('should take a new static route back when a later change fails', async () => {
    // Arrange
    ec2Mock.on(CreateVpnConnectionRouteCommand).resolves({});
    ec2Mock
      .on(DeleteVpnConnectionRouteCommand, { DestinationCidrBlock: '192.168.0.0/24' })
      .rejects(new Error('failed'));

    // Act
    const response = await call(`/${CONNECTION_ID}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.2.0/24'],
      previousCidrBlocks: ['192.168.0.0/24'],
    });

    // Assert
    expect(response.status).toBe(500);
    expect(ec2Mock.commandCalls(DeleteVpnConnectionRouteCommand).at(-1)?.args[0].input).toEqual({
      VpnConnectionId: CONNECTION_ID,
      DestinationCidrBlock: '192.168.2.0/24',
    });
  });

  it('should change the network CIDRs of the inside IP version', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnConnectionOptionsCommand).resolves({});

    // Act
    const response = await call(`/${CONNECTION_ID}/options`, 'PATCH', {
      localNetworkCidr: '192.168.0.0/16',
      remoteNetworkCidr: '10.1.0.0/16',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyVpnConnectionOptionsCommand)[0]?.args[0].input).toEqual({
      VpnConnectionId: CONNECTION_ID,
      LocalIpv4NetworkCidr: '192.168.0.0/16',
      RemoteIpv4NetworkCidr: '10.1.0.0/16',
    });
  });

  it('should leave out the network CIDR that did not change', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnConnectionOptionsCommand).resolves({});

    // Act
    await call(`/${CONNECTION_ID}/options`, 'PATCH', { remoteNetworkCidr: '10.1.0.0/16' });

    // Assert
    expect(ec2Mock.commandCalls(ModifyVpnConnectionOptionsCommand)[0]?.args[0].input).toEqual({
      VpnConnectionId: CONNECTION_ID,
      RemoteIpv4NetworkCidr: '10.1.0.0/16',
    });
  });

  it('should change the bandwidth of a connection to a transit gateway only', async () => {
    // Arrange
    const options = {
      localNetworkCidr: '0.0.0.0/0',
      remoteNetworkCidr: '0.0.0.0/0',
      tunnelBandwidth: 'large',
    };
    ec2Mock
      .on(DescribeVpnConnectionsCommand)
      .resolvesOnce({ VpnConnections: [connection()] })
      .resolves({
        VpnConnections: [connection({ VpnGatewayId: undefined, TransitGatewayId: 'tgw-0abc' })],
      });
    ec2Mock.on(ModifyVpnConnectionOptionsCommand).resolves({});

    // Act
    const refused = await call(`/${CONNECTION_ID}/options`, 'PATCH', options);
    const changed = await call(`/${CONNECTION_ID}/options`, 'PATCH', options);

    // Assert
    expect([refused.status, changed.status]).toEqual([400, 204]);
    const calls = ec2Mock.commandCalls(ModifyVpnConnectionOptionsCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input.TunnelBandwidth).toBe('large');
  });

  it('should change the options of one tunnel and answer 404 for an unknown one', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnTunnelOptionsCommand).resolves({});

    // Act
    const changed = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', {
      startupAction: 'start',
    });
    const unknown = await call(`/${CONNECTION_ID}/tunnels/203.0.113.9`, 'PATCH', {
      startupAction: 'start',
    });

    // Assert
    expect([changed.status, unknown.status]).toEqual([204, 404]);
    const calls = ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).toMatchObject({
      VpnTunnelOutsideIpAddress: TUNNEL_ADDRESS,
      TunnelOptions: { StartupAction: 'start' },
    });
  });

  it('should change a tunnel with an IPv6 outside address and renew its certificate', async () => {
    // Arrange
    const outsideIpAddress = '2001:db8:1c:8a00::';
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        connection({ Options: { TunnelOptions: [{ OutsideIpAddress: outsideIpAddress }] } }),
      ],
    });
    ec2Mock.on(ModifyVpnTunnelOptionsCommand).resolves({});
    ec2Mock.on(ModifyVpnTunnelCertificateCommand).resolves({});
    const path = `/${CONNECTION_ID}/tunnels/${encodeURIComponent(outsideIpAddress)}`;

    // Act
    const changed = await call(path, 'PATCH', { replayWindowSize: 900 });
    const renewed = await call(`${path}/certificate`, 'POST');

    // Assert
    expect([changed.status, renewed.status]).toEqual([204, 204]);
    expect(ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand)[0]?.args[0].input).toMatchObject({
      VpnTunnelOutsideIpAddress: outsideIpAddress,
      TunnelOptions: { ReplayWindowSize: 900 },
    });
  });

  it('should turn one log of a tunnel on and the other one off', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnTunnelOptionsCommand).resolves({});

    // Act
    const response = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', {
      activityLog: { logGroupArn: LOG_GROUP_ARN, outputFormat: 'text' },
      bgpLog: null,
    });

    // Assert
    expect(response.status).toBe(204);
    const [change] = ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand);
    expect(change?.args[0].input.TunnelOptions?.LogOptions).toEqual({
      CloudWatchLogOptions: {
        LogEnabled: true,
        LogGroupArn: LOG_GROUP_ARN,
        LogOutputFormat: 'text',
        BgpLogEnabled: false,
      },
    });
  });

  it('should keep the current log group of a tunnel when only the format changes', async () => {
    // Arrange
    const logs = { LogEnabled: true, LogGroupArn: LOG_GROUP_ARN, LogOutputFormat: 'json' };
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        connection({
          Options: {
            TunnelOptions: [
              { OutsideIpAddress: TUNNEL_ADDRESS, LogOptions: { CloudWatchLogOptions: logs } },
            ],
          },
        }),
      ],
    });
    ec2Mock.on(ModifyVpnTunnelOptionsCommand).resolves({});

    // Act
    const response = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', {
      activityLog: { outputFormat: 'text' },
    });

    // Assert
    expect(response.status).toBe(204);
    const [change] = ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand);
    expect(change?.args[0].input.TunnelOptions?.LogOptions).toEqual({
      CloudWatchLogOptions: { ...logs, LogOutputFormat: 'text' },
    });
  });

  it('should refuse a new format for a tunnel log that was turned off elsewhere', async () => {
    // Act
    const response = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', {
      bgpLog: { outputFormat: 'text' },
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'CHANGED_SINCE_OPENED',
          message: expect.stringContaining(`The BGP log of tunnel ${TUNNEL_ADDRESS} changed`),
        },
      },
    });
    expect(ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand)).toHaveLength(0);
  });

  it('should leave the logs of a tunnel alone when the change does not name them', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnTunnelOptionsCommand).resolves({});

    // Act
    await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', { startupAction: 'start' });

    // Assert
    const [change] = ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand);
    expect(change?.args[0].input.TunnelOptions?.LogOptions).toBeUndefined();
  });

  it('should not call EC2 for a tunnel without a changed option', async () => {
    // Act
    const response = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}`, 'PATCH', {});

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyVpnTunnelOptionsCommand)).toHaveLength(0);
  });

  it('should renew the certificate of one tunnel', async () => {
    // Arrange
    ec2Mock.on(ModifyVpnTunnelCertificateCommand).resolves({});

    // Act
    const renewed = await call(`/${CONNECTION_ID}/tunnels/${TUNNEL_ADDRESS}/certificate`, 'POST');
    const unknown = await call(`/${CONNECTION_ID}/tunnels/203.0.113.9/certificate`, 'POST');

    // Assert
    expect([renewed.status, unknown.status]).toEqual([204, 404]);
    expect(ec2Mock.commandCalls(ModifyVpnTunnelCertificateCommand)[0]?.args[0].input).toEqual({
      VpnConnectionId: CONNECTION_ID,
      VpnTunnelOutsideIpAddress: TUNNEL_ADDRESS,
    });
  });
});
