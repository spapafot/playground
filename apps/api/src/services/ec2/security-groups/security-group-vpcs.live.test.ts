import {
  AcceptVpcPeeringConnectionCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DeleteVpcPeeringConnectionCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { SecurityGroupOption } from '../network/network-service.js';
import type { StaleRuleSummary } from './stale-rules-service.js';
import type { VpcAssociationSummary } from './vpc-associations-service.js';

const NAME_PREFIX = 'lc-ec2-sg-vpcs';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const WAIT_MS = 10_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-security-group-vpcs-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdGroupIds: string[] = [];
const createdVpcIds: string[] = [];
const createdSubnetIds: string[] = [];

async function sendEc2(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

function send(path: string, method = 'GET', body?: unknown) {
  return sendEc2(`/security-groups${path}`, method, body);
}

async function createVpc(cidrBlock: string): Promise<string> {
  const { Vpc } = await getSeedClient().send(new CreateVpcCommand({ CidrBlock: cidrBlock }));
  const vpcId = Vpc?.VpcId ?? '';
  createdVpcIds.push(vpcId);
  return vpcId;
}

async function createGroup(vpcId: string): Promise<string> {
  const { GroupId = '' } = await getSeedClient().send(
    new CreateSecurityGroupCommand({
      GroupName: uniqueName(NAME_PREFIX),
      Description: 'Playground live test',
      VpcId: vpcId,
    }),
  );
  createdGroupIds.push(GroupId);
  return GroupId;
}

async function listStaleRules(vpcId: string): Promise<StaleRuleSummary[]> {
  const { status, body } = await send(`/stale-rules?vpcId=${vpcId}`);
  expect(status).toBe(200);
  return (body as { staleRules: StaleRuleSummary[] }).staleRules;
}

async function listAssociations(groupId: string): Promise<VpcAssociationSummary[]> {
  const { status, body } = await send(`/${groupId}/vpc-associations`);
  expect(status).toBe(200);
  return (body as { vpcAssociations: VpcAssociationSummary[] }).vpcAssociations;
}

async function listPickerGroupIds(vpcId: string): Promise<string[]> {
  const { body } = await sendEc2(`/network/security-groups?vpcId=${vpcId}`);
  return (body as { securityGroups: SecurityGroupOption[] }).securityGroups.map(
    (group) => group.groupId,
  );
}

afterAll(async () => {
  for (const subnetId of createdSubnetIds) {
    await getSeedClient()
      .send(new DeleteSubnetCommand({ SubnetId: subnetId }))
      .catch(() => undefined);
  }
  for (const groupId of createdGroupIds) {
    await getSeedClient()
      .send(new DeleteSecurityGroupCommand({ GroupId: groupId }))
      .catch(() => undefined);
  }
  for (const vpcId of createdVpcIds) {
    await getSeedClient()
      .send(new DeleteVpcCommand({ VpcId: vpcId }))
      .catch(() => undefined);
  }
});

describeLive('EC2 security groups across VPCs against the emulator', () => {
  it('should list a rule as stale once its peering connection is deleted, and delete it', async () => {
    // Arrange
    const client = getSeedClient();
    const vpcId = await createVpc('10.71.0.0/16');
    const peerVpcId = await createVpc('10.72.0.0/16');
    const groupId = await createGroup(vpcId);
    const peerGroupId = await createGroup(peerVpcId);
    const { VpcPeeringConnection } = await client.send(
      new CreateVpcPeeringConnectionCommand({ VpcId: vpcId, PeerVpcId: peerVpcId }),
    );
    const peeringConnectionId = VpcPeeringConnection?.VpcPeeringConnectionId;
    await client.send(
      new AcceptVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringConnectionId }),
    );
    await client.send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: groupId,
        IpPermissions: [
          {
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            UserIdGroupPairs: [
              { GroupId: peerGroupId, VpcPeeringConnectionId: peeringConnectionId },
            ],
          },
        ],
      }),
    );
    expect(await listStaleRules(vpcId)).toEqual([]);

    // Act
    await client.send(
      new DeleteVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringConnectionId }),
    );
    const staleRules = await listStaleRules(vpcId);
    const response = await send(`/${groupId}/revoke-rules`, 'POST', {
      direction: 'inbound',
      ruleIds: staleRules.map((rule) => rule.ruleId),
    });

    // Assert
    expect(staleRules).toEqual([
      expect.objectContaining({
        groupId,
        direction: 'inbound',
        fromPort: 22,
        referencedGroupId: peerGroupId,
        peeringConnectionId,
      }),
    ]);
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(await listStaleRules(vpcId)).toEqual([]);
  });

  it('should let an interface of an associated VPC use the group until it is disassociated', async () => {
    // Arrange
    const vpcId = await createVpc('10.73.0.0/16');
    const otherVpcId = await createVpc('10.74.0.0/16');
    const groupId = await createGroup(vpcId);
    const { Subnet } = await getSeedClient().send(
      new CreateSubnetCommand({ VpcId: otherVpcId, CidrBlock: '10.74.0.0/24' }),
    );
    const subnetId = Subnet?.SubnetId ?? '';
    createdSubnetIds.push(subnetId);
    const interfaceInput = { subnetId, groupIds: [groupId], tags: [] };
    const tooEarly = await sendEc2('/network-interfaces', 'POST', interfaceInput);
    expect(tooEarly.body).toMatchObject({ error: { code: 'InvalidGroup.NotFound' } });
    expect(await listPickerGroupIds(otherVpcId)).not.toContain(groupId);

    // Act
    const associated = await send(`/${groupId}/vpc-associations`, 'POST', { vpcId: otherVpcId });
    await vi.waitFor(
      async () =>
        expect(await listAssociations(groupId)).toEqual([
          expect.objectContaining({ vpcId: otherVpcId, state: 'associated' }),
        ]),
      WAIT_MS,
    );
    const created = await sendEc2('/network-interfaces', 'POST', interfaceInput);
    const pickerGroupIds = await listPickerGroupIds(otherVpcId);
    const refused = await send(`/${groupId}/vpc-associations/${otherVpcId}`, 'DELETE');

    // Assert
    expect(associated.status).toBe(HTTP_CREATED);
    expect(created.status).toBe(HTTP_CREATED);
    expect(pickerGroupIds).toContain(groupId);
    expect(refused.body).toMatchObject({ error: { code: 'SecurityGroupVpcAssociationInUse' } });
    const { networkInterface } = created.body as {
      networkInterface: { networkInterfaceId: string };
    };
    await sendEc2(`/network-interfaces/${networkInterface.networkInterfaceId}`, 'DELETE');
    const response = await send(`/${groupId}/vpc-associations/${otherVpcId}`, 'DELETE');
    expect(response.status).toBe(HTTP_NO_CONTENT);
    await vi.waitFor(async () => expect(await listAssociations(groupId)).toEqual([]), WAIT_MS);
  });
});
