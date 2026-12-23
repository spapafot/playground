import {
  DescribeSecurityGroupRulesCommand,
  DescribeSecurityGroupsCommand,
  DescribeStaleSecurityGroupsCommand,
  DescribeVpcPeeringConnectionsCommand,
  EC2Client,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  type SecurityGroupRule,
  type VpcPeeringConnectionStateReasonCode,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSecurityGroupsRoutes } from './routes.js';

const GROUP_ID = 'sg-0000000000000000a';
const PEER_GROUP_ID = 'sg-0000000000000000b';
const VPC_ID = 'vpc-00000000000000001';
const PEER_VPC_ID = 'vpc-00000000000000002';

const ec2Mock = mockClient(EC2Client);
const routes = createSecurityGroupsRoutes(createTestContext());

const peerRule: SecurityGroupRule = {
  SecurityGroupRuleId: 'sgr-0000000000000000a',
  GroupId: GROUP_ID,
  IsEgress: true,
  IpProtocol: 'tcp',
  FromPort: 443,
  ToPort: 443,
  ReferencedGroupInfo: {
    GroupId: PEER_GROUP_ID,
    VpcId: PEER_VPC_ID,
    VpcPeeringConnectionId: 'pcx-0a',
  },
};

const localRule: SecurityGroupRule = {
  SecurityGroupRuleId: 'sgr-0000000000000000b',
  GroupId: GROUP_ID,
  IsEgress: false,
  IpProtocol: '-1',
  ReferencedGroupInfo: { GroupId: GROUP_ID },
};

function mockStaleGroup(input: {
  peeringStatus: VpcPeeringConnectionStateReasonCode;
  hasPeerGroup: boolean;
}) {
  ec2Mock.on(DescribeStaleSecurityGroupsCommand).resolves({
    StaleSecurityGroupSet: [{ GroupId: GROUP_ID, GroupName: 'web', VpcId: VPC_ID }],
  });
  ec2Mock
    .on(DescribeSecurityGroupRulesCommand)
    .resolves({ SecurityGroupRules: [peerRule, localRule] });
  ec2Mock.on(DescribeVpcPeeringConnectionsCommand).resolves({
    VpcPeeringConnections: [
      {
        VpcPeeringConnectionId: 'pcx-0a',
        RequesterVpcInfo: { VpcId: PEER_VPC_ID },
        AccepterVpcInfo: { VpcId: VPC_ID },
        Status: { Code: input.peeringStatus },
      },
    ],
  });
  ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
    SecurityGroups: input.hasPeerGroup ? [{ GroupId: PEER_GROUP_ID, GroupName: 'peer' }] : [],
  });
}

function listStaleRules() {
  return callRoutes(routes, `/stale-rules?vpcId=${VPC_ID}`);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 stale security group rules', () => {
  it('should list a rule whose peering connection was deleted, but not the local rules', async () => {
    // Arrange
    mockStaleGroup({ peeringStatus: 'deleted', hasPeerGroup: true });

    // Act
    const response = await listStaleRules();

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      staleRules: [
        expect.objectContaining({
          ruleId: 'sgr-0000000000000000a',
          direction: 'outbound',
          groupId: GROUP_ID,
          groupName: 'web',
          referencedGroupId: PEER_GROUP_ID,
          referencedGroupName: 'peer',
          peeringConnectionId: 'pcx-0a',
        }),
      ],
    });
  });

  it('should list a rule whose peer group was deleted while the peering is active', async () => {
    // Arrange
    mockStaleGroup({ peeringStatus: 'active', hasPeerGroup: false });

    // Act
    const response = await listStaleRules();

    // Assert
    expect(response.body).toEqual({
      staleRules: [expect.objectContaining({ ruleId: 'sgr-0000000000000000a' })],
    });
  });

  it.each(['provisioning', 'active'] as const)(
    'should leave out a rule that works over a peering connection in the state %s',
    async (peeringStatus) => {
      // Arrange
      mockStaleGroup({ peeringStatus, hasPeerGroup: true });

      // Act
      const response = await listStaleRules();

      // Assert
      expect(response.body).toEqual({ staleRules: [] });
    },
  );

  it('should ask for nothing else when the VPC has no stale groups', async () => {
    // Arrange
    ec2Mock.on(DescribeStaleSecurityGroupsCommand).resolves({ StaleSecurityGroupSet: [] });

    // Act
    const response = await listStaleRules();

    // Assert
    expect(response.body).toEqual({ staleRules: [] });
    expect(ec2Mock.calls()).toHaveLength(1);
  });

  it('should revoke rules by their IDs in the given direction only', async () => {
    // Arrange
    const ruleIds = ['sgr-0000000000000000a'];

    // Act
    const response = await callRoutes(routes, `/${GROUP_ID}/revoke-rules`, 'POST', {
      direction: 'outbound',
      ruleIds,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(RevokeSecurityGroupEgressCommand)[0]?.args[0].input).toEqual({
      GroupId: GROUP_ID,
      SecurityGroupRuleIds: ruleIds,
    });
    expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
  });
});
