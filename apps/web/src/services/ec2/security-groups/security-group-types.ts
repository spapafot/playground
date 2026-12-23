/** Mirrors of the DTOs of /api/ec2/security-groups. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type RuleDirection = 'inbound' | 'outbound';

export interface SecurityGroupSummary {
  groupId: string;
  groupName: string;
  /** The "Name" tag, or null. */
  name: string | null;
  description: string;
  vpcId: string | null;
  ownerId: string | null;
  arn: string | null;
  /** Permission entries: one per source of a rule. */
  inboundRuleCount: number;
  outboundRuleCount: number;
  tags: Ec2Tag[];
}

/** Exactly one of the source fields is set. */
export interface SecurityGroupRule {
  ruleId: string;
  name: string | null;
  /** '-1' (all), 'tcp', 'udp', 'icmp', 'icmpv6' or a protocol number. */
  ipProtocol: string;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4: string | null;
  cidrIpv6: string | null;
  prefixListId: string | null;
  referencedGroupId: string | null;
  referencedGroupName: string | null;
  description: string | null;
  tags: Ec2Tag[];
}

/** A rule in the list of the rules of every group. */
export interface GroupRule extends SecurityGroupRule {
  groupId: string;
  direction: RuleDirection;
}

export interface SecurityGroupDetail extends SecurityGroupSummary {
  inboundRules: SecurityGroupRule[];
  outboundRules: SecurityGroupRule[];
}

/** A rule as the editors send it; without ruleId it is a new rule. */
export interface RuleInput {
  ruleId?: string;
  ipProtocol: string;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4?: string;
  cidrIpv6?: string;
  prefixListId?: string;
  referencedGroupId?: string;
  description?: string;
}

/** The rules of one direction as the editor has them, and as they were when it opened. */
export interface RulesEdit {
  rules: RuleInput[];
  loaded: SecurityGroupRule[];
}

/** A rule whose referenced group is deleted, or no longer reachable over VPC peering. */
export interface StaleRule extends SecurityGroupRule {
  direction: RuleDirection;
  groupId: string;
  groupName: string;
  peeringConnectionId: string | null;
}

/** A VPC, other than the group's own, whose resources can use the security group. */
export interface VpcAssociation {
  vpcId: string;
  vpcOwnerId: string | null;
  state: string | null;
  stateReason: string | null;
}

export type RelatedResourceType =
  | 'instance'
  | 'network-interface'
  | 'load-balancer'
  | 'classic-load-balancer'
  | 'launch-template'
  | 'security-group'
  | 'db-instance'
  | 'db-cluster'
  | 'db-proxy'
  | 'function'
  | 'ecs-service';

/** Something that uses a security group, or another group whose rules reference it. */
export interface RelatedResource {
  type: RelatedResourceType;
  /** The ID, or the name; "<cluster>/<service>" for an ECS service. */
  id: string;
  name: string | null;
}

/** What saving the rules would do; new rules have an empty ruleId. */
export interface RuleChanges {
  added: SecurityGroupRule[];
  modified: Array<{ before: SecurityGroupRule; after: SecurityGroupRule }>;
  deleted: SecurityGroupRule[];
}

export interface CreateSecurityGroupInput {
  groupName: string;
  description: string;
  vpcId?: string;
  inboundRules: RuleInput[];
  outboundRules: RuleInput[];
  tags: Ec2Tag[];
}

export interface PrefixListSummary {
  prefixListId: string;
  prefixListName: string;
  addressFamily: string | null;
}
