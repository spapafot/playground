import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';

/** Every resource type a telemetry rule can cover, in the order the form lists them. */
export const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  'AWS::EC2::Instance': 'EC2 instance',
  'AWS::EC2::VPC': 'VPC',
  'AWS::Lambda::Function': 'Lambda function',
  'AWS::CloudTrail': 'CloudTrail',
  'AWS::EKS::Cluster': 'EKS cluster',
  'AWS::WAFv2::WebACL': 'WAF web ACL',
  'AWS::ElasticLoadBalancingV2::LoadBalancer': 'Elastic Load Balancing load balancer',
  'AWS::Route53Resolver::ResolverEndpoint': 'Route 53 Resolver endpoint',
  'AWS::CloudFront::Distribution': 'CloudFront distribution',
  'AWS::S3::Bucket': 'S3 bucket',
  'AWS::MSK::Cluster': 'MSK cluster',
  'AWS::NetworkFirewall::Firewall': 'Network Firewall firewall',
  'AWS::Config::ConfigurationRecorder': 'Config configuration recorder',
  'AWS::SecurityHub::Hub': 'Security Hub CSPM',
  'AWS::SecurityHub::HubV2': 'Security Hub',
  'AWS::Bedrock::KnowledgeBase': 'Bedrock knowledge base',
  'AWS::BedrockAgentCore::Runtime': 'AgentCore runtime',
  'AWS::BedrockAgentCore::Browser': 'AgentCore browser',
  'AWS::BedrockAgentCore::CodeInterpreter': 'AgentCore code interpreter',
  'AWS::BedrockAgentCore::Gateway': 'AgentCore gateway',
  'AWS::BedrockAgentCore::Memory': 'AgentCore memory',
  'AWS::BedrockAgentCore::WorkloadIdentity': 'AgentCore workload identity',
  'AWS::BedrockAgentCore::PaymentManager': 'AgentCore payment manager',
  'AWS::XRay::TransactionSearchConfig': 'X-Ray Transaction Search',
  'AWS::CloudWatch::OTelEnrichment': 'CloudWatch OTel enrichment',
  'AWS::CloudWatchOmni': 'CloudWatch Omni',
};

export function resourceTypeLabel(resourceType: string | null): string {
  if (!resourceType) return EMPTY_VALUE;
  return RESOURCE_TYPE_LABELS[resourceType] ?? resourceType;
}

export const TELEMETRY_TYPES = ['Logs', 'Metrics', 'Traces', 'Insights'] as const;
export const LOGS_TELEMETRY_TYPE = 'Logs';
export const VPC_RESOURCE_TYPE = 'AWS::EC2::VPC';

export const SOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  VPC_FLOW_LOGS: 'VPC flow logs',
  EKS_API_LOGS: 'API server logs',
  EKS_AUDIT_LOGS: 'Audit logs',
  EKS_AUTHENTICATOR_LOGS: 'Authenticator logs',
  EKS_CONTROLLER_MANAGER_LOGS: 'Controller manager logs',
  EKS_SCHEDULER_LOGS: 'Scheduler logs',
  ROUTE53_RESOLVER_QUERY_LOGS: 'Resolver query logs',
};

/** The log sources a resource type has; types with one kind of logs have none to choose. */
export const SOURCE_TYPES_BY_RESOURCE_TYPE: Readonly<Record<string, readonly string[]>> = {
  'AWS::EC2::VPC': ['VPC_FLOW_LOGS'],
  'AWS::EKS::Cluster': [
    'EKS_API_LOGS',
    'EKS_AUDIT_LOGS',
    'EKS_AUTHENTICATOR_LOGS',
    'EKS_CONTROLLER_MANAGER_LOGS',
    'EKS_SCHEDULER_LOGS',
  ],
  'AWS::Route53Resolver::ResolverEndpoint': ['ROUTE53_RESOLVER_QUERY_LOGS'],
};

export function sourceTypesLabel(sourceTypes: readonly string[]): string {
  if (sourceTypes.length === 0) return EMPTY_VALUE;
  return sourceTypes.map((type) => SOURCE_TYPE_LABELS[type] ?? type).join(', ');
}

export const VPC_TRAFFIC_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'ACCEPT', label: 'Accept' },
  { value: 'REJECT', label: 'Reject' },
];

export const VPC_AGGREGATION_OPTIONS = [
  { value: '60', label: '1 minute' },
  { value: '600', label: '10 minutes' },
];

interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const EVALUATION_STATUS: Readonly<Record<string, StatusDisplay>> = {
  NOT_STARTED: { type: 'stopped', label: 'Off' },
  STOPPED: { type: 'stopped', label: 'Off' },
  STARTING: { type: 'in-progress', label: 'Turning on' },
  RUNNING: { type: 'success', label: 'On' },
  STOPPING: { type: 'in-progress', label: 'Turning off' },
  FAILED_START: { type: 'error', label: 'Failed to turn on' },
  FAILED_STOP: { type: 'error', label: 'Failed to turn off' },
};

export function evaluationStatus(status: string): StatusDisplay {
  return EVALUATION_STATUS[status] ?? { type: 'info', label: status };
}

const PIPELINE_STATUS: Readonly<Record<string, StatusDisplay>> = {
  ACTIVE: { type: 'success', label: 'Active' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  CREATE_FAILED: { type: 'error', label: 'Create failed' },
  UPDATE_FAILED: { type: 'error', label: 'Update failed' },
};

export function pipelineStatus(status: string): StatusDisplay {
  return PIPELINE_STATUS[status] ?? { type: 'info', label: status || EMPTY_VALUE };
}

/** Running, Stopped or Impaired, for resource tags on telemetry and OTel enrichment. */
export function enrichmentStatus(status: string): StatusDisplay {
  if (status === 'Running') return { type: 'success', label: 'On' };
  if (status === 'Impaired') return { type: 'warning', label: 'Impaired' };
  return { type: 'stopped', label: 'Off' };
}

const TELEMETRY_STATE: Readonly<Record<string, StatusDisplay>> = {
  Enabled: { type: 'success', label: 'Enabled' },
  Disabled: { type: 'stopped', label: 'Disabled' },
};

/** Null for NotApplicable, which the table shows as "-". */
export function telemetryState(state: string | undefined): StatusDisplay | null {
  return state ? (TELEMETRY_STATE[state] ?? null) : null;
}
