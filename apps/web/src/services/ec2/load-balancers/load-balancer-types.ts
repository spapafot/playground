/** Mirrors of the DTOs of /api/ec2/load-balancers. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type LoadBalancerType = 'application' | 'network' | 'gateway' | 'classic';
export type Elbv2LoadBalancerType = Exclude<LoadBalancerType, 'classic'>;
export type LoadBalancerScheme = 'internet-facing' | 'internal';
export type LoadBalancerIpAddressType = 'ipv4' | 'dualstack' | 'dualstack-without-public-ipv4';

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
  /** How long a client keeps its target group; null when stickiness is off. */
  stickinessSeconds: number | null;
  redirect: {
    protocol: string | null;
    host: string | null;
    port: string | null;
    path: string | null;
    query: string | null;
    statusCode: string | null;
  } | null;
  fixedResponse: {
    statusCode: string | null;
    contentType: string | null;
    messageBody: string | null;
  } | null;
}

export interface MutualAuthentication {
  /** off, passthrough or verify */
  mode: string;
  trustStoreArn: string | null;
  ignoreClientCertificateExpiry: boolean;
  advertiseTrustStoreCaNames: boolean;
}

export interface ListenerSummary {
  listenerId: string;
  arn: string;
  protocol: string | null;
  port: number | null;
  defaultActions: ListenerAction[];
  sslPolicy: string | null;
  certificateArn: string | null;
  mutualAuthentication: MutualAuthentication | null;
  alpnPolicy: string | null;
}

export interface ListenerCertificate {
  certificateArn: string;
  isDefault: boolean;
}

export interface SslPolicySummary {
  name: string;
  protocols: string[];
}

export interface RuleCondition {
  field: string;
  values: string[];
  /** The pairs of a query-string condition, apart. */
  queryStrings: Array<{ key: string | null; value: string }>;
  headerName: string | null;
  /** Whether the values are regular expressions, not text with wildcards. */
  isRegex: boolean;
}

/** Rewrites the request before the actions run. */
export interface RuleTransform {
  /** url-rewrite or host-header-rewrite */
  type: string;
  regex: string;
  replace: string;
}

export interface RuleSummary {
  ruleId: string;
  arn: string;
  /** The Name tag. */
  name: string | null;
  priority: string;
  isDefault: boolean;
  conditions: RuleCondition[];
  transforms: RuleTransform[];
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
  certificateArn: string | null;
}

export interface ClassicListenerInput extends CertificateInput {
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

/** Where a secure listener gets its certificate: one of the two. */
export interface CertificateInput {
  certificateArn?: string;
  importedCertificate?: {
    privateKey: string;
    certificateBody: string;
    certificateChain?: string;
  };
}

export type ListenerActionInput =
  | {
      type: 'forward';
      targetGroups: Array<{ arn: string; weight?: number }>;
      stickinessSeconds?: number;
    }
  | {
      type: 'redirect';
      protocol: string;
      host: string;
      port: string;
      path: string;
      query: string;
      statusCode: 'HTTP_301' | 'HTTP_302';
    }
  | { type: 'fixed-response'; statusCode: string; contentType?: string; messageBody?: string };

export interface ListenerInput extends CertificateInput {
  protocol?: string;
  port?: number;
  action: ListenerActionInput;
  sslPolicy?: string;
  mutualAuthentication?:
    | { mode: 'off' | 'passthrough' }
    | {
        mode: 'verify';
        trustStoreArn: string;
        ignoreClientCertificateExpiry: boolean;
        advertiseTrustStoreCaNames: boolean;
      };
  alpnPolicy?: string;
}

export interface CreateLoadBalancerInput {
  name: string;
  type: Elbv2LoadBalancerType;
  scheme?: LoadBalancerScheme;
  ipAddressType: LoadBalancerIpAddressType;
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ListenerInput[];
  /** Application Load Balancers only. */
  webAclArn?: string;
  tags: Ec2Tag[];
}

export interface WebAclSummary {
  name: string;
  arn: string;
  description: string | null;
}

export interface ResourceMapTarget {
  id: string;
  port: number | null;
  state: string | null;
  description: string | null;
}

export interface ResourceMapTargetGroup {
  arn: string;
  name: string;
  targetType: string | null;
  protocol: string | null;
  port: number | null;
  targets: ResourceMapTarget[];
}

export interface LoadBalancerResourceMap {
  listeners: Array<ListenerSummary & { rules: RuleSummary[] }>;
  targetGroups: ResourceMapTargetGroup[];
}

export interface CreateClassicLoadBalancerInput {
  name: string;
  scheme: LoadBalancerScheme;
  subnetIds: string[];
  securityGroupIds: string[];
  listeners: ClassicListenerInput[];
  healthCheck: ClassicHealthCheck;
  instanceIds: string[];
  attributes: Pick<ClassicAttributes, 'crossZoneLoadBalancing' | 'connectionDraining'>;
  tags: Ec2Tag[];
}

export type RuleConditionInput =
  | { field: 'path-pattern' | 'host-header'; values: string[]; isRegex?: boolean }
  | { field: 'http-request-method' | 'source-ip'; values: string[] }
  | { field: 'http-header'; headerName: string; values: string[]; isRegex?: boolean }
  | { field: 'query-string'; queryStrings: Array<{ key?: string; value: string }> };

export interface RuleInput {
  name?: string;
  priority: number;
  conditions: RuleConditionInput[];
  action: ListenerActionInput;
}

/** What the user changed since the form loaded. */
export interface SecurityGroupChanges {
  addedGroupIds: string[];
  removedGroupIds: string[];
}

export interface SubnetChanges {
  addedSubnetIds: string[];
  removedSubnetIds: string[];
}

/** What the user changed since the form loaded. Another protocol comes with all its settings. */
export type ListenerChanges = Partial<ListenerInput>;

/** What the user changed since the form loaded; an empty name takes the name away. */
export type RuleChanges = Partial<RuleInput>;
