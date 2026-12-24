import {
  ApplySecurityGroupsToClientVpnTargetNetworkCommand,
  AssociateClientVpnTargetNetworkCommand,
  AuthorizeClientVpnIngressCommand,
  CreateClientVpnEndpointCommand,
  CreateClientVpnRouteCommand,
  DeleteClientVpnEndpointCommand,
  DeleteClientVpnRouteCommand,
  DescribeClientVpnAuthorizationRulesCommand,
  DescribeClientVpnEndpointsCommand,
  DescribeClientVpnRoutesCommand,
  DescribeClientVpnTargetNetworksCommand,
  DescribeSubnetsCommand,
  DescribeVpcsCommand,
  DisassociateClientVpnTargetNetworkCommand,
  EC2Client,
  ExportClientVpnClientConfigurationCommand,
  ModifyClientVpnEndpointCommand,
  RevokeClientVpnIngressCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createClientVpnEndpointsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const routes = () => createClientVpnEndpointsRoutes(createTestContext());

const ENDPOINT_ID = 'cvpn-endpoint-0aaa';
const ASSOCIATION_ID = 'cvpn-assoc-0aaa';
const VPC_ID = 'vpc-0aaa';
const SUBNET_ID = 'subnet-0aaa';
const GROUP_ID = 'sg-0aaa';
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/server';
const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/corp';
const HANDLER_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:AWSClientVPN-check';

const ENDPOINT = {
  ClientVpnEndpointId: ENDPOINT_ID,
  Status: { Code: 'pending-associate' as const },
  CreationTime: '2026-01-02T03:04:05Z',
  DnsName: `${ENDPOINT_ID}.prod.clientvpn.us-east-1.amazonaws.com`,
  ClientCidrBlock: '10.100.0.0/22',
  ServerCertificateArn: CERTIFICATE_ARN,
  TransportProtocol: 'udp' as const,
  VpnPort: 443,
  SessionTimeoutHours: 24,
  DisconnectOnSessionTimeout: true,
  EndpointIpAddressType: 'ipv4' as const,
  TrafficIpAddressType: 'ipv4' as const,
  Tags: [{ Key: 'Name', Value: 'staff' }],
};
const TARGET_NETWORK = {
  AssociationId: ASSOCIATION_ID,
  TargetNetworkId: SUBNET_ID,
  VpcId: VPC_ID,
  Status: { Code: 'associated' as const },
  SecurityGroups: ['sg-0def'],
};
const SETTINGS = {
  description: '',
  serverCertificateArn: CERTIFICATE_ARN,
  connectionLog: null,
  clientConnectHandlerArn: null,
  dnsServers: [],
  splitTunnel: false,
  vpcId: null,
  securityGroupIds: [],
  vpnPort: 443,
  sessionTimeoutHours: 24,
  disconnectOnSessionTimeout: true,
  loginBanner: null,
  clientRouteEnforcement: false,
};
const CREATION = {
  ...SETTINGS,
  clientCidrBlock: '10.100.0.0/22',
  endpointIpAddressType: 'ipv4',
  trafficIpAddressType: 'ipv4',
  transportProtocol: 'udp',
  clientCertificateArn: CERTIFICATE_ARN,
  samlProviderArn: null,
};
const QUICKSTART = {
  name: 'staff',
  clientCidrBlock: '10.100.0.0/22',
  vpcId: VPC_ID,
  subnetIds: [SUBNET_ID],
  serverCertificateArn: CERTIFICATE_ARN,
};

function mockEndpoint(changes: object = {}): void {
  ec2Mock
    .on(DescribeClientVpnEndpointsCommand)
    .resolves({ ClientVpnEndpoints: [{ ...ENDPOINT, ...changes }] });
}

function mockVpcBlocks(...blocks: Array<[block: string, state: 'associated' | 'disassociated']>) {
  ec2Mock.on(DescribeVpcsCommand).resolves({
    Vpcs: [
      {
        VpcId: VPC_ID,
        CidrBlockAssociationSet: blocks.map(([CidrBlock, State]) => ({
          CidrBlock,
          CidrBlockState: { State },
        })),
      },
    ],
  });
}

function sentInput(command: Parameters<typeof ec2Mock.commandCalls>[0]): unknown {
  return ec2Mock.commandCalls(command)[0]?.args[0].input;
}

beforeEach(() => {
  ec2Mock.reset();
  mockEndpoint();
  mockVpcBlocks(['10.60.0.0/16', 'associated'], ['10.100.0.0/16', 'disassociated']);
  ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [{ VpcId: VPC_ID }] });
  ec2Mock.on(DescribeClientVpnTargetNetworksCommand).resolves({
    ClientVpnTargetNetworks: [TARGET_NETWORK],
  });
});

describe('GET /', () => {
  it('should list the endpoints with the settings that are on', async () => {
    // Arrange
    mockEndpoint({
      AuthenticationOptions: [
        {
          Type: 'certificate-authentication',
          MutualAuthentication: { ClientRootCertificateChain: CERTIFICATE_ARN },
        },
        {
          Type: 'federated-authentication',
          FederatedAuthentication: { SamlProviderArn: SAML_ARN },
        },
      ],
      ConnectionLogOptions: { Enabled: true, CloudwatchLogGroup: '/vpn' },
      ClientConnectOptions: { Enabled: true, LambdaFunctionArn: HANDLER_ARN },
      ClientLoginBannerOptions: { Enabled: false, BannerText: 'old' },
    });

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        clientVpnEndpoints: [
          {
            ...CREATION,
            clientVpnEndpointId: ENDPOINT_ID,
            name: 'staff',
            state: 'pending-associate',
            dnsName: ENDPOINT.DnsName,
            samlProviderArn: SAML_ARN,
            connectionLog: { logGroupName: '/vpn', logStreamName: null },
            clientConnectHandlerArn: HANDLER_ARN,
            createdAt: ENDPOINT.CreationTime,
            tags: [{ key: 'Name', value: 'staff' }],
          },
        ],
      },
    });
  });
});

describe('GET /:endpointId', () => {
  it('should read the default security group from the target network', async () => {
    mockEndpoint({ Status: { Code: 'available' }, VpcId: VPC_ID });

    const { body } = await callRoutes(routes(), `/${ENDPOINT_ID}`);

    expect(body).toMatchObject({ clientVpnEndpoint: { securityGroupIds: ['sg-0def'] } });
  });

  it('should answer 404 for an endpoint that does not exist', async () => {
    ec2Mock.on(DescribeClientVpnEndpointsCommand).resolves({ ClientVpnEndpoints: [] });

    expect(await callRoutes(routes(), `/${ENDPOINT_ID}`)).toMatchObject({ status: 404 });
  });
});

describe('POST /', () => {
  beforeEach(() => {
    ec2Mock
      .on(CreateClientVpnEndpointCommand)
      .resolves({ ClientVpnEndpointId: ENDPOINT_ID, Status: { Code: 'pending-associate' } });
  });

  it('should send every setting', async () => {
    // Act
    const response = await callRoutes(routes(), '/', 'POST', {
      ...CREATION,
      name: 'staff',
      description: 'Remote staff',
      samlProviderArn: SAML_ARN,
      connectionLog: { logGroupName: '/vpn', logStreamName: 'clients' },
      clientConnectHandlerArn: HANDLER_ARN,
      dnsServers: ['10.60.0.2'],
      vpcId: VPC_ID,
      securityGroupIds: [GROUP_ID],
      loginBanner: 'Staff only',
    });

    // Assert
    expect(response).toMatchObject({
      status: 201,
      body: { clientVpnEndpoint: { clientVpnEndpointId: ENDPOINT_ID } },
    });
    expect(sentInput(CreateClientVpnEndpointCommand)).toEqual({
      ClientCidrBlock: '10.100.0.0/22',
      EndpointIpAddressType: 'ipv4',
      TrafficIpAddressType: 'ipv4',
      TransportProtocol: 'udp',
      Description: 'Remote staff',
      ServerCertificateArn: CERTIFICATE_ARN,
      AuthenticationOptions: [
        {
          Type: 'certificate-authentication',
          MutualAuthentication: { ClientRootCertificateChainArn: CERTIFICATE_ARN },
        },
        {
          Type: 'federated-authentication',
          FederatedAuthentication: { SAMLProviderArn: SAML_ARN },
        },
      ],
      ConnectionLogOptions: {
        Enabled: true,
        CloudwatchLogGroup: '/vpn',
        CloudwatchLogStream: 'clients',
      },
      ClientConnectOptions: { Enabled: true, LambdaFunctionArn: HANDLER_ARN },
      ClientLoginBannerOptions: { Enabled: true, BannerText: 'Staff only' },
      ClientRouteEnforcementOptions: { Enforced: false },
      DnsServers: ['10.60.0.2'],
      SplitTunnel: false,
      VpcId: VPC_ID,
      SecurityGroupIds: [GROUP_ID],
      VpnPort: 443,
      SessionTimeoutHours: 24,
      DisconnectOnSessionTimeout: true,
      TagSpecifications: [
        { ResourceType: 'client-vpn-endpoint', Tags: [{ Key: 'Name', Value: 'staff' }] },
      ],
    });
  });

  it('should refuse client addresses that overlap with the VPC', async () => {
    const response = await callRoutes(routes(), '/', 'POST', {
      ...CREATION,
      clientCidrBlock: '10.60.0.0/22',
      vpcId: VPC_ID,
    });

    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          message: 'The client CIDR block 10.60.0.0/22 overlaps with 10.60.0.0/16 of the VPC.',
        },
      },
    });
    expect(ec2Mock.commandCalls(CreateClientVpnEndpointCommand)).toHaveLength(0);
  });

  it.each([
    ['no authentication method', { clientCertificateArn: null }],
    ['security groups without a VPC', { securityGroupIds: [GROUP_ID] }],
    ['three DNS servers', { dnsServers: ['1.1.1.1', '1.0.0.1', '8.8.8.8'] }],
    ['another VPN port', { vpnPort: 8443 }],
    ['another session timeout', { sessionTimeoutHours: 9 }],
    ['a banner that is too long', { loginBanner: 'x'.repeat(1401) }],
    ['a function with another name', { clientConnectHandlerArn: HANDLER_ARN.replace('AWS', '') }],
  ])('should refuse %s', async (_case, changes) => {
    const response = await callRoutes(routes(), '/', 'POST', { ...CREATION, ...changes });

    expect(response).toMatchObject({ status: 400 });
    expect(ec2Mock.commandCalls(CreateClientVpnEndpointCommand)).toHaveLength(0);
  });
});

describe('POST /quickstart', () => {
  beforeEach(() => {
    ec2Mock
      .on(CreateClientVpnEndpointCommand)
      .resolves({ ClientVpnEndpointId: ENDPOINT_ID, Status: { Code: 'pending-associate' } });
    ec2Mock
      .on(AssociateClientVpnTargetNetworkCommand)
      .resolves({ AssociationId: ASSOCIATION_ID, Status: { Code: 'associating' } });
    ec2Mock.on(AuthorizeClientVpnIngressCommand).resolves({});
  });

  it('should associate the subnets and let all users reach the VPC', async () => {
    // Act
    const response = await callRoutes(routes(), '/quickstart', 'POST', QUICKSTART);

    // Assert
    expect(response).toMatchObject({ status: 201 });
    expect(sentInput(CreateClientVpnEndpointCommand)).toMatchObject({
      VpcId: VPC_ID,
      TransportProtocol: 'udp',
      VpnPort: 443,
      AuthenticationOptions: [
        { MutualAuthentication: { ClientRootCertificateChainArn: CERTIFICATE_ARN } },
      ],
    });
    expect(sentInput(AssociateClientVpnTargetNetworkCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      SubnetId: SUBNET_ID,
    });
    expect(ec2Mock.commandCalls(AuthorizeClientVpnIngressCommand)).toHaveLength(1);
    expect(sentInput(AuthorizeClientVpnIngressCommand)).toMatchObject({
      TargetNetworkCidr: '10.60.0.0/16',
      AuthorizeAllGroups: true,
    });
  });

  it('should remove the endpoint again when a step fails', async () => {
    // Arrange
    ec2Mock
      .on(AuthorizeClientVpnIngressCommand)
      .rejects(Object.assign(new Error('No more rules'), { $metadata: { httpStatusCode: 400 } }));
    ec2Mock.on(DisassociateClientVpnTargetNetworkCommand).callsFake(() => {
      ec2Mock.on(DescribeClientVpnTargetNetworksCommand).resolves({ ClientVpnTargetNetworks: [] });
      return {};
    });
    ec2Mock.on(DeleteClientVpnEndpointCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), '/quickstart', 'POST', QUICKSTART);

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { message: 'No more rules' } },
    });
    expect(sentInput(DisassociateClientVpnTargetNetworkCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      AssociationId: ASSOCIATION_ID,
    });
    expect(sentInput(DeleteClientVpnEndpointCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
    });
  });
});

describe('PATCH /:endpointId', () => {
  beforeEach(() => {
    ec2Mock.on(ModifyClientVpnEndpointCommand).resolves({ Return: true });
  });

  it('should send only the settings it gets', async () => {
    mockEndpoint({ Status: { Code: 'available' }, VpcId: VPC_ID, DnsServers: ['10.60.0.2'] });

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      description: 'Staff',
    });

    expect(response).toEqual({ status: 204, body: null });
    expect(sentInput(ModifyClientVpnEndpointCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      Description: 'Staff',
    });
  });

  it('should keep the current log group when only the log stream changes', async () => {
    mockEndpoint({
      ConnectionLogOptions: {
        Enabled: true,
        CloudwatchLogGroup: '/vpn/new',
        CloudwatchLogStream: 'all',
        IncludeAuthorizationPolicyContext: true,
      },
    });

    await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      connectionLog: { logStreamName: 'staff' },
    });

    expect(sentInput(ModifyClientVpnEndpointCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      ConnectionLogOptions: {
        Enabled: true,
        CloudwatchLogGroup: '/vpn/new',
        CloudwatchLogStream: 'staff',
        IncludeAuthorizationPolicyContext: true,
      },
    });
  });

  it('should refuse another log stream when the log was turned off elsewhere', async () => {
    mockEndpoint();

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      connectionLog: { logStreamName: 'staff' },
    });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(ModifyClientVpnEndpointCommand)).toHaveLength(0);
  });

  it('should turn the settings off that are null', async () => {
    mockEndpoint({ DnsServers: ['10.60.0.2'] });

    await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      description: '',
      connectionLog: null,
      clientConnectHandlerArn: null,
      loginBanner: null,
      dnsServers: { servers: [], previous: ['10.60.0.2'] },
    });

    expect(sentInput(ModifyClientVpnEndpointCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      Description: '',
      DnsServers: { Enabled: false },
      ConnectionLogOptions: { Enabled: false },
      ClientConnectOptions: { Enabled: false },
      ClientLoginBannerOptions: { Enabled: false },
    });
  });

  it('should change the VPC of an endpoint without a target network', async () => {
    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      dnsServers: { servers: ['10.60.0.2'], previous: [] },
      vpcId: VPC_ID,
      securityGroupIds: { add: [GROUP_ID], remove: [] },
    });

    expect(response.status).toBe(204);
    expect(sentInput(ModifyClientVpnEndpointCommand)).toMatchObject({
      VpcId: VPC_ID,
      SecurityGroupIds: [GROUP_ID],
      DnsServers: { Enabled: true, CustomDnsServers: ['10.60.0.2'] },
    });
  });

  it.each([
    ['while it has a target network', 409, 'available', VPC_ID, [GROUP_ID]],
    ['to a VPC without a security group', 400, 'pending-associate', VPC_ID, []],
    ['to no VPC', 400, 'pending-associate', null, []],
  ])('should not change the VPC %s', async (_case, status, state, vpcId, securityGroupIds) => {
    mockEndpoint({ Status: { Code: state }, VpcId: 'vpc-0bbb' });

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      vpcId,
      securityGroupIds: { add: securityGroupIds, remove: [] },
    });

    expect(response.status).toBe(status);
    expect(ec2Mock.commandCalls(ModifyClientVpnEndpointCommand)).toHaveLength(0);
  });

  it('should keep a security group that was added elsewhere', async () => {
    mockEndpoint({ VpcId: VPC_ID, SecurityGroupIds: ['sg-0e', 'sg-0f'] });

    await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      securityGroupIds: { add: [GROUP_ID], remove: ['sg-0f'] },
    });

    expect(sentInput(ModifyClientVpnEndpointCommand)).toMatchObject({
      SecurityGroupIds: ['sg-0e', GROUP_ID],
    });
  });

  it('should keep the authorization context of the connection log', async () => {
    const connectionLog = { logGroupName: '/vpn/clients', logStreamName: null };
    mockEndpoint({
      ConnectionLogOptions: {
        Enabled: true,
        CloudwatchLogGroup: '/vpn/clients',
        IncludeAuthorizationPolicyContext: true,
      },
    });

    await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', { connectionLog });

    expect(sentInput(ModifyClientVpnEndpointCommand)).toMatchObject({
      ConnectionLogOptions: {
        CloudwatchLogGroup: '/vpn/clients',
        IncludeAuthorizationPolicyContext: true,
      },
    });
  });

  it('should add a group to the default one that the first target network applied', async () => {
    mockEndpoint({ Status: { Code: 'available' }, VpcId: VPC_ID });
    ec2Mock.on(DescribeClientVpnTargetNetworksCommand).resolves({
      ClientVpnTargetNetworks: [{ AssociationId: ASSOCIATION_ID, SecurityGroups: ['sg-0d'] }],
    });

    await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      securityGroupIds: { add: [GROUP_ID], remove: [] },
    });

    expect(sentInput(ModifyClientVpnEndpointCommand)).toMatchObject({
      SecurityGroupIds: ['sg-0d', GROUP_ID],
    });
  });

  it('should answer 409 when the DNS servers changed after the page opened', async () => {
    mockEndpoint({ DnsServers: ['10.60.0.2'] });

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'PATCH', {
      dnsServers: { servers: ['10.60.0.3'], previous: [] },
    });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(ModifyClientVpnEndpointCommand)).toHaveLength(0);
  });
});

describe('the rest of an endpoint', () => {
  it('should delete the endpoint', async () => {
    ec2Mock.on(DeleteClientVpnEndpointCommand).resolves({});

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}`, 'DELETE');

    expect(response.status).toBe(204);
    expect(sentInput(DeleteClientVpnEndpointCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
    });
  });

  it('should export the client configuration', async () => {
    ec2Mock
      .on(ExportClientVpnClientConfigurationCommand)
      .resolves({ ClientConfiguration: 'client' });

    expect(await callRoutes(routes(), `/${ENDPOINT_ID}/client-configuration`)).toEqual({
      status: 200,
      body: { clientConfiguration: 'client' },
    });
  });

  it('should list the target networks', async () => {
    expect(await callRoutes(routes(), `/${ENDPOINT_ID}/target-networks`)).toEqual({
      status: 200,
      body: {
        targetNetworks: [
          {
            associationId: ASSOCIATION_ID,
            subnetId: SUBNET_ID,
            vpcId: VPC_ID,
            state: 'associated',
            securityGroupIds: ['sg-0def'],
          },
        ],
      },
    });
  });

  it('should not associate a subnet whose VPC has the client addresses', async () => {
    mockVpcBlocks(['10.100.0.0/16', 'associated']);

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}/target-networks`, 'POST', {
      subnetId: SUBNET_ID,
    });

    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(AssociateClientVpnTargetNetworkCommand)).toHaveLength(0);
  });

  it('should apply security groups in the VPC of the endpoint', async () => {
    mockEndpoint({ VpcId: VPC_ID });
    ec2Mock.on(ApplySecurityGroupsToClientVpnTargetNetworkCommand).resolves({});

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}/security-groups`, 'PUT', {
      securityGroupIds: { add: [GROUP_ID], remove: [] },
    });

    expect(response.status).toBe(204);
    expect(sentInput(ApplySecurityGroupsToClientVpnTargetNetworkCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      VpcId: VPC_ID,
      SecurityGroupIds: [GROUP_ID],
    });
  });

  it('should answer 409 for security groups of an endpoint without a VPC', async () => {
    const response = await callRoutes(routes(), `/${ENDPOINT_ID}/security-groups`, 'PUT', {
      securityGroupIds: { add: [GROUP_ID], remove: [] },
    });

    expect(response.status).toBe(409);
  });
});

describe('routes and authorization rules', () => {
  const ROUTE_QUERY = `destinationCidrBlock=${encodeURIComponent('0.0.0.0/0')}`;

  it('should list the routes', async () => {
    ec2Mock.on(DescribeClientVpnRoutesCommand).resolves({
      Routes: [
        {
          DestinationCidr: '10.60.0.0/16',
          TargetSubnet: SUBNET_ID,
          Type: 'Nat',
          Origin: 'associate',
          Status: { Code: 'active' },
        },
      ],
    });

    expect(await callRoutes(routes(), `/${ENDPOINT_ID}/routes`)).toEqual({
      status: 200,
      body: {
        routes: [
          {
            destinationCidrBlock: '10.60.0.0/16',
            targetSubnetId: SUBNET_ID,
            type: 'Nat',
            origin: 'associate',
            state: 'active',
            description: '',
          },
        ],
      },
    });
  });

  it('should create a route between the clients', async () => {
    ec2Mock.on(CreateClientVpnRouteCommand).resolves({});

    const response = await callRoutes(routes(), `/${ENDPOINT_ID}/routes`, 'POST', {
      destinationCidrBlock: '10.100.0.0/22',
      targetSubnetId: 'local',
    });

    expect(response.status).toBe(204);
    expect(sentInput(CreateClientVpnRouteCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      DestinationCidrBlock: '10.100.0.0/22',
      TargetVpcSubnetId: 'local',
      Description: undefined,
    });
  });

  it('should delete one route', async () => {
    ec2Mock.on(DeleteClientVpnRouteCommand).resolves({});

    const response = await callRoutes(
      routes(),
      `/${ENDPOINT_ID}/routes?${ROUTE_QUERY}&targetSubnetId=${SUBNET_ID}`,
      'DELETE',
    );

    expect(response.status).toBe(204);
    expect(sentInput(DeleteClientVpnRouteCommand)).toEqual({
      ClientVpnEndpointId: ENDPOINT_ID,
      DestinationCidrBlock: '0.0.0.0/0',
      TargetVpcSubnetId: SUBNET_ID,
    });
  });

  it('should list rules for all users and for a group', async () => {
    ec2Mock.on(DescribeClientVpnAuthorizationRulesCommand).resolves({
      AuthorizationRules: [
        { DestinationCidr: '10.60.0.0/16', AccessAll: true, GroupId: '' },
        { DestinationCidr: '10.60.0.0/16', AccessAll: false, GroupId: 'dev', Description: 'Dev' },
      ],
    });

    const { body } = await callRoutes(routes(), `/${ENDPOINT_ID}/authorization-rules`);

    expect(body).toMatchObject({
      authorizationRules: [
        { accessGroupId: null, description: '' },
        { accessGroupId: 'dev', description: 'Dev' },
      ],
    });
  });

  it.each([
    [null, { AuthorizeAllGroups: true }, '', { RevokeAllGroups: true }],
    ['dev', { AccessGroupId: 'dev' }, '&accessGroupId=dev', { AccessGroupId: 'dev' }],
  ])('should add and remove a rule for the group %s', async (group, added, query, removed) => {
    // Arrange
    ec2Mock.on(AuthorizeClientVpnIngressCommand).resolves({});
    ec2Mock.on(RevokeClientVpnIngressCommand).resolves({});
    const path = `/${ENDPOINT_ID}/authorization-rules`;

    // Act
    const creation = await callRoutes(routes(), path, 'POST', {
      destinationCidrBlock: '0.0.0.0/0',
      accessGroupId: group,
    });
    const deletion = await callRoutes(routes(), `${path}?${ROUTE_QUERY}${query}`, 'DELETE');

    // Assert
    expect([creation.status, deletion.status]).toEqual([204, 204]);
    const target = { ClientVpnEndpointId: ENDPOINT_ID, TargetNetworkCidr: '0.0.0.0/0' };
    expect(sentInput(AuthorizeClientVpnIngressCommand)).toEqual({
      ...target,
      ...added,
      Description: undefined,
    });
    expect(sentInput(RevokeClientVpnIngressCommand)).toEqual({ ...target, ...removed });
  });
});
