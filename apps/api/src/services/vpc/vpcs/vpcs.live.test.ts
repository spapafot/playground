import {
  AcceptVpcPeeringConnectionCommand,
  AttachVpnGatewayCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateEgressOnlyInternetGatewayCommand,
  CreateFlowLogsCommand,
  CreateSecurityGroupCommand,
  CreateSubnetCommand,
  CreateVpcEndpointCommand,
  CreateVpcPeeringConnectionCommand,
  CreateVpnGatewayCommand,
  DeleteFlowLogsCommand,
  DeleteVpcEncryptionControlCommand,
  DeleteVpnGatewayCommand,
  DescribeAddressesCommand,
  DescribeEgressOnlyInternetGatewaysCommand,
  DescribeFlowLogsCommand,
  DescribeSecurityGroupsCommand,
  DescribeVpcEncryptionControlsCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpcsCommand,
  DescribeVpnGatewaysCommand,
  EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { WorkflowResult } from '../vpc-workflows/workflow-runner.js';
import type { VpcResourceMap } from './resource-map-service.js';
import type { VpcDetail, VpcSummary } from './vpcs-service.js';

// This area's live resources: lc-vpc-a- names, blocks from 10.200.0.0/16 to 10.219.0.0/16
const NAME_PREFIX = 'lc-vpc-a-live';
const VPC_ONLY_CIDR = '10.210.0.0/16';
const WORKFLOW_CIDR = '10.211.0.0/16';
const CONNECTED_CIDR = '10.212.0.0/16';
const CONNECTED_SUBNET_CIDR = '10.212.1.0/24';
const PEER_CIDR = '10.213.0.0/16';
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getSeedClient = clients.provider('vpc-vpcs-live', (baseConfig) => new EC2Client(baseConfig));
const getLoadBalancingClient = clients.provider(
  'vpc-vpcs-live-elb',
  (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
);
const createdVpcIds = new Set<string>();

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/vpc${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getVpc(vpcId: string): Promise<VpcDetail> {
  const response = await send(`/vpcs/${vpcId}`);
  expect(response.status).toBe(HTTP_OK);
  return ((await response.json()) as { vpc: VpcDetail }).vpc;
}

async function getResourceMap(vpcId: string): Promise<VpcResourceMap> {
  const response = await send(`/vpcs/${vpcId}/resource-map`);
  expect(response.status).toBe(HTTP_OK);
  return ((await response.json()) as { resourceMap: VpcResourceMap }).resourceMap;
}

async function createVpcOnly(cidrBlock: string): Promise<string> {
  const response = await send('/vpcs', 'POST', { name: uniqueName(NAME_PREFIX), cidrBlock });
  expect(response.status).toBe(HTTP_CREATED);
  const { vpc } = (await response.json()) as { vpc: VpcDetail };
  createdVpcIds.add(vpc.vpcId);
  return vpc.vpcId;
}

async function createSecurityGroup(vpcId: string): Promise<string> {
  const { GroupId = '' } = await getSeedClient().send(
    new CreateSecurityGroupCommand({
      GroupName: uniqueName(NAME_PREFIX),
      Description: 'lc-vpc-a live test',
      VpcId: vpcId,
    }),
  );
  return GroupId;
}

async function listEncryptionControlVpcIds(): Promise<string[]> {
  const output = await getSeedClient().send(new DescribeVpcEncryptionControlsCommand({}));
  return (output.VpcEncryptionControls ?? []).map((control) => control.VpcId ?? '');
}

afterAll(async () => {
  const client = getSeedClient();
  // The API's cascade removes everything inside each VPC; it refuses the default VPC anyway
  for (const vpcId of createdVpcIds) {
    try {
      await send(`/vpcs/${vpcId}`, 'DELETE');
    } catch {
      // Best effort: the sweep after the run finds what is left
    }
  }
  // NAT gateways keep their Elastic IPs; release the ones this file allocated
  const { Addresses = [] } = await client.send(new DescribeAddressesCommand({}));
  for (const address of Addresses) {
    const name = address.Tags?.find((tag) => tag.Key === 'Name')?.Value ?? '';
    if (name.startsWith(NAME_PREFIX)) {
      await client
        .send(new ReleaseAddressCommand({ AllocationId: address.AllocationId }))
        .catch(() => undefined);
    }
  }
  // A failed run can leave a control whose VPC is gone
  const { Vpcs = [] } = await client.send(new DescribeVpcsCommand({}));
  const liveVpcIds = new Set(Vpcs.map((vpc) => vpc.VpcId));
  const { VpcEncryptionControls = [] } = await client.send(
    new DescribeVpcEncryptionControlsCommand({}),
  );
  for (const control of VpcEncryptionControls) {
    if (control.VpcId && createdVpcIds.has(control.VpcId) && !liveVpcIds.has(control.VpcId)) {
      await client
        .send(
          new DeleteVpcEncryptionControlCommand({
            VpcEncryptionControlId: control.VpcEncryptionControlId,
          }),
        )
        .catch(() => undefined);
    }
  }
});

describeLive('VPCs against the emulator', () => {
  it('should create a "VPC only" VPC, change its settings and delete it with its control', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);

    // Act
    const created = await send('/vpcs', 'POST', {
      name,
      cidrBlock: VPC_ONLY_CIDR,
      amazonProvidedIpv6CidrBlock: true,
      encryptionControl: 'enforce',
      tags: [{ key: 'team', value: 'playground' }],
    });

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    const { vpc } = (await created.json()) as { vpc: VpcDetail };
    createdVpcIds.add(vpc.vpcId);
    expect(vpc).toMatchObject({
      name,
      cidrBlock: VPC_ONLY_CIDR,
      isDefault: false,
      tenancy: 'default',
      dnsResolution: true,
      dnsHostnames: false,
      networkAddressUsageMetrics: false,
      blockPublicAccess: 'off',
    });
    expect(vpc.encryptionControl?.mode).toBe('enforce');
    expect(vpc.ipv6CidrBlocks[0]).toMatchObject({
      networkBorderGroup: 'us-east-1',
      pool: 'Amazon',
    });
    expect(vpc.tags).toContainEqual({ key: 'team', value: 'playground' });
    expect(vpc.mainRouteTableId).toMatch(/^rtb-/);
    expect(vpc.mainNetworkAclId).toMatch(/^acl-/);

    // Act: hostnames and usage metrics on, then resolution and hostnames off in one save
    const turnedOn = await send(`/vpcs/${vpc.vpcId}/settings`, 'PATCH', {
      dnsHostnames: true,
      networkAddressUsageMetrics: true,
    });
    const turnedOff = await send(`/vpcs/${vpc.vpcId}/settings`, 'PATCH', {
      dnsResolution: false,
      dnsHostnames: false,
    });
    const refused = await send(`/vpcs/${vpc.vpcId}/settings`, 'PATCH', { dnsHostnames: true });

    // Assert
    expect([turnedOn.status, turnedOff.status, refused.status]).toEqual([
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
      HTTP_BAD_REQUEST,
    ]);
    expect(await getVpc(vpc.vpcId)).toMatchObject({
      dnsResolution: false,
      dnsHostnames: false,
      networkAddressUsageMetrics: true,
    });

    // Assert: the list shows it with its control, the map has only the main route table
    const list = (await (await send('/vpcs')).json()) as { vpcs: VpcSummary[] };
    expect(list.vpcs.find((item) => item.vpcId === vpc.vpcId)?.encryptionControl?.mode).toBe(
      'enforce',
    );
    const resourceMap = await getResourceMap(vpc.vpcId);
    expect(resourceMap.subnets).toEqual([]);
    // The emulator gives the main table only the IPv4 local route, even with an IPv6 block
    expect(resourceMap.routeTables).toEqual([
      expect.objectContaining({ routeTableId: vpc.mainRouteTableId, main: true, routeCount: 1 }),
    ]);

    // Act
    const deleted = await send(`/vpcs/${vpc.vpcId}`, 'DELETE');

    // Assert
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/vpcs/${vpc.vpcId}`)).status).toBe(HTTP_NOT_FOUND);
    expect(await listEncryptionControlVpcIds()).not.toContain(vpc.vpcId);
    createdVpcIds.delete(vpc.vpcId);
  });

  it('should run "VPC and more" with zonal NAT gateways and an S3 endpoint, then cascade', async () => {
    // Arrange
    const namePrefix = uniqueName(NAME_PREFIX);

    // Act
    const response = await send('/vpc-workflows', 'POST', {
      namePrefix,
      cidrBlock: WORKFLOW_CIDR,
      availabilityZones: ['us-east-1a', 'us-east-1b'],
      publicSubnetCidrs: ['10.211.0.0/20', '10.211.16.0/20'],
      privateSubnetCidrs: ['10.211.128.0/20', '10.211.144.0/20'],
      natGateways: 'zonal',
      vpcEndpoints: 's3-gateway',
      encryptionControl: 'monitor',
      dnsHostnames: true,
      dnsResolution: true,
      tags: [{ key: 'team', value: 'playground' }],
    });

    // Assert
    expect(response.status).toBe(HTTP_CREATED);
    const { workflow } = (await response.json()) as { workflow: WorkflowResult };
    if (workflow.vpcId) createdVpcIds.add(workflow.vpcId);
    expect(workflow.steps.filter((step) => step.status !== 'complete')).toEqual([]);
    expect(workflow.status).toBe('complete');
    const vpcId = workflow.vpcId ?? '';
    const vpc = await getVpc(vpcId);
    expect(vpc).toMatchObject({ name: `${namePrefix}-vpc`, dnsHostnames: true });
    expect(vpc.encryptionControl?.mode).toBe('monitor');

    // Assert: the map wires each private subnet through its table to its NAT gateway and S3
    const resourceMap = await getResourceMap(vpcId);
    expect(resourceMap.subnets.map((subnet) => subnet.name).sort()).toEqual(
      [
        `${namePrefix}-subnet-private1-us-east-1a`,
        `${namePrefix}-subnet-private2-us-east-1b`,
        `${namePrefix}-subnet-public1-us-east-1a`,
        `${namePrefix}-subnet-public2-us-east-1b`,
      ].sort(),
    );
    expect(resourceMap.subnets.every((subnet) => subnet.explicitRouteTable)).toBe(true);
    expect(resourceMap.routeTables).toHaveLength(4);
    const connectionTypes = resourceMap.connections.map((connection) => connection.type).sort();
    expect(connectionTypes).toEqual([
      'internet-gateway',
      'nat-gateway',
      'nat-gateway',
      'vpc-endpoint',
    ]);
    const privateTable = resourceMap.routeTables.find(
      (table) => table.name === `${namePrefix}-rtb-private1-us-east-1a`,
    );
    expect(privateTable?.connectionIds).toHaveLength(2);
    expect(privateTable?.connectionIds.some((id) => id.startsWith('nat-'))).toBe(true);
    expect(privateTable?.connectionIds.some((id) => id.startsWith('vpce-'))).toBe(true);
    expect(resourceMap.otherResources).toEqual({
      securityGroups: 0,
      networkAcls: 0,
      encryptionControls: 1,
      instanceConnectEndpoints: 0,
      flowLogs: 0,
    });

    // Act
    const deleted = await send(`/vpcs/${vpcId}`, 'DELETE');

    // Assert
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/vpcs/${vpcId}`)).status).toBe(HTTP_NOT_FOUND);
    expect(await listEncryptionControlVpcIds()).not.toContain(vpcId);
    createdVpcIds.delete(vpcId);
    const { Addresses = [] } = await getSeedClient().send(new DescribeAddressesCommand({}));
    const kept = Addresses.filter((address) =>
      (address.Tags ?? []).some((tag) => tag.Value?.startsWith(`${namePrefix}-eip-`)),
    );
    expect(kept.map((address) => address.AssociationId ?? null)).toEqual([null, null]);
  });

  it('should untangle a VPC from its gateways, peering, endpoints and flow logs', async () => {
    // Arrange: each of these either blocks DeleteVpc or outlives the VPC
    const client = getSeedClient();
    const vpcId = await createVpcOnly(CONNECTED_CIDR);
    const peerVpcId = await createVpcOnly(PEER_CIDR);
    const { Subnet } = await client.send(
      new CreateSubnetCommand({ VpcId: vpcId, CidrBlock: CONNECTED_SUBNET_CIDR }),
    );
    const subnetId = Subnet?.SubnetId ?? '';
    const { VpnGateway } = await client.send(new CreateVpnGatewayCommand({ Type: 'ipsec.1' }));
    const vpnGatewayId = VpnGateway?.VpnGatewayId ?? '';
    await client.send(new AttachVpnGatewayCommand({ VpcId: vpcId, VpnGatewayId: vpnGatewayId }));
    await client.send(new CreateEgressOnlyInternetGatewayCommand({ VpcId: vpcId }));
    await client.send(
      new CreateVpcEndpointCommand({
        VpcId: vpcId,
        ServiceName: 'com.amazonaws.us-east-1.sqs',
        VpcEndpointType: 'Interface',
        SubnetIds: [subnetId],
        PrivateDnsEnabled: false,
      }),
    );
    const { VpcPeeringConnection } = await client.send(
      new CreateVpcPeeringConnectionCommand({ VpcId: vpcId, PeerVpcId: peerVpcId }),
    );
    const peeringId = VpcPeeringConnection?.VpcPeeringConnectionId ?? '';
    const readPeeringStatus = async () => {
      const { VpcPeeringConnections = [] } = await client.send(
        new DescribeVpcPeeringConnectionsCommand({ VpcPeeringConnectionIds: [peeringId] }),
      );
      return VpcPeeringConnections[0]?.Status?.Code;
    };
    await expect.poll(readPeeringStatus).toBe('pending-acceptance');
    await client.send(new AcceptVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringId }));
    await expect.poll(readPeeringStatus).toBe('active');
    // Two groups that name each other, one that names itself, and one that the peer VPC names
    const [firstId, secondId, ownId] = [
      await createSecurityGroup(vpcId),
      await createSecurityGroup(vpcId),
      await createSecurityGroup(vpcId),
    ];
    const peerGroupId = await createSecurityGroup(peerVpcId);
    for (const [GroupId, named] of [
      [firstId, secondId],
      [secondId, firstId],
      [ownId, ownId],
      [peerGroupId, firstId],
    ] as const) {
      await client.send(
        new AuthorizeSecurityGroupIngressCommand({
          GroupId,
          IpPermissions: [{ IpProtocol: '-1', UserIdGroupPairs: [{ GroupId: named }] }],
        }),
      );
    }
    const { FlowLogIds = [] } = await client.send(
      new CreateFlowLogsCommand({
        ResourceIds: [subnetId],
        ResourceType: 'Subnet',
        TrafficType: 'ALL',
        LogGroupName: `${NAME_PREFIX}-flow-logs`,
        DeliverLogsPermissionArn: 'arn:aws:iam::000000000000:role/lc-vpc-a-live-flow-logs',
      }),
    );

    // Assert: the map counts them for the delete dialog
    const resourceMap = await getResourceMap(vpcId);
    expect(resourceMap.connections.map((connection) => connection.type).sort()).toEqual([
      'egress-only-internet-gateway',
      'peering-connection',
      'virtual-private-gateway',
      'vpc-endpoint',
    ]);
    expect(resourceMap.otherResources).toMatchObject({ flowLogs: 1 });
    expect(resourceMap.deletionBlockers).toEqual([]);

    // Act
    const deleted = await send(`/vpcs/${vpcId}`, 'DELETE');

    // Assert
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    createdVpcIds.delete(vpcId);
    const { VpnGateways = [] } = await client.send(
      new DescribeVpnGatewaysCommand({ VpnGatewayIds: [vpnGatewayId] }),
    );
    expect(
      VpnGateways[0]?.VpcAttachments?.map((attachment) => attachment.State) ?? [],
    ).not.toContain('attached');
    // The gateway is still usable: the emulator refuses this for one that lost its VPC
    await client.send(new DeleteVpnGatewayCommand({ VpnGatewayId: vpnGatewayId }));
    const { EgressOnlyInternetGateways = [] } = await client.send(
      new DescribeEgressOnlyInternetGatewaysCommand({}),
    );
    expect(
      EgressOnlyInternetGateways.flatMap((gateway) => gateway.Attachments ?? []).map(
        (attachment) => attachment.VpcId,
      ),
    ).not.toContain(vpcId);
    await expect.poll(readPeeringStatus).toBe('deleted');
    const { FlowLogs = [] } = await client.send(new DescribeFlowLogsCommand({}));
    const leftFlowLogs = FlowLogs.filter((flowLog) => FlowLogIds.includes(flowLog.FlowLogId ?? ''));
    if (leftFlowLogs.length > 0) {
      await client.send(new DeleteFlowLogsCommand({ FlowLogIds }));
    }
    expect(leftFlowLogs).toEqual([]);
    const { SecurityGroups: peerGroups = [] } = await client.send(
      new DescribeSecurityGroupsCommand({ GroupIds: [peerGroupId] }),
    );
    expect(peerGroups[0]?.IpPermissions?.[0]?.UserIdGroupPairs?.[0]?.GroupId).toBe(firstId);
  });

  it('should name the load balancer in a VPC and remove nothing', async () => {
    // Arrange
    const vpcId = await createVpcOnly(CONNECTED_CIDR);
    const { Subnet } = await getSeedClient().send(
      new CreateSubnetCommand({ VpcId: vpcId, CidrBlock: CONNECTED_SUBNET_CIDR }),
    );
    const loadBalancers = getLoadBalancingClient();
    const Name = uniqueName('lc-vpc-a');
    const { LoadBalancers = [] } = await loadBalancers.send(
      new CreateLoadBalancerCommand({
        Name,
        Type: 'network',
        Scheme: 'internal',
        Subnets: [Subnet?.SubnetId ?? ''],
      }),
    );

    // Act
    const refused = await send(`/vpcs/${vpcId}`, 'DELETE');
    const { subnets, deletionBlockers } = await getResourceMap(vpcId);
    await loadBalancers.send(
      new DeleteLoadBalancerCommand({ LoadBalancerArn: LoadBalancers[0]?.LoadBalancerArn }),
    );

    // Assert
    const message = `Delete the load balancers in this VPC first: ${Name}.`;
    expect(refused.status).toBe(HTTP_CONFLICT);
    expect(await refused.json()).toMatchObject({ error: { message } });
    expect(deletionBlockers).toEqual([message]);
    expect(subnets).toHaveLength(1);
    await expect.poll(async () => (await getResourceMap(vpcId)).deletionBlockers).toEqual([]);
  });

  it('should refuse a workflow whose subnets overlap before creating anything', async () => {
    // Arrange
    const namePrefix = uniqueName(NAME_PREFIX);

    // Act
    const response = await send('/vpc-workflows', 'POST', {
      namePrefix,
      cidrBlock: WORKFLOW_CIDR,
      availabilityZones: ['us-east-1a'],
      publicSubnetCidrs: ['10.211.0.0/20'],
      privateSubnetCidrs: ['10.211.0.0/24'],
    });

    // Assert
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    const { vpcs } = (await (await send('/vpcs')).json()) as { vpcs: VpcSummary[] };
    expect(vpcs.filter((vpc) => vpc.name === `${namePrefix}-vpc`)).toEqual([]);
  });
});
