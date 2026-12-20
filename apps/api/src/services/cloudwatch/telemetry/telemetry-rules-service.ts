import {
  CreateTelemetryRuleCommand,
  DeleteTelemetryRuleCommand,
  GetTelemetryRuleCommand,
  type GetTelemetryRuleOutput,
  type ObservabilityAdminClient,
  paginateListTelemetryRules,
  type ResourceType,
  type TelemetryRule,
  type TelemetryRuleSummary,
  type TelemetrySourceType,
  type TelemetryType,
  UpdateTelemetryRuleCommand,
} from '@aws-sdk/client-observabilityadmin';

/** The parts of a rule the console's form edits. */
export interface TelemetryRuleSettings {
  resourceType: ResourceType;
  telemetryType: TelemetryType;
  sourceTypes: TelemetrySourceType[];
  /** Log telemetry only: where the logs go and how long they stay. */
  destination: {
    logGroupPattern: string;
    retentionInDays: number | null;
    vpcFlowLogs: { trafficType: string; maxAggregationInterval: number } | null;
  } | null;
  selectionCriteria: string;
}

export interface TelemetryRuleSummaryDto {
  name: string;
  arn: string;
  resourceType: string | null;
  telemetryType: string | null;
  sourceTypes: string[];
  created: string | null;
  lastUpdated: string | null;
}

export interface TelemetryRuleDetail extends TelemetryRuleSummaryDto {
  settings: TelemetryRuleSettings;
}

function isoDate(epochMillis: number | undefined): string | null {
  return epochMillis === undefined ? null : new Date(epochMillis).toISOString();
}

export function toRuleSummary(summary: TelemetryRuleSummary): TelemetryRuleSummaryDto {
  return {
    name: summary.RuleName ?? '',
    arn: summary.RuleArn ?? '',
    resourceType: summary.ResourceType ?? null,
    telemetryType: summary.TelemetryType ?? null,
    sourceTypes: summary.TelemetrySourceTypes ?? [],
    created: isoDate(summary.CreatedTimeStamp),
    lastUpdated: isoDate(summary.LastUpdateTimeStamp),
  };
}

function toSettings(rule: TelemetryRule | undefined): TelemetryRuleSettings {
  const destination = rule?.DestinationConfiguration;
  const vpc = destination?.VPCFlowLogParameters;
  return {
    resourceType: rule?.ResourceType ?? ('' as ResourceType),
    telemetryType: rule?.TelemetryType ?? ('' as TelemetryType),
    sourceTypes: rule?.TelemetrySourceTypes ?? [],
    destination: destination
      ? {
          logGroupPattern: destination.DestinationPattern ?? '',
          retentionInDays: destination.RetentionInDays ?? null,
          vpcFlowLogs:
            vpc?.TrafficType !== undefined || vpc?.MaxAggregationInterval !== undefined
              ? {
                  trafficType: vpc.TrafficType ?? '',
                  maxAggregationInterval: vpc.MaxAggregationInterval ?? 0,
                }
              : null,
        }
      : null,
    selectionCriteria: rule?.SelectionCriteria ?? '',
  };
}

export function toRuleDetail(output: GetTelemetryRuleOutput): TelemetryRuleDetail {
  const rule = output.TelemetryRule;
  return {
    ...toRuleSummary({
      RuleName: output.RuleName,
      RuleArn: output.RuleArn,
      CreatedTimeStamp: output.CreatedTimeStamp,
      LastUpdateTimeStamp: output.LastUpdateTimeStamp,
      ResourceType: rule?.ResourceType,
      TelemetryType: rule?.TelemetryType,
      TelemetrySourceTypes: rule?.TelemetrySourceTypes,
    }),
    settings: toSettings(rule),
  };
}

/**
 * The rule as the API wants it. `current` is the stored rule on an edit: UpdateTelemetryRule
 * replaces the whole rule, so the settings the form does not show (CloudTrail or WAF delivery
 * settings, a KMS key, a scope) are carried over instead of being dropped.
 */
export function toTelemetryRule(
  settings: TelemetryRuleSettings,
  current?: TelemetryRule,
): TelemetryRule {
  const currentDestination = current?.DestinationConfiguration;
  const { destination } = settings;
  return {
    ...current,
    ResourceType: settings.resourceType,
    TelemetryType: settings.telemetryType,
    TelemetrySourceTypes: settings.sourceTypes.length > 0 ? settings.sourceTypes : undefined,
    DestinationConfiguration: destination
      ? {
          ...currentDestination,
          DestinationType: 'cloud-watch-logs',
          DestinationPattern: destination.logGroupPattern || undefined,
          RetentionInDays: destination.retentionInDays ?? undefined,
          VPCFlowLogParameters: destination.vpcFlowLogs
            ? {
                ...currentDestination?.VPCFlowLogParameters,
                TrafficType: destination.vpcFlowLogs.trafficType,
                MaxAggregationInterval: destination.vpcFlowLogs.maxAggregationInterval,
              }
            : undefined,
        }
      : undefined,
    SelectionCriteria: settings.selectionCriteria || undefined,
  };
}

/** Enablement rules: telemetry rules of this account (the organization's rules are stubs). */
export function createTelemetryRulesService(getClient: () => ObservabilityAdminClient) {
  async function getRule(name: string): Promise<TelemetryRuleDetail> {
    return toRuleDetail(
      await getClient().send(new GetTelemetryRuleCommand({ RuleIdentifier: name })),
    );
  }

  return {
    getRule,

    async listRules(): Promise<TelemetryRuleSummaryDto[]> {
      const rules: TelemetryRuleSummaryDto[] = [];
      for await (const page of paginateListTelemetryRules({ client: getClient() }, {})) {
        rules.push(...(page.TelemetryRuleSummaries ?? []).map(toRuleSummary));
      }
      return rules;
    },

    async createRule(name: string, settings: TelemetryRuleSettings): Promise<TelemetryRuleDetail> {
      await getClient().send(
        new CreateTelemetryRuleCommand({ RuleName: name, Rule: toTelemetryRule(settings) }),
      );
      return getRule(name);
    },

    async updateRule(name: string, settings: TelemetryRuleSettings): Promise<TelemetryRuleDetail> {
      const current = await getClient().send(new GetTelemetryRuleCommand({ RuleIdentifier: name }));
      await getClient().send(
        new UpdateTelemetryRuleCommand({
          RuleIdentifier: name,
          Rule: toTelemetryRule(settings, current.TelemetryRule),
        }),
      );
      return getRule(name);
    },

    async deleteRule(name: string): Promise<void> {
      await getClient().send(new DeleteTelemetryRuleCommand({ RuleIdentifier: name }));
    },
  };
}

export type TelemetryRulesService = ReturnType<typeof createTelemetryRulesService>;
