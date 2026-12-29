import {
  CreateClientVpnEndpointCommand,
  CreateCustomerGatewayCommand,
  CreateNetworkInterfaceCommand,
  CreateRouteServerCommand,
  CreateSecurityGroupCommand,
  CreateTagsCommand,
  CreateTrafficMirrorFilterCommand,
  CreateTrafficMirrorFilterRuleCommand,
  CreateTrafficMirrorSessionCommand,
  CreateTrafficMirrorTargetCommand,
  CreateTransitGatewayCommand,
  CreateTransitGatewayVpcAttachmentCommand,
  CreateVpcEndpointCommand,
  CreateVpcPeeringConnectionCommand,
  CreateVpnConnectionCommand,
  CreateVpnGatewayCommand,
  DeleteCustomerGatewayCommand,
  DeleteNetworkInterfaceCommand,
  DeleteRouteServerCommand,
  DeleteSecurityGroupCommand,
  DeleteVpnConnectionCommand,
  DeleteVpnGatewayCommand,
  DescribeClientVpnEndpointsCommand,
  DescribeRouteServersCommand,
  DescribeTagsCommand,
  DescribeTrafficMirrorFiltersCommand,
  DescribeTrafficMirrorSessionsCommand,
  DescribeTransitGatewaysCommand,
  DescribeTransitGatewayVpcAttachmentsCommand,
  DescribeVpcEndpointsCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpnConnectionsCommand,
  ModifyTrafficMirrorFilterRuleCommand,
  ModifyVpcAttributeCommand,
  ModifyVpcEndpointCommand,
  ModifyVpcPeeringConnectionOptionsCommand,
} from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import { importTestCertificate } from '../apigateway/apigateway-live-helpers.js';
import type { TransitGatewaySummary } from './transit-gateways/transit-gateways-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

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

  it('should keep the other option of a peering connection when its DNS settings change', async () => {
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
        RequesterPeeringConnectionOptions: { AllowEgressFromLocalClassicLinkToRemoteVpc: true },
      }),
    );

    // Act
    const { status } = await live.send(`${path}/dns-settings`, 'PATCH', {
      requester: true,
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
      AllowEgressFromLocalClassicLinkToRemoteVpc: true,
    });
  });

  it('should change one option of a transit gateway in use and keep every other one', async () => {
    // Arrange
    const { TransitGateway } = await live.client().send(
      new CreateTransitGatewayCommand({
        Description: live.name(),
        Options: {
          AmazonSideAsn: 64999,
          AutoAcceptSharedAttachments: 'enable',
          MulticastSupport: 'enable',
          TransitGatewayCidrBlocks: ['10.97.0.0/24'],
        },
      }),
    );
    const id = TransitGateway?.TransitGatewayId ?? '';
    const path = `vpc/transit-gateways/${id}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    const read = async () =>
      (await live.send<{ transitGateway: TransitGatewaySummary }>(path)).body.transitGateway;
    await expect.poll(async () => (await read()).state).toBe('available');
    const VpcId = await live.createVpc('10.64.0.0/16');
    const subnetId = await live.createSubnet(VpcId, '10.64.1.0/24', 'us-east-1a');
    const otherSubnetId = await live.createSubnet(VpcId, '10.64.2.0/24', 'us-east-1b');
    const { TransitGatewayVpcAttachment } = await live.client().send(
      new CreateTransitGatewayVpcAttachmentCommand({
        TransitGatewayId: id,
        VpcId,
        SubnetIds: [subnetId],
        Options: { ApplianceModeSupport: 'enable', SecurityGroupReferencingSupport: 'enable' },
      }),
    );
    const attachmentId = TransitGatewayVpcAttachment?.TransitGatewayAttachmentId ?? '';
    const attachmentPath = `vpc/transit-gateway-attachments/${attachmentId}`;
    const describeAttachment = async () =>
      (
        await live.client().send(
          new DescribeTransitGatewayVpcAttachmentsCommand({
            TransitGatewayAttachmentIds: [attachmentId],
          }),
        )
      ).TransitGatewayVpcAttachments?.[0];
    live.onCleanup(async () => {
      await live.send(attachmentPath, 'DELETE');
      await expect.poll(async () => (await describeAttachment())?.State).toBe('deleted');
    });
    // EC2 refuses a change while the last one is still in progress
    const waitForAttachment = () =>
      expect.poll(async () => (await describeAttachment())?.State).toBe('available');
    await waitForAttachment();
    const describe = async () =>
      (await live.client().send(new DescribeTransitGatewaysCommand({ TransitGatewayIds: [id] })))
        .TransitGateways?.[0];
    const gatewayBefore = await describe();
    const attachmentBefore = await describeAttachment();

    // Act
    const changedGateway = await live.send(path, 'PATCH', { vpnEcmpSupport: false });
    const changedOption = await live.send(attachmentPath, 'PATCH', { dnsSupport: false });
    await waitForAttachment();
    const ipv6Support = await live.send(attachmentPath, 'PATCH', { ipv6Support: true });
    expect(ipv6Support.status).toBe(400);
    const addedSubnet = await live.send(attachmentPath, 'PATCH', {
      subnetIds: { add: [otherSubnetId], remove: [] },
    });
    const addedAgain = await live.send(attachmentPath, 'PATCH', {
      subnetIds: { add: [otherSubnetId], remove: [] },
    });

    // Assert
    expect(
      [changedGateway, changedOption, addedSubnet, addedAgain].map(({ status }) => status),
    ).toEqual([204, 204, 204, 204]);
    expect(await describe()).toMatchObject({
      Description: gatewayBefore?.Description,
      Options: { ...gatewayBefore?.Options, VpnEcmpSupport: 'disable' },
    });
    const attachment = await describeAttachment();
    expect(attachment?.Options).toEqual({ ...attachmentBefore?.Options, DnsSupport: 'disable' });
    expect(attachment?.SubnetIds?.toSorted()).toEqual([subnetId, otherSubnetId].toSorted());
  });

  it('should change one setting of a mirror session and of a rule and keep the others', async () => {
    // Arrange
    const client = live.client();
    const vpcId = await live.createVpc('10.65.0.0/16');
    const SubnetId = await live.createSubnet(vpcId, '10.65.1.0/24');
    const interfaceIds: string[] = [];
    for (let count = 0; count < 2; count += 1) {
      const { NetworkInterface } = await client.send(
        new CreateNetworkInterfaceCommand({ SubnetId }),
      );
      const NetworkInterfaceId = NetworkInterface?.NetworkInterfaceId ?? '';
      live.onCleanup(() => client.send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId })));
      interfaceIds.push(NetworkInterfaceId);
    }
    const [NetworkInterfaceId, targetInterfaceId] = interfaceIds;
    const target = await client.send(
      new CreateTrafficMirrorTargetCommand({ NetworkInterfaceId: targetInterfaceId }),
    );
    const TrafficMirrorTargetId = target.TrafficMirrorTarget?.TrafficMirrorTargetId ?? '';
    live.onCleanup(() =>
      live.send(`vpc/traffic-mirror-targets/${TrafficMirrorTargetId}`, 'DELETE'),
    );
    const filter = await client.send(new CreateTrafficMirrorFilterCommand({}));
    const TrafficMirrorFilterId = filter.TrafficMirrorFilter?.TrafficMirrorFilterId ?? '';
    const filterPath = `vpc/traffic-mirror-filters/${TrafficMirrorFilterId}`;
    live.onCleanup(() => live.send(filterPath, 'DELETE'));
    const rule = await client.send(
      new CreateTrafficMirrorFilterRuleCommand({
        TrafficMirrorFilterId,
        TrafficDirection: 'ingress',
        RuleNumber: 100,
        RuleAction: 'accept',
        Protocol: 6,
        SourceCidrBlock: '10.0.0.0/8',
        SourcePortRange: { FromPort: 1024, ToPort: 2048 },
        DestinationCidrBlock: '0.0.0.0/0',
        DestinationPortRange: { FromPort: 443, ToPort: 443 },
        Description: 'web',
      }),
    );
    const ruleId = rule.TrafficMirrorFilterRule?.TrafficMirrorFilterRuleId ?? '';
    const session = await client.send(
      new CreateTrafficMirrorSessionCommand({
        NetworkInterfaceId,
        TrafficMirrorTargetId,
        TrafficMirrorFilterId,
        SessionNumber: 1,
        VirtualNetworkId: 7,
        PacketLength: 100,
        Description: 'all set',
      }),
    );
    const sessionBefore = session.TrafficMirrorSession;
    const sessionId = sessionBefore?.TrafficMirrorSessionId ?? '';
    const sessionPath = `vpc/traffic-mirror-sessions/${sessionId}`;
    live.onCleanup(() => live.send(sessionPath, 'DELETE'));

    // Act
    const changedSession = await live.send(sessionPath, 'PATCH', { sessionNumber: 2 });
    const changedRule = await live.send(`${filterPath}/rules/${ruleId}`, 'PATCH', {
      ruleAction: 'reject',
    });

    // Assert
    expect([changedSession.status, changedRule.status]).toEqual([204, 204]);
    const sessions = await client.send(
      new DescribeTrafficMirrorSessionsCommand({ TrafficMirrorSessionIds: [sessionId] }),
    );
    expect(sessions.TrafficMirrorSessions?.[0]).toEqual({ ...sessionBefore, SessionNumber: 2 });
    const filters = await client.send(
      new DescribeTrafficMirrorFiltersCommand({ TrafficMirrorFilterIds: [TrafficMirrorFilterId] }),
    );
    expect(filters.TrafficMirrorFilters?.[0]?.IngressFilterRules).toEqual([
      { ...rule.TrafficMirrorFilterRule, RuleAction: 'reject' },
    ]);

    // Ports typed for TCP are not saved on a rule that is ICMP by now
    await client.send(
      new ModifyTrafficMirrorFilterRuleCommand({
        TrafficMirrorFilterRuleId: ruleId,
        Protocol: 1,
        RemoveFields: ['source-port-range', 'destination-port-range'],
      }),
    );
    const late = await live.send(`${filterPath}/rules/${ruleId}`, 'PATCH', {
      destinationPortRange: { from: 8443, to: 8443 },
    });
    expect(late).toMatchObject({ status: 409, body: { error: { code: 'ChangedSinceOpened' } } });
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

    // Act
    const { status } = await live.send(path, 'PATCH', { description: 'Changed' });
    const described = await describe();
    await live.send(path, 'PATCH', { connectionLog: { logStreamName: 'staff' } });

    // Assert
    expect(status).toBe(204);
    expect(described).toMatchObject({ ...before, Description: 'Changed' });
    expect((await describe())?.ConnectionLogOptions).toEqual({
      ...before?.ConnectionLogOptions,
      CloudwatchLogStream: 'staff',
    });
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

    const withoutSubnet = await live.send(`vpc/endpoints/${id}`, 'PATCH', {
      subnetIds: { add: [], remove: [subnetId] },
    });

    // Assert
    expect(status).toBe(204);
    expect(withoutSubnet.status).toBe(400);
    const after = await describe();
    expect(after?.SubnetIds).toEqual([subnetId]);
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
              LogOptions: {
                CloudWatchLogOptions: {
                  LogEnabled: true,
                  LogGroupArn: 'arn:aws:logs:us-east-1:000000000000:log-group:/lc-vpc/edits',
                  LogOutputFormat: 'json',
                },
              },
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
      'PATCH',
      { dpdTimeoutSeconds: 60, activityLog: { outputFormat: 'text' } },
    );

    // Assert
    expect(status).toBe(204);
    const logs = tunnel?.LogOptions?.CloudWatchLogOptions;
    expect((await describe())?.Options?.TunnelOptions?.[0]).toEqual({
      ...tunnel,
      DpdTimeoutSeconds: 60,
      LogOptions: { CloudWatchLogOptions: { ...logs, LogOutputFormat: 'text' } },
    });
  });
});
