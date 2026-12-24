import {
  AssociateSecurityGroupVpcCommand,
  AuthorizeSecurityGroupEgressCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  DescribeSecurityGroupRulesCommand,
  DescribeSecurityGroupsCommand,
  DescribeSecurityGroupVpcAssociationsCommand,
  DisassociateSecurityGroupVpcCommand,
  EC2Client,
  ModifySecurityGroupRulesCommand,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  type SecurityGroupRule,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSecurityGroupsRoutes } from './routes.js';
import { planRuleChanges, type SecurityGroupRuleSummary } from './security-groups-service.js';

const GROUP_ID = 'sg-0000000000000000a';
const OTHER_GROUP_ID = 'sg-0000000000000000b';
const VPC_ID = 'vpc-00000000000000001';

const ec2Mock = mockClient(EC2Client);
const routes = createSecurityGroupsRoutes(createTestContext());

function ruleSummary(overrides: Partial<SecurityGroupRuleSummary>): SecurityGroupRuleSummary {
  return {
    ruleId: 'sgr-1',
    name: null,
    ipProtocol: 'tcp',
    fromPort: 22,
    toPort: 22,
    cidrIpv4: '10.0.0.0/8',
    cidrIpv6: null,
    prefixListId: null,
    referencedGroupId: null,
    referencedGroupName: null,
    description: null,
    tags: [],
    ...overrides,
  };
}

const defaultEgressRule: SecurityGroupRule = {
  SecurityGroupRuleId: 'sgr-0000000000000000e',
  GroupId: GROUP_ID,
  IsEgress: true,
  IpProtocol: '-1',
  FromPort: -1,
  ToPort: -1,
  CidrIpv4: '0.0.0.0/0',
};

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({});
  ec2Mock.on(AuthorizeSecurityGroupEgressCommand).resolves({});
});

describe('EC2 security groups routes', () => {
  describe('GET /', () => {
    it('should count one permission entry per source of each rule', async () => {
      // Arrange
      ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
        SecurityGroups: [
          {
            GroupId: GROUP_ID,
            GroupName: 'web',
            Description: 'Web servers',
            VpcId: VPC_ID,
            OwnerId: '000000000000',
            Tags: [{ Key: 'Name', Value: 'web tier' }],
            IpPermissions: [
              {
                IpProtocol: 'tcp',
                FromPort: 22,
                ToPort: 22,
                IpRanges: [{ CidrIp: '10.0.0.0/8' }, { CidrIp: '10.1.0.0/16' }],
                UserIdGroupPairs: [{ GroupId: OTHER_GROUP_ID }],
              },
            ],
            IpPermissionsEgress: [{ IpProtocol: '-1', IpRanges: [{ CidrIp: '0.0.0.0/0' }] }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        securityGroups: [
          {
            groupId: GROUP_ID,
            groupName: 'web',
            name: 'web tier',
            description: 'Web servers',
            vpcId: VPC_ID,
            ownerId: '000000000000',
            arn: null,
            inboundRuleCount: 3,
            outboundRuleCount: 1,
            tags: [{ key: 'Name', value: 'web tier' }],
          },
        ],
      });
    });
  });

  describe('GET /:groupId', () => {
    it('should split the rules by direction and name the referenced groups', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSecurityGroupsCommand, { GroupIds: [GROUP_ID] })
        .resolves({ SecurityGroups: [{ GroupId: GROUP_ID, GroupName: 'web' }] })
        .on(DescribeSecurityGroupsCommand, {
          Filters: [{ Name: 'group-id', Values: [OTHER_GROUP_ID] }],
        })
        .resolves({ SecurityGroups: [{ GroupId: OTHER_GROUP_ID, GroupName: 'default' }] });
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-0000000000000000c',
            IsEgress: false,
            IpProtocol: '-1',
            FromPort: -1,
            ToPort: -1,
            ReferencedGroupInfo: { GroupId: OTHER_GROUP_ID },
          },
          defaultEgressRule,
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}`);

      // Assert
      const body = response.body as {
        securityGroup: { inboundRules: unknown[]; outboundRules: unknown[] };
      };
      expect(body.securityGroup.inboundRules).toEqual([
        expect.objectContaining({
          ruleId: 'sgr-0000000000000000c',
          fromPort: null,
          referencedGroupId: OTHER_GROUP_ID,
          referencedGroupName: 'default',
        }),
      ]);
      expect(body.securityGroup.outboundRules).toEqual([
        expect.objectContaining({ ruleId: 'sgr-0000000000000000e', cidrIpv4: '0.0.0.0/0' }),
      ]);
    });

    it('should answer 404 when the emulator has no such group', async () => {
      // Arrange
      ec2Mock.on(DescribeSecurityGroupsCommand).rejects(
        Object.assign(new Error("The security group 'sg-0' does not exist"), {
          name: 'InvalidGroup.NotFound',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}`);

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('GET /rules', () => {
    it('should answer the rules of every group with the names of referenced groups', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSecurityGroupsCommand)
        .resolves({ SecurityGroups: [{ GroupId: OTHER_GROUP_ID, GroupName: 'default' }] });
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-0000000000000000c',
            GroupId: GROUP_ID,
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 443,
            ToPort: 443,
            ReferencedGroupInfo: { GroupId: OTHER_GROUP_ID },
          },
          { ...defaultEgressRule, GroupId: OTHER_GROUP_ID },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/rules');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          securityGroupRules: [
            expect.objectContaining({
              groupId: GROUP_ID,
              direction: 'inbound',
              ruleId: 'sgr-0000000000000000c',
              fromPort: 443,
              referencedGroupName: 'default',
            }),
            expect.objectContaining({
              groupId: OTHER_GROUP_ID,
              direction: 'outbound',
              cidrIpv4: '0.0.0.0/0',
            }),
          ],
        },
      });
      expect(ec2Mock.commandCalls(DescribeSecurityGroupRulesCommand)[0]?.args[0].input).toEqual({});
    });
  });

  describe('POST /', () => {
    it('should create the group, keep the default egress rule and authorize the inbound rules', async () => {
      // Arrange
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: GROUP_ID });
      ec2Mock
        .on(DescribeSecurityGroupRulesCommand)
        .resolves({ SecurityGroupRules: [defaultEgressRule] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        groupName: 'web',
        description: 'Web servers',
        vpcId: VPC_ID,
        inboundRules: [{ ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv6: '::/0' }],
        outboundRules: [{ ipProtocol: '-1', fromPort: null, toPort: null, cidrIpv4: '0.0.0.0/0' }],
        tags: [{ key: 'Name', value: 'web tier' }],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { securityGroup: { groupId: GROUP_ID } } });
      expect(ec2Mock.commandCalls(CreateSecurityGroupCommand)[0]?.args[0].input).toEqual({
        GroupName: 'web',
        Description: 'Web servers',
        VpcId: VPC_ID,
        TagSpecifications: [
          { ResourceType: 'security-group', Tags: [{ Key: 'Name', Value: 'web tier' }] },
        ],
      });
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        IpPermissions: [
          { IpProtocol: 'tcp', FromPort: 443, ToPort: 443, Ipv6Ranges: [{ CidrIpv6: '::/0' }] },
        ],
      });
      expect(ec2Mock.commandCalls(RevokeSecurityGroupEgressCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupEgressCommand)).toHaveLength(0);
    });

    it('should delete the new group when a rule is refused and pass the error on', async () => {
      // Arrange
      ec2Mock.on(CreateSecurityGroupCommand).resolves({ GroupId: GROUP_ID });
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({ SecurityGroupRules: [] });
      ec2Mock.on(AuthorizeSecurityGroupIngressCommand).rejects(
        Object.assign(new Error('CIDR block 10.0.0.0 is malformed'), {
          name: 'InvalidParameterValue',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        groupName: 'web',
        description: 'Web servers',
        inboundRules: [{ ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(DeleteSecurityGroupCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
      });
    });

    it('should refuse a name that starts with sg- before calling the emulator', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        groupName: 'sg-web',
        description: 'Web servers',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });

    it('should refuse a rule with two sources', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        groupName: 'web',
        description: 'Web servers',
        inboundRules: [
          {
            ipProtocol: 'tcp',
            fromPort: 22,
            toPort: 22,
            cidrIpv4: '10.0.0.0/8',
            referencedGroupId: OTHER_GROUP_ID,
          },
        ],
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('/:groupId/vpc-associations', () => {
    it('should list the VPCs that the group is associated with', async () => {
      // Arrange
      ec2Mock.on(DescribeSecurityGroupVpcAssociationsCommand).resolves({
        SecurityGroupVpcAssociations: [
          { GroupId: GROUP_ID, VpcId: VPC_ID, VpcOwnerId: '000000000000', State: 'associated' },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/vpc-associations`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          vpcAssociations: [
            {
              vpcId: VPC_ID,
              vpcOwnerId: '000000000000',
              state: 'associated',
              stateReason: null,
            },
          ],
        },
      });
    });

    it('should associate a VPC and answer its first state', async () => {
      // Arrange
      ec2Mock.on(AssociateSecurityGroupVpcCommand).resolves({ State: 'associating' });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/vpc-associations`, 'POST', {
        vpcId: VPC_ID,
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { vpcAssociation: { vpcId: VPC_ID, state: 'associating' } },
      });
      expect(ec2Mock.commandCalls(AssociateSecurityGroupVpcCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        VpcId: VPC_ID,
      });
    });

    it('should disassociate the VPC of the path', async () => {
      // Arrange
      ec2Mock.on(DisassociateSecurityGroupVpcCommand).resolves({ State: 'disassociating' });

      // Act
      const path = `/${GROUP_ID}/vpc-associations/${VPC_ID}`;
      const response = await callRoutes(routes, path, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisassociateSecurityGroupVpcCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        VpcId: VPC_ID,
      });
    });
  });

  describe('POST /:groupId/rule-changes', () => {
    it('should answer the changes that saving would make, and make none', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSecurityGroupsCommand)
        .resolves({ SecurityGroups: [{ GroupId: OTHER_GROUP_ID, GroupName: 'app' }] });
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-00000000000000022',
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            CidrIpv4: '10.0.0.0/8',
            Tags: [{ Key: 'Name', Value: 'office' }],
          },
          {
            SecurityGroupRuleId: 'sgr-00000000000000080',
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 80,
            ToPort: 80,
            CidrIpv4: '10.0.0.0/8',
          },
          defaultEgressRule,
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/rule-changes`, 'POST', {
        direction: 'inbound',
        loaded: [
          {
            ruleId: 'sgr-00000000000000022',
            ipProtocol: 'tcp',
            fromPort: 22,
            toPort: 22,
            cidrIpv4: '10.0.0.0/8',
          },
          {
            ruleId: 'sgr-00000000000000080',
            ipProtocol: 'tcp',
            fromPort: 80,
            toPort: 80,
            cidrIpv4: '10.0.0.0/8',
          },
        ],
        rules: [
          {
            ruleId: 'sgr-00000000000000022',
            ipProtocol: 'tcp',
            fromPort: 2222,
            toPort: 2222,
            cidrIpv4: '10.0.0.0/8',
          },
          { ipProtocol: '-1', fromPort: null, toPort: null, referencedGroupId: OTHER_GROUP_ID },
        ],
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ruleChanges: {
          added: [
            expect.objectContaining({
              ruleId: '',
              referencedGroupId: OTHER_GROUP_ID,
              referencedGroupName: 'app',
            }),
          ],
          modified: [
            {
              before: expect.objectContaining({ fromPort: 22, name: 'office' }),
              after: expect.objectContaining({
                ruleId: 'sgr-00000000000000022',
                fromPort: 2222,
                name: 'office',
              }),
            },
          ],
          deleted: [expect.objectContaining({ ruleId: 'sgr-00000000000000080' })],
        },
      });
      expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(ModifySecurityGroupRulesCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)).toHaveLength(0);
    });
  });

  describe('a CIDR block with host bits', () => {
    const rule = { ipProtocol: 'tcp', fromPort: 22, toPort: 22 };

    it('should show in the preview as it is saved', async () => {
      // Arrange
      ec2Mock
        .on(DescribeSecurityGroupsCommand)
        .resolves({ SecurityGroups: [{ GroupId: GROUP_ID }] });
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({ SecurityGroupRules: [] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/rule-changes`, 'POST', {
        direction: 'inbound',
        loaded: [],
        rules: [
          { ...rule, cidrIpv4: '10.50.0.7/16' },
          { ...rule, cidrIpv6: '2001:DB8::1/64' },
        ],
      });

      // Assert
      expect(response.body).toMatchObject({
        ruleChanges: { added: [{ cidrIpv4: '10.50.0.0/16' }, { cidrIpv6: '2001:db8::/64' }] },
      });
    });

    it('should be the same rule as the one that EC2 stored', async () => {
      // Arrange
      const stored = { ...rule, ruleId: 'sgr-00000000000000022', cidrIpv4: '10.50.0.0/16' };
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: stored.ruleId,
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            CidrIpv4: stored.cidrIpv4,
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/inbound-rules`, 'PUT', {
        loaded: [stored],
        rules: [{ ...rule, cidrIpv4: '10.50.0.7/16' }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
    });
  });

  describe('PUT /:groupId/inbound-rules', () => {
    it('should revoke removed rules, modify changed ones and authorize new ones', async () => {
      // Arrange
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-00000000000000022',
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
            CidrIpv4: '10.0.0.0/8',
          },
          {
            SecurityGroupRuleId: 'sgr-00000000000000080',
            IsEgress: false,
            IpProtocol: 'tcp',
            FromPort: 80,
            ToPort: 80,
            CidrIpv4: '10.0.0.0/8',
          },
          defaultEgressRule,
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/inbound-rules`, 'PUT', {
        loaded: [
          {
            ruleId: 'sgr-00000000000000022',
            ipProtocol: 'tcp',
            fromPort: 22,
            toPort: 22,
            cidrIpv4: '10.0.0.0/8',
          },
          {
            ruleId: 'sgr-00000000000000080',
            ipProtocol: 'tcp',
            fromPort: 80,
            toPort: 80,
            cidrIpv4: '10.0.0.0/8',
          },
        ],
        rules: [
          {
            ruleId: 'sgr-00000000000000022',
            ipProtocol: 'tcp',
            fromPort: 2222,
            toPort: 2222,
            cidrIpv4: '10.0.0.0/8',
            description: 'moved',
          },
          { ipProtocol: 'icmp', fromPort: -1, toPort: -1, prefixListId: 'pl-0abc' },
        ],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        SecurityGroupRuleIds: ['sgr-00000000000000080'],
      });
      expect(ec2Mock.commandCalls(ModifySecurityGroupRulesCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        SecurityGroupRules: [
          {
            SecurityGroupRuleId: 'sgr-00000000000000022',
            SecurityGroupRule: {
              IpProtocol: 'tcp',
              FromPort: 2222,
              ToPort: 2222,
              CidrIpv4: '10.0.0.0/8',
              Description: 'moved',
            },
          },
        ],
      });
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)[0]?.args[0].input).toEqual({
        GroupId: GROUP_ID,
        IpPermissions: [
          {
            IpProtocol: 'icmp',
            FromPort: -1,
            ToPort: -1,
            PrefixListIds: [{ PrefixListId: 'pl-0abc' }],
          },
        ],
      });
    });

    describe('with the rules that the page started from', () => {
      const ssh = {
        ruleId: 'sgr-00000000000000022',
        ipProtocol: 'tcp',
        fromPort: 22,
        toPort: 22,
        cidrIpv4: '10.0.0.0/8',
      };
      const http = { ...ssh, ruleId: 'sgr-00000000000000080', fromPort: 80, toPort: 80 };
      const newRule = { ipProtocol: 'tcp', fromPort: 443, toPort: 443, cidrIpv4: '10.0.0.0/8' };

      function described(rule: typeof ssh) {
        return {
          SecurityGroupRuleId: rule.ruleId,
          IsEgress: false,
          IpProtocol: rule.ipProtocol,
          FromPort: rule.fromPort,
          ToPort: rule.toPort,
          CidrIpv4: rule.cidrIpv4,
        };
      }

      function save(loaded: object[], rules: object[]) {
        return callRoutes(routes, `/${GROUP_ID}/inbound-rules`, 'PUT', { loaded, rules });
      }

      it('should leave a rule alone that was added after the page loaded', async () => {
        // Arrange
        ec2Mock
          .on(DescribeSecurityGroupRulesCommand)
          .resolves({ SecurityGroupRules: [described(ssh), described(http)] });

        // Act
        const response = await save([ssh], [ssh, newRule]);

        // Assert
        expect(response.status).toBe(204);
        expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
        expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)).toHaveLength(1);
      });

      it('should answer 409 and change nothing when an edited rule changed elsewhere', async () => {
        // Arrange
        ec2Mock
          .on(DescribeSecurityGroupRulesCommand)
          .resolves({ SecurityGroupRules: [described({ ...ssh, cidrIpv4: '10.9.0.0/16' })] });

        // Act
        const responses = [
          await save([ssh], [{ ...ssh, fromPort: 2222, toPort: 2222 }, newRule]),
          await save([ssh], []),
        ];

        // Assert
        for (const response of responses) {
          expect(response).toEqual({
            status: 409,
            body: {
              error: {
                code: 'ChangedSinceOpened',
                message: `The inbound rules of ${GROUP_ID} changed since you opened this page. Nothing was saved. Open the page again to see the current state.`,
              },
            },
          });
        }
        expect(ec2Mock.commandCalls(ModifySecurityGroupRulesCommand)).toHaveLength(0);
        expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
        expect(ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)).toHaveLength(0);
      });

      it('should undo the changed rules and delete none when a new rule is refused', async () => {
        // Arrange
        ec2Mock
          .on(DescribeSecurityGroupRulesCommand)
          .resolves({ SecurityGroupRules: [described(ssh), described(http)] });
        ec2Mock.on(AuthorizeSecurityGroupIngressCommand).rejects(
          Object.assign(new Error('The maximum number of rules has been reached.'), {
            name: 'RulesPerSecurityGroupLimitExceeded',
            $metadata: { httpStatusCode: 400 },
          }),
        );

        // Act
        const response = await save(
          [ssh, http],
          [{ ...ssh, fromPort: 2222, toPort: 2222 }, newRule],
        );

        // Assert
        expect(response.body).toMatchObject({
          error: {
            message:
              'The maximum number of rules has been reached. Save the deleted rules first, then add the new ones.',
          },
        });
        expect(ec2Mock.commandCalls(RevokeSecurityGroupIngressCommand)).toHaveLength(0);
        expect(
          ec2Mock
            .commandCalls(ModifySecurityGroupRulesCommand)
            .map((call) => call.args[0].input.SecurityGroupRules?.[0]?.SecurityGroupRule?.FromPort),
        ).toEqual([2222, 22]);
      });

      it('should report the refusal and try every undo step when one of them fails', async () => {
        // Arrange
        ec2Mock
          .on(DescribeSecurityGroupRulesCommand)
          .resolves({ SecurityGroupRules: [described(ssh), described(http)] });
        ec2Mock
          .on(AuthorizeSecurityGroupIngressCommand)
          .resolves({ SecurityGroupRules: [{ SecurityGroupRuleId: 'sgr-0a' }] });
        ec2Mock
          .on(RevokeSecurityGroupIngressCommand)
          .rejectsOnce(new Error('The deletion was refused.'))
          .rejects(new Error('The undo was refused.'));

        // Act
        const response = await save(
          [ssh, http],
          [{ ...ssh, fromPort: 2222, toPort: 2222 }, newRule],
        );

        // Assert
        expect(response.body).toMatchObject({
          error: {
            message: `The deletion was refused. Some of the changes could not be undone and stayed. Check the inbound rules of ${GROUP_ID} before you save again.`,
          },
        });
        expect(
          ec2Mock
            .commandCalls(ModifySecurityGroupRulesCommand)
            .map((call) => call.args[0].input.SecurityGroupRules?.[0]?.SecurityGroupRule?.FromPort),
        ).toEqual([2222, 22]);
      });

      it('should take the new rules back when the deletion is refused', async () => {
        // Arrange
        ec2Mock
          .on(DescribeSecurityGroupRulesCommand)
          .resolves({ SecurityGroupRules: [described(ssh)] });
        ec2Mock
          .on(AuthorizeSecurityGroupIngressCommand)
          .resolves({ SecurityGroupRules: [{ SecurityGroupRuleId: 'sgr-0a' }] });
        ec2Mock
          .on(RevokeSecurityGroupIngressCommand)
          .rejectsOnce(new Error('refused'))
          .resolves({});

        // Act
        const response = await save([ssh], [newRule]);

        // Assert
        expect(response.status).toBe(500);
        expect(
          ec2Mock
            .commandCalls(RevokeSecurityGroupIngressCommand)
            .map((call) => call.args[0].input.SecurityGroupRuleIds),
        ).toEqual([[ssh.ruleId], ['sgr-0a']]);
      });
    });

    it.each(['inbound-rules', 'outbound-rules'])(
      'should refuse %s without the rules that the page started from',
      async (path) => {
        // Act
        const response = await callRoutes(routes, `/${GROUP_ID}/${path}`, 'PUT', { rules: [] });

        // Assert
        expect(response.status).toBe(400);
        expect(ec2Mock.calls()).toHaveLength(0);
      },
    );

    describe('with many rules', () => {
      const inputs = (count: number) =>
        Array.from({ length: count }, (_unused, index) => ({
          ipProtocol: 'tcp',
          fromPort: 1000 + index,
          toPort: 1000 + index,
          ...(index < 60 ? { cidrIpv4: '10.0.0.0/8' } : { cidrIpv6: '::/0' }),
        }));

      it('should leave it to EC2 to count the IPv4 and the IPv6 rules', async () => {
        // Arrange
        ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({ SecurityGroupRules: [] });
        ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({ SecurityGroupRules: [] });

        // Act
        const response = await callRoutes(routes, `/${GROUP_ID}/inbound-rules`, 'PUT', {
          loaded: [],
          rules: inputs(61),
        });

        // Assert
        expect(response.status).toBe(204);
      });

      it('should name the limit when there are more rules than EC2 can ever take', async () => {
        // Act
        const response = await callRoutes(routes, `/${GROUP_ID}/inbound-rules`, 'PUT', {
          loaded: [],
          rules: inputs(121),
        });

        // Assert
        expect(response).toMatchObject({
          status: 400,
          body: {
            error: {
              message:
                'rules: A security group can have up to 60 rules for IPv4 and 60 for IPv6 in each direction',
            },
          },
        });
      });
    });

    it('should change nothing when the rules are unchanged', async () => {
      // Arrange
      const defaultEgressInput = {
        ruleId: 'sgr-0000000000000000e',
        ipProtocol: '-1',
        fromPort: null,
        toPort: null,
        cidrIpv4: '0.0.0.0/0',
      };
      ec2Mock.on(DescribeSecurityGroupRulesCommand).resolves({
        SecurityGroupRules: [defaultEgressRule],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}/outbound-rules`, 'PUT', {
        loaded: [defaultEgressInput],
        rules: [defaultEgressInput],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(RevokeSecurityGroupEgressCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(ModifySecurityGroupRulesCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(AuthorizeSecurityGroupEgressCommand)).toHaveLength(0);
    });
  });

  describe('DELETE /:groupId', () => {
    it('should answer 409 with the message while the group is in use', async () => {
      // Arrange
      ec2Mock.on(DeleteSecurityGroupCommand).rejects(
        Object.assign(new Error(`resource ${GROUP_ID} has a dependent object`), {
          name: 'DependencyViolation',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${GROUP_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'DependencyViolation',
            message: `resource ${GROUP_ID} has a dependent object`,
          },
        },
      });
    });
  });
});

describe('planRuleChanges', () => {
  it('should revoke and re-authorize a rule whose source kind changed', () => {
    // Arrange
    const current = [ruleSummary({ ruleId: 'sgr-1' })];

    // Act
    const changes = planRuleChanges(current, [
      { ruleId: 'sgr-1', ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv6: '::/0' },
    ]);

    // Assert
    expect(changes).toEqual({
      revokeRuleIds: ['sgr-1'],
      modify: [],
      authorize: [
        { ruleId: 'sgr-1', ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv6: '::/0' },
      ],
    });
  });

  it('should reuse a removed rule that a new rule matches instead of revoking it', () => {
    // Arrange
    const current = [ruleSummary({ ruleId: 'sgr-1', description: 'old' })];

    // Act
    const changes = planRuleChanges(current, [
      { ipProtocol: 'TCP', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8', description: 'new' },
    ]);

    // Assert
    expect(changes.revokeRuleIds).toEqual([]);
    expect(changes.authorize).toEqual([]);
    expect(changes.modify.map((change) => change.ruleId)).toEqual(['sgr-1']);
  });

  it('should keep a removed rule that a changed rule now matches, and revoke the other', () => {
    // Arrange
    const current = [
      ruleSummary({ ruleId: 'sgr-1' }),
      ruleSummary({ ruleId: 'sgr-2', fromPort: 80, toPort: 80 }),
    ];

    // Act
    const changes = planRuleChanges(current, [
      { ruleId: 'sgr-2', ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' },
    ]);

    // Assert
    expect(changes).toEqual({ revokeRuleIds: ['sgr-2'], modify: [], authorize: [] });
  });

  it('should let a rule take the target of one that takes the place of a removed rule', () => {
    // Arrange
    const ruleAt = (ruleId: string, port: number) =>
      ruleSummary({ ruleId, fromPort: port, toPort: port });
    const current = [ruleAt('sgr-1', 1), ruleAt('sgr-2', 2), ruleAt('sgr-3', 3)];
    const input = { ipProtocol: 'tcp', cidrIpv4: '10.0.0.0/8' };

    // Act
    const changes = planRuleChanges(current, [
      { ...input, ruleId: 'sgr-3', fromPort: 1, toPort: 1 },
      { ...input, ruleId: 'sgr-1', fromPort: 2, toPort: 2 },
    ]);

    // Assert
    expect(changes).toEqual({ revokeRuleIds: ['sgr-3'], modify: [], authorize: [] });
  });

  it('should treat the ports of an all-traffic rule as irrelevant', () => {
    // Arrange
    const current = [
      ruleSummary({ ruleId: 'sgr-1', ipProtocol: '-1', fromPort: null, toPort: null }),
    ];

    // Act
    const changes = planRuleChanges(current, [
      { ruleId: 'sgr-1', ipProtocol: '-1', fromPort: -1, toPort: -1, cidrIpv4: '10.0.0.0/8' },
    ]);

    // Assert
    expect(changes).toEqual({ revokeRuleIds: [], modify: [], authorize: [] });
  });
});
