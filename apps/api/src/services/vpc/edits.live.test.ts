import {
  CreateClientVpnEndpointCommand,
  CreateCustomerGatewayCommand,
  CreateRouteServerCommand,
  CreateSecurityGroupCommand,
  CreateTagsCommand,
  CreateTransitGatewayCommand,
  CreateVpcEndpointCommand,
  CreateVpcPeeringConnectionCommand,
  CreateVpnConnectionCommand,
  CreateVpnGatewayCommand,
  DeleteCustomerGatewayCommand,
  DeleteRouteServerCommand,
  DeleteSecurityGroupCommand,
  DeleteVpnConnectionCommand,
  DeleteVpnGatewayCommand,
  DescribeClientVpnEndpointsCommand,
  DescribeRouteServersCommand,
  DescribeTagsCommand,
  DescribeTransitGatewaysCommand,
  DescribeVpcEndpointsCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpnConnectionsCommand,
  ModifyVpcAttributeCommand,
  ModifyVpcEndpointCommand,
  ModifyVpcPeeringConnectionOptionsCommand,
} from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import { importTestCertificate } from '../apigateway/apigateway-live-helpers.js';
import type { ClientVpnEndpointSummary } from './client-vpn/endpoints-service.js';
import type { TransitGatewaySummary } from './transit-gateways/transit-gateways-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const NO_CHANGE = { add: [], remove: [] };

/** Resources made with the SDK have options that the forms do not show; an edit keeps them. */
describeLive('edits of resources made elsewhere (live)', () => {
  const live = createLiveVpcContext('edits');

  it('should change the name of a VPC and leave its other tags alone', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.61.0.0/16');
    const Team = { Key: 'team', Value: 'network' };
    await live.client().send(new CreateTagsCommand({ Resources: [vpcId], Tags: [Team] }));
    const readTags = async () => {
      const Filters = [{ Name: 'resource-id', Values: [vpcId] }];
      const { Tags } = await live.client().send(new DescribeTagsCommand({ Filters }));
      return Tags?.map(({ Key, Value }) => ({ Key, Value }));
    };
    const name = live.name();

    // Act
    const renamed = await live.send(`vpc/names/${vpcId}`, 'PUT', { name });
    const tagsWithName = await readTags();
    const cleared = await live.send(`vpc/names/${vpcId}`, 'PUT', { name: '' });
    const unknown = await live.send('vpc/names/vpc-0123456789abcdef0', 'PUT', { name });

    // Assert
    expect([renamed.status, cleared.status, unknown.status]).toEqual([204, 204, 404]);
    expect(tagsWithName).toHaveLength(2);
    expect(tagsWithName).toEqual(expect.arrayContaining([Team, { Key: 'Name', Value: name }]));
    expect(await readTags()).toEqual([Team]);
  });

  it('should keep the multipath option of a peering connection when its DNS settings change', async () => {
    // Arrange
    const VpcId = await live.createVpc('10.62.0.0/16');
    const PeerVpcId = await live.createVpc('10.63.0.0/16');
    for (const id of [VpcId, PeerVpcId]) {
      await live
        .client()
        .send(new ModifyVpcAttributeCommand({ VpcId: id, EnableDnsHostnames: { Value: true } }));
    }
    const { VpcPeeringConnection } = await live
      .client()
      .send(new CreateVpcPeeringConnectionCommand({ VpcId, PeerVpcId }));
    const VpcPeeringConnectionId = VpcPeeringConnection?.VpcPeeringConnectionId ?? '';
    const path = `vpc/peering-connections/${VpcPeeringConnectionId}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    await expect.poll(async () => (await live.send(`${path}/accept`, 'POST')).status).toBe(204);
    await live.client().send(
      new ModifyVpcPeeringConnectionOptionsCommand({
        VpcPeeringConnectionId,
        RequesterPeeringConnectionOptions: { AllowMultipathResilience: true },
      }),
    );

    // Act
    const { status } = await live.send(`${path}/dns-settings`, 'PUT', {
      requester: true,
      accepter: false,
    });

    // Assert
    expect(status).toBe(204);
    const { VpcPeeringConnections } = await live.client().send(
      new DescribeVpcPeeringConnectionsCommand({
        VpcPeeringConnectionIds: [VpcPeeringConnectionId],
      }),
    );
    expect(VpcPeeringConnections?.[0]?.RequesterVpcInfo?.PeeringOptions).toMatchObject({
      AllowDnsResolutionFromRemoteVpc: true,
      AllowMultipathResilience: true,
    });
  });

  it('should keep the options of a transit gateway that its form lacks', async () => {
    // Arrange
    const { TransitGateway } = await live.client().send(
      new CreateTransitGatewayCommand({
        Description: live.name(),
        Options: { AutoAcceptSharedAttachments: 'enable', MulticastSupport: 'enable' },
      }),
    );
    const id = TransitGateway?.TransitGatewayId ?? '';
    const path = `vpc/transit-gateways/${id}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    const read = async () =>
      (await live.send<{ transitGateway: TransitGatewaySummary }>(path)).body.transitGateway;
    await expect.poll(async () => (await read()).state).toBe('available');
    const gateway = await read();

    // Act
    const { status } = await live.send(path, 'PUT', {
      description: 'Changed',
      amazonSideAsn: gateway.amazonSideAsn,
      dnsSupport: gateway.dnsSupport,
      vpnEcmpSupport: false,
      securityGroupReferencing: gateway.securityGroupReferencing,
      defaultRouteTableAssociation: false,
      defaultRouteTablePropagation: false,
      cidrBlocks: NO_CHANGE,
      encryptionSupport: false,
    });

    // Assert
    expect(status).toBe(204);
    const { TransitGateways } = await live
      .client()
      .send(new DescribeTransitGatewaysCommand({ TransitGatewayIds: [id] }));
    expect(TransitGateways?.[0]).toMatchObject({
      Description: 'Changed',
      Options: {
        AutoAcceptSharedAttachments: 'enable',
        MulticastSupport: 'enable',
        VpnEcmpSupport: 'disable',
      },
    });
  });

  it('should keep the notifications of a route server', async () => {
    // Arrange
    const { RouteServer } = await live
      .client()
      .send(new CreateRouteServerCommand({ AmazonSideAsn: 65001, SnsNotificationsEnabled: true }));
    const id = RouteServer?.RouteServerId ?? '';
    live.onCleanup(() => live.client().send(new DeleteRouteServerCommand({ RouteServerId: id })));

    // Act
    const { status } = await live.send(`vpc/route-servers/${id}`, 'PATCH', {
      persistRoutesDuration: 3,
    });

    // Assert
    expect(status).toBe(204);
    const { RouteServers } = await live
      .client()
      .send(new DescribeRouteServersCommand({ RouteServerIds: [id] }));
    expect(RouteServers?.[0]).toMatchObject({
      SnsNotificationsEnabled: true,
      PersistRoutesDuration: 3,
    });
  });

  it('should keep the options of a Client VPN endpoint that its form lacks', async () => {
    // Arrange
    const certificate = await importTestCertificate(`${live.name()}.example.com`);
    live.onCleanup(certificate.remove);
    const { ClientVpnEndpointId: id = '' } = await live.client().send(
      new CreateClientVpnEndpointCommand({
        ClientCidrBlock: '172.21.0.0/22',
        ServerCertificateArn: certificate.arn,
        AuthenticationOptions: [
          {
            Type: 'certificate-authentication',
            MutualAuthentication: { ClientRootCertificateChainArn: certificate.arn },
          },
        ],
        ConnectionLogOptions: {
          Enabled: true,
          CloudwatchLogGroup: '/lc-vpc/edits',
          IncludeAuthorizationPolicyContext: true,
        },
        SelfServicePortal: 'enabled',
        TrafficIpAddressType: 'dual-stack',
        DnsServers: ['10.0.0.2', '2001:db8::2'],
      }),
    );
    const path = `vpc/client-vpn-endpoints/${id}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    const describe = async () =>
      (
        await live
          .client()
          .send(new DescribeClientVpnEndpointsCommand({ ClientVpnEndpointIds: [id] }))
      ).ClientVpnEndpoints?.[0];
    const before = await describe();
    const { clientVpnEndpoint } = (
      await live.send<{ clientVpnEndpoint: ClientVpnEndpointSummary }>(path)
    ).body;

    // Act
    const { status } = await live.send(path, 'PUT', {
      ...clientVpnEndpoint,
      description: 'Changed',
      securityGroupIds: NO_CHANGE,
      previousDnsServers: clientVpnEndpoint.dnsServers,
    });

    // Assert
    expect(status).toBe(204);
    expect(await describe()).toMatchObject({ ...before, Description: 'Changed' });
  });

  it('should keep the DNS options and a security group that an endpoint got elsewhere', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.77.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.77.1.0/24');
    const groupIds: string[] = [];
    for (const description of ['shown', 'added elsewhere', 'added here']) {
      const { GroupId: groupId = '' } = await live.client().send(
        new CreateSecurityGroupCommand({
          GroupName: live.name(),
          Description: description,
          VpcId: vpcId,
        }),
      );
      live.onCleanup(() =>
        live.client().send(new DeleteSecurityGroupCommand({ GroupId: groupId })),
      );
      groupIds.push(groupId);
    }
    const [shown = '', addedElsewhere = '', addedHere = ''] = groupIds;
    const { VpcEndpoint } = await live.client().send(
      new CreateVpcEndpointCommand({
        VpcEndpointType: 'Interface',
        VpcId: vpcId,
        ServiceName: 'com.amazonaws.us-east-1.sqs',
        SubnetIds: [subnetId],
        SecurityGroupIds: [shown],
        PrivateDnsEnabled: false,
        DnsOptions: { DnsRecordIpType: 'ipv4' },
      }),
    );
    const id = VpcEndpoint?.VpcEndpointId ?? '';
    const describe = async () =>
      (await live.client().send(new DescribeVpcEndpointsCommand({ VpcEndpointIds: [id] })))
        .VpcEndpoints?.[0];
    await expect.poll(async () => (await describe())?.State).toBe('available');
    await live
      .client()
      .send(
        new ModifyVpcEndpointCommand({ VpcEndpointId: id, AddSecurityGroupIds: [addedElsewhere] }),
      );
    const before = await describe();

    // Act
    const { status } = await live.send(`vpc/endpoints/${id}`, 'PATCH', {
      securityGroupIds: { add: [addedHere], remove: [shown] },
    });

    // Assert
    expect(status).toBe(204);
    const after = await describe();
    expect(after?.Groups?.map(({ GroupId }) => GroupId).toSorted()).toEqual(
      [addedElsewhere, addedHere].toSorted(),
    );
    expect(after?.DnsOptions).toEqual(before?.DnsOptions);
    expect(after?.PolicyDocument).toEqual(before?.PolicyDocument);
  });

  it('should keep the other options of a VPN tunnel', async () => {
    // Arrange
    const { CustomerGateway } = await live.client().send(
      new CreateCustomerGatewayCommand({
        Type: 'ipsec.1',
        BgpAsn: 65010,
        PublicIp: '203.0.113.77',
      }),
    );
    const { CustomerGatewayId } = CustomerGateway ?? {};
    live.onCleanup(() =>
      live.client().send(new DeleteCustomerGatewayCommand({ CustomerGatewayId })),
    );
    const { VpnGateway } = await live
      .client()
      .send(new CreateVpnGatewayCommand({ Type: 'ipsec.1' }));
    const { VpnGatewayId } = VpnGateway ?? {};
    live.onCleanup(() => live.client().send(new DeleteVpnGatewayCommand({ VpnGatewayId })));
    const { VpnConnection } = await live.client().send(
      new CreateVpnConnectionCommand({
        Type: 'ipsec.1',
        CustomerGatewayId,
        VpnGatewayId,
        Options: {
          TunnelOptions: [
            {
              DPDTimeoutAction: 'restart',
              Phase1LifetimeSeconds: 7200,
              Phase2EncryptionAlgorithms: [{ Value: 'AES256' }],
              StartupAction: 'start',
            },
          ],
        },
      }),
    );
    const { VpnConnectionId = '' } = VpnConnection ?? {};
    live.onCleanup(() => live.client().send(new DeleteVpnConnectionCommand({ VpnConnectionId })));
    const describe = async () =>
      (
        await live
          .client()
          .send(new DescribeVpnConnectionsCommand({ VpnConnectionIds: [VpnConnectionId] }))
      ).VpnConnections?.[0];
    await expect.poll(async () => (await describe())?.State).toBe('available');
    const tunnel = (await describe())?.Options?.TunnelOptions?.[0];

    // Act
    const { status } = await live.send(
      `vpc/vpn-connections/${VpnConnectionId}/tunnels/${tunnel?.OutsideIpAddress}`,
      'PUT',
      { dpdTimeoutSeconds: 60 },
    );

    // Assert
    expect(status).toBe(204);
    expect((await describe())?.Options?.TunnelOptions?.[0]).toEqual({
      ...tunnel,
      DpdTimeoutSeconds: 60,
    });
  });
});
