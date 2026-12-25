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
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { assertNotChangedByBoth, assertSameSwitch, mergeEdit } from '../../shared/merge-edit.js';
import {
  type LogDestinationSettings,
  type RuleDeliverySettings,
  toDeliverySettings,
  toDestinationConfiguration,
  toLogDestinationSettings,
} from './telemetry-rule-delivery.js';

/** The parts of a rule the console's form edits. */
export interface TelemetryRuleSettings extends RuleDeliverySettings {
  resourceType: ResourceType;
  telemetryType: TelemetryType;
  sourceTypes: TelemetrySourceType[];
  /** Log telemetry only: where the logs go, how long they stay and how they are encrypted. */
  destination: LogDestinationSettings | null;
  selectionCriteria: string;
}

/** Texts, lists and groups of settings, which a save replaces as a whole. */
const REPLACED_FIELDS = [
  'sourceTypes',
  'selectionCriteria',
  'logTypes',
  'loadBalancerLogging',
  'wafLogging',
  'cloudTrailEventSelectors',
] as const satisfies readonly (keyof TelemetryRuleSettings)[];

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
  return {
    resourceType: rule?.ResourceType ?? ('' as ResourceType),
    telemetryType: rule?.TelemetryType ?? ('' as TelemetryType),
    sourceTypes: rule?.TelemetrySourceTypes ?? [],
    destination: toLogDestinationSettings(rule?.DestinationConfiguration),
    selectionCriteria: rule?.SelectionCriteria ?? '',
    ...toDeliverySettings(rule),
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
 * replaces the whole rule, so the settings the form does not show (target Regions, a scope, the
 * WAF log type) are carried over instead of being dropped.
 */
export function toTelemetryRule(
  settings: TelemetryRuleSettings,
  current?: TelemetryRule,
): TelemetryRule {
  return {
    ...current,
    ResourceType: settings.resourceType,
    TelemetryType: settings.telemetryType,
    TelemetrySourceTypes: settings.sourceTypes.length > 0 ? settings.sourceTypes : undefined,
    DestinationConfiguration: toDestinationConfiguration(
      settings,
      current?.DestinationConfiguration,
    ),
    SelectionCriteria: settings.selectionCriteria || undefined,
    AllowFieldUpdates: settings.allowFieldUpdates || undefined,
  };
}

/**
 * What the user changed between `loaded`, the settings that the form was opened with, and
 * `edited`, on top of the rule as it is now. The types of the resource and the telemetry say which
 * other settings there are, so a new type takes them all from the form. It is refused when any of
 * them was changed elsewhere, as is every edit when the type was.
 */
function mergeRuleEdit(
  name: string,
  current: TelemetryRuleSettings,
  edited: TelemetryRuleSettings,
  loaded: TelemetryRuleSettings | undefined,
): TelemetryRuleSettings {
  if (!loaded) return edited;
  const subject = `The enablement rule ${name}`;
  const edit = { current, edited, loaded };
  if (!hasSameType(loaded, edited)) {
    const everyField = Object.keys(edited) as Array<keyof TelemetryRuleSettings>;
    assertNotChangedByBoth(subject, edit, [everyField]);
    return edited;
  }
  if (!hasSameType(loaded, current)) throw changedSinceOpenedError(subject);
  assertSameSwitch(subject, edit, 'destination');
  if (current.destination && edited.destination && loaded.destination) {
    assertNotChangedByBoth(
      subject,
      {
        current: current.destination,
        edited: edited.destination,
        loaded: loaded.destination,
      },
      ['vpcFlowLogs'],
    );
  }
  return mergeEdit(subject, edit, { units: REPLACED_FIELDS, nested: ['destination'] });
}

function hasSameType(first: TelemetryRuleSettings, second: TelemetryRuleSettings): boolean {
  return first.resourceType === second.resourceType && first.telemetryType === second.telemetryType;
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

    async updateRule(
      name: string,
      edited: TelemetryRuleSettings,
      loaded?: TelemetryRuleSettings,
    ): Promise<TelemetryRuleDetail> {
      const current = await getClient().send(new GetTelemetryRuleCommand({ RuleIdentifier: name }));
      const settings = mergeRuleEdit(name, toSettings(current.TelemetryRule), edited, loaded);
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
