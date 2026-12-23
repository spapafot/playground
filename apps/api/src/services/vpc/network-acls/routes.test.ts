import {
  CreateNetworkAclCommand,
  CreateNetworkAclEntryCommand,
  DeleteNetworkAclEntryCommand,
  DescribeNetworkAclsCommand,
  DescribeSubnetsCommand,
  EC2Client,
  type NetworkAcl,
  type NetworkAclEntry,
  ReplaceNetworkAclAssociationCommand,
  ReplaceNetworkAclEntryCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSubnetsRoutes } from '../subnets/routes.js';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createNetworkAclsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const ACL_ID = 'acl-0aaa';
const DEFAULT_ACL_ID = 'acl-0def';
const VPC_ID = 'vpc-0aaa';

const HTTP_RULE = {
  ruleNumber: 100,
  protocol: '6',
  action: 'allow',
  cidrBlock: '0.0.0.0/0',
  ipv6CidrBlock: null,
  portRange: { from: 80, to: 80 },
  icmp: null,
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createNetworkAclsRoutes(createTestContext()), path, method, body);
}

function entry(overrides: Partial<NetworkAclEntry> = {}): NetworkAclEntry {
  return {
    RuleNumber: 100,
    Protocol: '6',
    RuleAction: 'allow',
    Egress: false,
    CidrBlock: '0.0.0.0/0',
    PortRange: { From: 80, To: 80 },
    ...overrides,
  };
}

const DENY_REST = entry({
  RuleNumber: 32767,
  Protocol: '-1',
  RuleAction: 'deny',
  PortRange: {},
  IcmpTypeCode: {},
});

function acl(overrides: Partial<NetworkAcl> = {}): NetworkAcl {
  return {
    NetworkAclId: ACL_ID,
    VpcId: VPC_ID,
    IsDefault: false,
    OwnerId: '000000000000',
    Associations: [],
    Entries: [DENY_REST, entry()],
    Tags: [{ Key: 'Name', Value: 'web' }],
    ...overrides,
  };
}

function association(subnetId: string, networkAclId: string) {
  return {
    SubnetId: subnetId,
    NetworkAclId: networkAclId,
    NetworkAclAssociationId: `aclassoc-${subnetId}`,
  };
}

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.onAnyCommand().resolves({});
});

describe('GET /api/vpc/network-acls', () => {
  it('should split the rules by direction and sort them by number', async () => {
    // Arrange
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({
      NetworkAcls: [
        acl({
          Associations: [association('subnet-0aaa', ACL_ID)],
          Entries: [
            DENY_REST,
            entry(),
            entry({
              Egress: true,
              RuleNumber: 90,
              Protocol: '58',
              CidrBlock: undefined,
              Ipv6CidrBlock: '::/0',
              PortRange: undefined,
              IcmpTypeCode: { Type: -1, Code: -1 },
            }),
          ],
        }),
      ],
    });

    // Act
    const { status, body } = await call(`/?vpcId=${VPC_ID}`);

    // Assert
    expect(status).toBe(200);
    expect(body).toMatchObject({
      networkAcls: [
        {
          networkAclId: ACL_ID,
          name: 'web',
          isDefault: false,
          subnetIds: ['subnet-0aaa'],
          inboundRules: [
            HTTP_RULE,
            { ruleNumber: 32767, protocol: '-1', action: 'deny', portRange: null, icmp: null },
          ],
          outboundRules: [
            {
              ruleNumber: 90,
              ipv6CidrBlock: '::/0',
              cidrBlock: null,
              icmp: { type: -1, code: -1 },
            },
          ],
        },
      ],
    });
  });
});

describe('POST /api/vpc/network-acls', () => {
  it('should create the ACL with its name as a tag', async () => {
    // Arrange
    ec2Mock.on(CreateNetworkAclCommand).resolves({ NetworkAcl: acl() });

    // Act
    const { status, body } = await call('/', 'POST', { vpcId: VPC_ID, name: 'web' });

    // Assert
    expect(status).toBe(201);
    expect(body).toMatchObject({ networkAcl: { networkAclId: ACL_ID } });
    expect(ec2Mock.commandCalls(CreateNetworkAclCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      TagSpecifications: [{ ResourceType: 'network-acl', Tags: [{ Key: 'Name', Value: 'web' }] }],
    });
  });
});

describe('PUT /api/vpc/network-acls/:networkAclId/rules/:direction', () => {
  it('should replace changed rules, delete removed ones and create new ones', async () => {
    // Arrange
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({
      NetworkAcls: [
        acl({
          Entries: [
            entry(),
            entry({ RuleNumber: 110 }),
            entry({ RuleNumber: 120 }),
            entry({ RuleNumber: 130, Egress: true }),
            DENY_REST,
          ],
        }),
      ],
    });

    // Act
    const { status } = await call(`/${ACL_ID}/rules/inbound`, 'PUT', {
      rules: [
        HTTP_RULE,
        { ...HTTP_RULE, ruleNumber: 110, action: 'deny' },
        { ruleNumber: 200, protocol: '-1', action: 'allow', ipv6CidrBlock: '::/0' },
      ],
      previousRules: [
        HTTP_RULE,
        { ...HTTP_RULE, ruleNumber: 110 },
        { ...HTTP_RULE, ruleNumber: 120 },
      ],
    });

    // Assert
    expect(status).toBe(204);
    const replaced = ec2Mock.commandCalls(ReplaceNetworkAclEntryCommand);
    expect(replaced).toHaveLength(1);
    expect(replaced[0]?.args[0].input).toMatchObject({ RuleNumber: 110, RuleAction: 'deny' });
    const deleted = ec2Mock.commandCalls(DeleteNetworkAclEntryCommand);
    expect(deleted.map((sent) => sent.args[0].input)).toEqual([
      { NetworkAclId: ACL_ID, Egress: false, RuleNumber: 120 },
    ]);
    const created = ec2Mock.commandCalls(CreateNetworkAclEntryCommand);
    expect(created).toHaveLength(1);
    expect(created[0]?.args[0].input).toMatchObject({
      Egress: false,
      RuleNumber: 200,
      Protocol: '-1',
      Ipv6CidrBlock: '::/0',
    });
  });

  it.each([
    ['a number above the last one', { ...HTTP_RULE, ruleNumber: 32767 }],
    ['TCP without ports', { ...HTTP_RULE, portRange: null }],
    ['reversed ports', { ...HTTP_RULE, portRange: { from: 90, to: 80 } }],
    ['ICMP without a type', { ...HTTP_RULE, protocol: '1', portRange: null }],
    ['a protocol name', { ...HTTP_RULE, protocol: 'tcp' }],
    ['both address families', { ...HTTP_RULE, ipv6CidrBlock: '::/0' }],
  ])('should refuse %s', async (_case, rule) => {
    // Act
    const { status } = await call(`/${ACL_ID}/rules/inbound`, 'PUT', {
      rules: [rule],
      previousRules: [],
    });

    // Assert
    expect(status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should refuse two rules with one number', async () => {
    // Act
    const { status } = await call(`/${ACL_ID}/rules/outbound`, 'PUT', {
      rules: [HTTP_RULE, HTTP_RULE],
      previousRules: [],
    });

    // Assert
    expect(status).toBe(400);
  });

  it.each([
    ['added', [entry(), entry({ RuleNumber: 110 })]],
    ['changed', [entry({ PortRange: { From: 443, To: 443 } })]],
  ])('should answer 409 when a rule was %s after the page opened', async (_change, entries) => {
    // Arrange
    ec2Mock
      .on(DescribeNetworkAclsCommand)
      .resolves({ NetworkAcls: [acl({ Entries: [...entries, DENY_REST] })] });

    // Act
    const { status, body } = await call(`/${ACL_ID}/rules/inbound`, 'PUT', {
      rules: [],
      previousRules: [HTTP_RULE],
    });

    // Assert
    expect(status).toBe(409);
    expect(body).toMatchObject({
      error: {
        code: 'CHANGED_SINCE_OPENED',
        message: expect.stringContaining(`The inbound rules of ${ACL_ID} changed`) as string,
      },
    });
    expect(ec2Mock.commandCalls(DeleteNetworkAclEntryCommand)).toHaveLength(0);
  });

  it('should put the rules back when a later change fails', async () => {
    // Arrange
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({
      NetworkAcls: [acl({ Entries: [entry(), entry({ RuleNumber: 110 }), DENY_REST] })],
    });
    const limit = Object.assign(new Error('too many rules'), {
      name: 'NetworkAclEntryLimitExceeded',
      $metadata: { httpStatusCode: 400 },
    });
    ec2Mock.on(CreateNetworkAclEntryCommand, { RuleNumber: 200 }).rejects(limit);

    // Act
    const { status } = await call(`/${ACL_ID}/rules/inbound`, 'PUT', {
      rules: [
        { ...HTTP_RULE, action: 'deny' },
        { ...HTTP_RULE, ruleNumber: 200 },
      ],
      previousRules: [HTTP_RULE, { ...HTTP_RULE, ruleNumber: 110 }],
    });

    // Assert
    expect(status).toBe(400);
    expect(ec2Mock.commandCalls(CreateNetworkAclEntryCommand).at(-1)?.args[0].input).toMatchObject({
      RuleNumber: 110,
      RuleAction: 'allow',
    });
    expect(ec2Mock.commandCalls(ReplaceNetworkAclEntryCommand).at(-1)?.args[0].input).toMatchObject(
      { RuleNumber: 100, RuleAction: 'allow', PortRange: { From: 80, To: 80 } },
    );
  });
});

describe('PUT /api/vpc/network-acls/:networkAclId/subnet-associations', () => {
  const custom = acl({ Associations: [association('subnet-0aaa', ACL_ID)] });
  const fallback = acl({
    NetworkAclId: DEFAULT_ACL_ID,
    IsDefault: true,
    Associations: [association('subnet-0bbb', DEFAULT_ACL_ID)],
  });

  function mockAcls(target: NetworkAcl): void {
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({ NetworkAcls: [custom, fallback] });
    ec2Mock
      .on(DescribeNetworkAclsCommand, { NetworkAclIds: [target.NetworkAclId ?? ''] })
      .resolves({ NetworkAcls: [target] });
  }

  it('should move joining subnets in and leaving ones to the default ACL', async () => {
    // Arrange
    mockAcls(custom);

    // Act
    const { status } = await call(`/${ACL_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-0bbb'],
      previousSubnetIds: ['subnet-0aaa'],
    });

    // Assert
    expect(status).toBe(204);
    const moves = ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand);
    expect(moves.map((sent) => sent.args[0].input)).toEqual([
      { AssociationId: 'aclassoc-subnet-0bbb', NetworkAclId: ACL_ID },
      { AssociationId: 'aclassoc-subnet-0aaa', NetworkAclId: DEFAULT_ACL_ID },
    ]);
  });

  it('should refuse to clear a subnet of the default ACL', async () => {
    // Arrange
    mockAcls(fallback);

    // Act
    const { status } = await call(`/${DEFAULT_ACL_ID}/subnet-associations`, 'PUT', {
      subnetIds: [],
      previousSubnetIds: ['subnet-0bbb'],
    });

    // Assert
    expect(status).toBe(409);
    expect(ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand)).toHaveLength(0);
  });

  it('should change nothing when a subnet belongs to another VPC', async () => {
    // Arrange
    mockAcls(custom);

    // Act
    const { status } = await call(`/${ACL_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-0bbb', 'subnet-0eee'],
      previousSubnetIds: ['subnet-0aaa'],
    });

    // Assert
    expect(status).toBe(400);
    expect(ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand)).toHaveLength(0);
  });

  it('should answer 409 when a subnet joined the ACL after the page opened', async () => {
    // Arrange
    mockAcls(custom);

    // Act
    const { status } = await call(`/${ACL_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-0bbb'],
      previousSubnetIds: [],
    });

    // Assert
    expect(status).toBe(409);
    expect(ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand)).toHaveLength(0);
  });

  it('should move a subnet back when a later move fails', async () => {
    // Arrange
    mockAcls(custom);
    ec2Mock
      .on(ReplaceNetworkAclAssociationCommand)
      .resolves({ NewAssociationId: 'aclassoc-0moved' });
    ec2Mock
      .on(ReplaceNetworkAclAssociationCommand, { AssociationId: 'aclassoc-subnet-0aaa' })
      .rejects(new Error('failed'));

    // Act
    await call(`/${ACL_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-0bbb'],
      previousSubnetIds: ['subnet-0aaa'],
    });

    // Assert
    expect(ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand).at(-1)?.args[0].input).toEqual(
      { AssociationId: 'aclassoc-0moved', NetworkAclId: DEFAULT_ACL_ID },
    );
  });
});

describe('PUT /api/vpc/subnets/:subnetId/network-acl', () => {
  it('should replace the association of the subnet', async () => {
    // Arrange
    ec2Mock
      .on(DescribeSubnetsCommand)
      .resolves({ Subnets: [{ SubnetId: 'subnet-0aaa', VpcId: VPC_ID }] });
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({
      NetworkAcls: [acl({ Associations: [association('subnet-0aaa', ACL_ID)] })],
    });

    // Act
    const { status } = await callRoutes(
      createSubnetsRoutes(createTestContext()),
      '/subnet-0aaa/network-acl',
      'PUT',
      { networkAclId: DEFAULT_ACL_ID },
    );

    // Assert
    expect(status).toBe(204);
    expect(ec2Mock.commandCalls(ReplaceNetworkAclAssociationCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'aclassoc-subnet-0aaa',
      NetworkAclId: DEFAULT_ACL_ID,
    });
  });
});
