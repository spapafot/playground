import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { SubnetSummary } from '../subnets/subnets-service.js';
import { createLiveVpcContext } from '../vpc-live-context.js';
import type { NetworkAclRule, NetworkAclSummary } from './network-acls-service.js';

const VPC_CIDR = '10.71.0.0/16';
const SUBNET_CIDRS = ['10.71.1.0/24', '10.71.2.0/24'] as const;

const live = createLiveVpcContext('network-acls');

function rule(overrides: Partial<NetworkAclRule>): NetworkAclRule {
  return {
    ruleNumber: 100,
    protocol: '6',
    action: 'allow',
    cidrBlock: '0.0.0.0/0',
    ipv6CidrBlock: null,
    portRange: { from: 80, to: 80 },
    icmp: null,
    ...overrides,
  };
}

const PING = rule({
  ruleNumber: 110,
  protocol: '1',
  portRange: null,
  icmp: { type: 8, code: 0 },
});
const GRE = rule({ ruleNumber: 120, protocol: '47', portRange: null, ipv6CidrBlock: null });

async function readAcl(networkAclId: string): Promise<NetworkAclSummary> {
  const { status, body } = await live.send<{ networkAcl: NetworkAclSummary }>(
    `vpc/network-acls/${networkAclId}`,
  );
  expect(status).toBe(200);
  return body.networkAcl;
}

async function createAcl(vpcId: string): Promise<NetworkAclSummary> {
  const { status, body } = await live.send<{ networkAcl: NetworkAclSummary }>(
    'vpc/network-acls',
    'POST',
    { vpcId, name: live.name() },
  );
  expect(status).toBe(201);
  return body.networkAcl;
}

/** The custom rules of one direction, without the final deny rule. */
function customRules(rules: readonly NetworkAclRule[]): NetworkAclRule[] {
  return rules.filter((candidate) => candidate.ruleNumber < 32_767);
}

describeLive('Network ACLs against the emulator', () => {
  it('should save rules as a difference and read them back', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const { networkAclId } = await createAcl(vpcId);
    const path = `vpc/network-acls/${networkAclId}/rules/inbound`;

    // Act
    const first = await live.send(path, 'PUT', {
      rules: [rule({}), PING, GRE],
      previousRules: [],
    });

    // Assert
    expect(first.status).toBe(204);
    expect(customRules((await readAcl(networkAclId)).inboundRules)).toEqual([rule({}), PING, GRE]);

    // Act: one changed, one removed, one new
    const changed = rule({ action: 'deny', portRange: { from: 1024, to: 65_535 } });
    const added = rule({ ruleNumber: 130, cidrBlock: null, ipv6CidrBlock: '::/0' });
    const second = await live.send(path, 'PUT', {
      rules: [changed, PING, added],
      previousRules: [rule({}), PING, GRE],
    });

    // Assert
    expect(second.status).toBe(204);
    const saved = await readAcl(networkAclId);
    expect(customRules(saved.inboundRules)).toEqual([changed, PING, added]);
    expect(customRules(saved.outboundRules)).toEqual([]);
  });

  it('should move subnets between ACLs and delete an unused one', async () => {
    // Arrange
    const vpcId = await live.createVpc(VPC_CIDR);
    const subnetIds = [
      await live.createSubnet(vpcId, SUBNET_CIDRS[0]),
      await live.createSubnet(vpcId, SUBNET_CIDRS[1]),
    ];
    const { networkAclId } = await createAcl(vpcId);
    const associations = `vpc/network-acls/${networkAclId}/subnet-associations`;

    // Act and assert: both join
    const joined = await live.send(associations, 'PUT', { subnetIds, previousSubnetIds: [] });
    expect(joined.status).toBe(204);
    expect((await readAcl(networkAclId)).subnetIds.sort()).toEqual([...subnetIds].sort());
    expect((await live.send(`vpc/network-acls/${networkAclId}`, 'DELETE')).status).toBe(409);

    // Act and assert: one leaves through the ACL, the other from the subnet's side
    const left = await live.send(associations, 'PUT', {
      subnetIds: [subnetIds[0]],
      previousSubnetIds: subnetIds,
    });
    expect(left.status).toBe(204);
    expect((await readAcl(networkAclId)).subnetIds).toEqual([subnetIds[0]]);
    const list = await live.send<{ networkAcls: NetworkAclSummary[] }>(
      `vpc/network-acls?vpcId=${vpcId}`,
    );
    const defaultAclId = list.body.networkAcls.find((acl) => acl.isDefault)?.networkAclId;
    const moved = await live.send(`vpc/subnets/${subnetIds[0]}/network-acl`, 'PUT', {
      networkAclId: defaultAclId,
    });
    expect(moved.status).toBe(204);
    const { body } = await live.send<{ subnet: SubnetSummary }>(`vpc/subnets/${subnetIds[0]}`);
    expect(body.subnet.networkAclId).toBe(defaultAclId);

    // Act and assert: an unused ACL can go, and is gone
    expect((await live.send(`vpc/network-acls/${networkAclId}`, 'DELETE')).status).toBe(204);
    expect((await live.send(`vpc/network-acls/${networkAclId}`)).status).toBe(404);
  });
});
