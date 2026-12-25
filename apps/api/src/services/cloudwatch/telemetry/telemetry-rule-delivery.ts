import { isDeepStrictEqual } from 'node:util';
import type {
  Action,
  AdvancedEventSelector,
  Condition,
  FieldToMatch,
  FilterBehavior,
  FilterRequirement,
  LogType,
  MskEnhancedMonitoringLevel,
  OutputFormat,
  TelemetryDestinationConfiguration,
  TelemetryRule,
  VPCFlowLogParameters,
  VPCFlowLogTagFieldResourceType,
  WAFLoggingParameters,
} from '@aws-sdk/client-observabilityadmin';

const DESTINATION_TYPE_LOGS = 'cloud-watch-logs';
const WAF_LOG_TYPE = 'WAF_LOGS';
const DEFAULT_FILTER_BEHAVIOR: FilterBehavior = 'KEEP';
const DEFAULT_FILTER_REQUIREMENT: FilterRequirement = 'MEETS_ALL';

export interface VpcTagFieldSettings {
  resourceType: VPCFlowLogTagFieldResourceType;
  /** One or two keys, for the first and second tag field of the resource type. */
  tagKeys: string[];
}

export interface VpcFlowLogSettings {
  trafficType: string;
  maxAggregationInterval: number;
  /** The record fields, such as "${version} ${srcaddr}"; empty for the default format. */
  logFormat: string;
  tagFields: VpcTagFieldSettings[];
}

export interface LogDestinationSettings {
  logGroupPattern: string;
  retentionInDays: number | null;
  /** Empty when the log groups use the CloudWatch Logs encryption. */
  kmsKeyArn: string;
  vpcFlowLogs: VpcFlowLogSettings | null;
}

export interface LoadBalancerLoggingSettings {
  /** Null leaves the load balancer's default. */
  outputFormat: OutputFormat | null;
  fieldDelimiter: string;
}

export interface WafFilterSettings {
  behavior: FilterBehavior;
  requirement: FilterRequirement;
  /** Rule actions such as BLOCK; each one is a condition of the filter. */
  actions: Action[];
  /** Rule labels; each one is a condition of the filter. */
  labels: string[];
}

export interface WafLoggingSettings {
  redactedFields: { uriPath: boolean; queryString: boolean; method: boolean; headers: string[] };
  loggingFilter: { defaultBehavior: FilterBehavior; filters: WafFilterSettings[] } | null;
}

/** The delivery settings of a rule that apply to some resource types only. */
export interface RuleDeliverySettings {
  /** VPC flow logs: replace rule-managed flow logs that no longer match the rule. */
  allowFieldUpdates: boolean;
  logTypes: LogType[];
  loadBalancerLogging: LoadBalancerLoggingSettings | null;
  wafLogging: WafLoggingSettings | null;
  cloudTrailEventSelectors: AdvancedEventSelector[] | null;
  mskEnhancedMonitoring: MskEnhancedMonitoringLevel | null;
}

export interface RuleDestinationInput extends RuleDeliverySettings {
  destination: LogDestinationSettings | null;
}

function toVpcFlowLogSettings(
  parameters: VPCFlowLogParameters | undefined,
): VpcFlowLogSettings | null {
  if (!parameters) return null;
  return {
    trafficType: parameters.TrafficType ?? '',
    maxAggregationInterval: parameters.MaxAggregationInterval ?? 0,
    logFormat: parameters.LogFormat ?? '',
    tagFields: (parameters.TagFieldSpecifications ?? []).map((specification) => ({
      resourceType: specification.ResourceType ?? 'network-interface',
      tagKeys: specification.TagKeys ?? [],
    })),
  };
}

export function toLogDestinationSettings(
  destination: TelemetryDestinationConfiguration | undefined,
): LogDestinationSettings | null {
  // A destination with only another service's parameters (MSK metrics) has no log group
  const isLogDestination =
    destination?.DestinationType !== undefined ||
    destination?.DestinationPattern !== undefined ||
    destination?.RetentionInDays !== undefined ||
    destination?.KmsKeyArn !== undefined ||
    destination?.VPCFlowLogParameters !== undefined;
  if (!destination || !isLogDestination) return null;
  return {
    logGroupPattern: destination.DestinationPattern ?? '',
    retentionInDays: destination.RetentionInDays ?? null,
    kmsKeyArn: destination.KmsKeyArn ?? '',
    vpcFlowLogs: toVpcFlowLogSettings(destination.VPCFlowLogParameters),
  };
}

function conditionsOf(conditions: Condition[] | undefined) {
  return {
    actions: (conditions ?? []).flatMap((condition) =>
      condition.ActionCondition?.Action ? [condition.ActionCondition.Action] : [],
    ),
    labels: (conditions ?? []).flatMap((condition) =>
      condition.LabelNameCondition?.LabelName ? [condition.LabelNameCondition.LabelName] : [],
    ),
  };
}

function toWafLoggingSettings(
  parameters: WAFLoggingParameters | undefined,
): WafLoggingSettings | null {
  if (!parameters) return null;
  const redacted = parameters.RedactedFields ?? [];
  const filter = parameters.LoggingFilter;
  return {
    redactedFields: {
      uriPath: redacted.some((field) => field.UriPath !== undefined),
      queryString: redacted.some((field) => field.QueryString !== undefined),
      method: redacted.some((field) => field.Method !== undefined),
      headers: redacted.flatMap((field) =>
        field.SingleHeader?.Name ? [field.SingleHeader.Name] : [],
      ),
    },
    loggingFilter:
      filter?.Filters && filter.Filters.length > 0
        ? {
            defaultBehavior: filter.DefaultBehavior ?? DEFAULT_FILTER_BEHAVIOR,
            filters: filter.Filters.map((entry) => ({
              behavior: entry.Behavior ?? DEFAULT_FILTER_BEHAVIOR,
              requirement: entry.Requirement ?? DEFAULT_FILTER_REQUIREMENT,
              ...conditionsOf(entry.Conditions),
            })),
          }
        : null,
  };
}

export function toDeliverySettings(rule: TelemetryRule | undefined): RuleDeliverySettings {
  const destination = rule?.DestinationConfiguration;
  const loadBalancer = destination?.ELBLoadBalancerLoggingParameters;
  return {
    allowFieldUpdates: rule?.AllowFieldUpdates ?? false,
    logTypes: destination?.LogDeliveryParameters?.LogTypes ?? [],
    loadBalancerLogging: loadBalancer
      ? {
          outputFormat: loadBalancer.OutputFormat ?? null,
          fieldDelimiter: loadBalancer.FieldDelimiter ?? '',
        }
      : null,
    wafLogging: toWafLoggingSettings(destination?.WAFLoggingParameters),
    cloudTrailEventSelectors: destination?.CloudtrailParameters?.AdvancedEventSelectors ?? null,
    mskEnhancedMonitoring: destination?.MskMonitoringParameters?.EnhancedMonitoring ?? null,
  };
}

function toVpcFlowLogParameters(
  settings: VpcFlowLogSettings | null,
  current: VPCFlowLogParameters | undefined,
): VPCFlowLogParameters | undefined {
  if (!settings) return undefined;
  return {
    ...current,
    TrafficType: settings.trafficType,
    MaxAggregationInterval: settings.maxAggregationInterval,
    LogFormat: settings.logFormat || undefined,
    TagFieldSpecifications:
      settings.tagFields.length > 0
        ? settings.tagFields.map((field) => ({
            ResourceType: field.resourceType,
            TagKeys: field.tagKeys,
          }))
        : undefined,
  };
}

function toRedactedFields(redacted: WafLoggingSettings['redactedFields']): FieldToMatch[] {
  // The API marks a redacted part by the presence of its member; the value carries nothing
  return [
    ...(redacted.uriPath ? [{ UriPath: '' }] : []),
    ...(redacted.queryString ? [{ QueryString: '' }] : []),
    ...(redacted.method ? [{ Method: '' }] : []),
    ...redacted.headers.map((name) => ({ SingleHeader: { Name: name } })),
  ];
}

function toWafLoggingParameters(
  settings: WafLoggingSettings | null,
  current: WAFLoggingParameters | undefined,
): WAFLoggingParameters | undefined {
  if (!settings) return undefined;
  // Unchanged settings go back as they are stored, with conditions that Playground can't show
  if (isDeepStrictEqual(settings, toWafLoggingSettings(current))) return current;
  const redactedFields = toRedactedFields(settings.redactedFields);
  const filter = settings.loggingFilter;
  return {
    ...current,
    LogType: current?.LogType ?? WAF_LOG_TYPE,
    RedactedFields: redactedFields.length > 0 ? redactedFields : undefined,
    LoggingFilter: filter
      ? {
          DefaultBehavior: filter.defaultBehavior,
          Filters: filter.filters.map((entry) => ({
            Behavior: entry.behavior,
            Requirement: entry.requirement,
            Conditions: [
              ...entry.actions.map((action): Condition => ({
                ActionCondition: { Action: action },
              })),
              ...entry.labels.map((label): Condition => ({
                LabelNameCondition: { LabelName: label },
              })),
            ],
          })),
        }
      : undefined,
  };
}

/**
 * The destination configuration as the API wants it. `current` is the stored one on an edit:
 * members the form does not show (the WAF log type, members newer than this console) are kept,
 * and every member the form shows is replaced, so clearing a field clears it.
 */
export function toDestinationConfiguration(
  settings: RuleDestinationInput,
  current?: TelemetryDestinationConfiguration,
): TelemetryDestinationConfiguration | undefined {
  const { destination } = settings;
  const loadBalancer = settings.loadBalancerLogging;
  const configuration: TelemetryDestinationConfiguration = {
    ...current,
    DestinationType: destination ? DESTINATION_TYPE_LOGS : undefined,
    DestinationPattern: destination?.logGroupPattern || undefined,
    RetentionInDays: destination?.retentionInDays ?? undefined,
    KmsKeyArn: destination?.kmsKeyArn || undefined,
    VPCFlowLogParameters: toVpcFlowLogParameters(
      destination?.vpcFlowLogs ?? null,
      current?.VPCFlowLogParameters,
    ),
    CloudtrailParameters: settings.cloudTrailEventSelectors
      ? {
          ...current?.CloudtrailParameters,
          AdvancedEventSelectors: settings.cloudTrailEventSelectors,
        }
      : undefined,
    ELBLoadBalancerLoggingParameters: loadBalancer
      ? {
          ...current?.ELBLoadBalancerLoggingParameters,
          OutputFormat: loadBalancer.outputFormat ?? undefined,
          FieldDelimiter: loadBalancer.fieldDelimiter || undefined,
        }
      : undefined,
    WAFLoggingParameters: toWafLoggingParameters(
      settings.wafLogging,
      current?.WAFLoggingParameters,
    ),
    LogDeliveryParameters:
      settings.logTypes.length > 0
        ? { ...current?.LogDeliveryParameters, LogTypes: settings.logTypes }
        : undefined,
    MskMonitoringParameters: settings.mskEnhancedMonitoring
      ? {
          ...current?.MskMonitoringParameters,
          EnhancedMonitoring: settings.mskEnhancedMonitoring,
        }
      : undefined,
  };
  return Object.values(configuration).some((value) => value !== undefined)
    ? configuration
    : undefined;
}
