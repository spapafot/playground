/** Mirrors of the DTOs of /api/ec2/load-balancers. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type LoadBalancerType = 'application' | 'network' | 'gateway' | 'classic';
export type Elbv2LoadBalancerType = Exclude<LoadBalancerType, 'classic'>;
export type LoadBalancerScheme = 'internet-facing' | 'internal';

export interface LoadBalancerZone {
  zoneName: string;
  subnetId: string | null;
}

export interface LoadBalancerSummary {
  name: string;
  /** Classic Load Balancers have no ARN. */
  arn: string | null;
  type: LoadBalancerType;
  /** provisioning, active, active_impaired, failed; null for Classic. */
  state: string | null;
  stateReason: string | null;
  scheme: string | null;
  ipAddressType: string | null;
  vpcId: string | null;
  availabilityZones: LoadBalancerZone[];
  securityGroups: string[];
  dnsName: string | null;
  hostedZoneId: string | null;
  createdTime: string | null;
}

export interface ListenerTargetGroup {
  arn: string;
  name: string;
  weight: number | null;
}

export interface ListenerAction {
  type: string;
  targetGroups: ListenerTargetGroup[];
  redirect: {
    protocol: string | null;
    host: string | null;
    port: string | null;
    path: string | null;
    query: string | null;
    statusCode: string | null;
  } | null;
  fixedResponse: { statusCode: string | null; contentType: string | null } | null;
}

export interface ListenerSummary {
  listenerId: string;
  arn: string;
  protocol: string | null;
  port: number | null;
  defaultActions: ListenerAction[];
}

export interface RuleCondition {
  field: string;
  values: string[];
  headerName: string | null;
}

export interface RuleSummary {
  ruleId: string;
  arn: string;
  priority: string;
  isDefault: boolean;
  conditions: RuleCondition[];
  actions: ListenerAction[];
}

export interface KeyValueAttribute {
  key: string;
  value: string;
}

export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  subnetId: string | null;
  vpcId: string | null;
  privateIpAddress: string | null;
  publicIpAddress: string | null;
  securityGroups: Array<{ groupId: string; groupName: string }>;
  launchTime: string | null;
}

export interface ClassicListener {
  protocol: string;
  port: number;
  instanceProtocol: string;
  instancePort: number;
}

export interface ClassicHealthCheck {
  target: string;
  interval: number;
  timeout: number;
  unhealthyThreshold: number;
  healthyThreshold: number;
}

export interface ClassicLoadBalancerDetail extends LoadBalancerSummary {
  listeners: ClassicListener[];
  healthCheck: ClassicHealthCheck | null;
  instanceIds: string[];
}

export interface ClassicInstanceHealth {
  instanceId: string;
  state: string | null;
  reasonCode: string | null;
  description: string | null;
}

export interface ClassicAttributes {
  crossZoneLoadBalancing: boolean;
  connectionDraining: { enabled: boolean; timeout: number };
  idleTimeout: number;
}

export interface ListenerInput {
  protocol?: string;
  port?: number;
  targetGroupArn: string;
}

export interface CreateLoadBalancerInput {
  name: string;
  type: Elbv2LoadBalancerType;
  scheme?: LoadBalancerScheme;
  ipAddressType: 'ipv4';
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ListenerInput[];
  tags: Ec2Tag[];
}

export interface CreateClassicLoadBalancerInput {
  name: string;
  scheme: LoadBalancerScheme;
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ClassicListener[];
  healthCheck: ClassicHealthCheck;
  instanceIds: string[];
  attributes: Pick<ClassicAttributes, 'crossZoneLoadBalancing' | 'connectionDraining'>;
  tags: Ec2Tag[];
}

export interface CreateRuleInput {
  priority: number;
  pathPatterns: string[];
  targetGroupArn: string;
}
