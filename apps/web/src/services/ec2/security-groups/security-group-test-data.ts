import type { SecurityGroupDetail, SecurityGroupRule } from './security-group-types';

export const GROUP_ID = 'sg-0000000000000000a';
export const OTHER_GROUP_ID = 'sg-0000000000000000b';
export const VPC_ID = 'vpc-00000000000000001';
export const SECURITY_GROUPS_API = '/api/ec2/security-groups';

export function createRule(overrides: Partial<SecurityGroupRule> = {}): SecurityGroupRule {
  return {
    ruleId: 'sgr-00000000000000001',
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

export const allTrafficFromDefault = createRule({
  ruleId: 'sgr-00000000000000002',
  ipProtocol: '-1',
  fromPort: null,
  toPort: null,
  cidrIpv4: null,
  referencedGroupId: OTHER_GROUP_ID,
  referencedGroupName: 'default',
});

export const allTrafficOut = createRule({
  ruleId: 'sgr-00000000000000003',
  ipProtocol: '-1',
  fromPort: null,
  toPort: null,
  cidrIpv4: '0.0.0.0/0',
});

export function createGroup(overrides: Partial<SecurityGroupDetail> = {}): SecurityGroupDetail {
  return {
    groupId: GROUP_ID,
    groupName: 'web',
    name: 'web tier',
    description: 'Web servers',
    vpcId: VPC_ID,
    ownerId: '000000000000',
    arn: null,
    inboundRuleCount: 2,
    outboundRuleCount: 1,
    tags: [{ key: 'Name', value: 'web tier' }],
    inboundRules: [createRule(), allTrafficFromDefault],
    outboundRules: [allTrafficOut],
    ...overrides,
  };
}

export const networkLookups = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [
        {
          vpcId: VPC_ID,
          name: null,
          cidrBlock: '172.31.0.0/16',
          isDefault: true,
          state: 'available',
        },
      ],
    },
  },
  [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
    body: {
      securityGroups: [
        {
          groupId: OTHER_GROUP_ID,
          groupName: 'default',
          description: 'default VPC security group',
          vpcId: VPC_ID,
        },
      ],
    },
  },
  [`${SECURITY_GROUPS_API}/prefix-lists`]: {
    body: {
      prefixLists: [
        {
          prefixListId: 'pl-63a5400a',
          prefixListName: 'com.amazonaws.us-east-1.s3',
          addressFamily: 'IPv4',
        },
      ],
    },
  },
};
