import {
  AcceptVpcPeeringConnectionCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  CreateVpcCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteSecurityGroupCommand,
  DeleteVpcCommand,
  DeleteVpcPeeringConnectionCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { StaleRuleSummary } from './stale-rules-service.js';

const NAME_PREFIX = 'lc-ec2-sg-vpcs';
const HTTP_NO_CONTENT = 204;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-security-group-vpcs-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdGroupIds: string[] = [];
const createdVpcIds: string[] = [];

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2/security-groups${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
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

afterAll(async () => {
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
});
