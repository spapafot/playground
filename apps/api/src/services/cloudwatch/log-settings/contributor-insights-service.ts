import { isDeepStrictEqual } from 'node:util';
import {
  DeleteInsightRulesCommand,
  DisableInsightRulesCommand,
  EnableInsightRulesCommand,
  GetInsightRuleReportCommand,
  type InsightRule,
  PutInsightRuleCommand,
  paginateDescribeInsightRules,
} from '@aws-sdk/client-cloudwatch';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import type { LogSettingsClients } from './log-settings-clients.js';

/** Only a sum has a field for the value. */
const AGGREGATION_FIELDS = ['aggregateOn', 'valueField'] as const;
const RULE_SCHEMA = { Name: 'CloudWatchLogRule', Version: 1 } as const;
/** The top contributors a report lists, as the console's rule graph shows them. */
export const REPORT_CONTRIBUTORS = 10;

export const RULE_FILTER_OPERATORS = [
  'In',
  'NotIn',
  'StartsWith',
  'GreaterThan',
  'LessThan',
  'EqualTo',
  'NotEqualTo',
  'IsPresent',
] as const;
export type RuleFilterOperator = (typeof RULE_FILTER_OPERATORS)[number];

export interface RuleFilter {
  match: string;
  operator: RuleFilterOperator;
  /** Values for In, NotIn and StartsWith; one number for the comparisons; true or false for IsPresent. */
  values: Array<string | number> | boolean;
}

export interface ContributorInsightsRuleInput {
  name: string;
  logGroupNames: string[];
  logFormat: 'JSON' | 'CLF';
  /** Up to four fields the contributors are grouped by. */
  keys: string[];
  /** Count, or Sum of the field named by valueField. */
  aggregateOn: 'Count' | 'Sum';
  valueField?: string;
  filters: RuleFilter[];
  enabled: boolean;
}

export interface ContributorInsightsRule extends Omit<ContributorInsightsRuleInput, 'valueField'> {
  valueField: string | null;
  /** The rule body, pretty-printed. */
  definition: string;
  applyOnTransformedLogs: boolean;
}

export interface ContributorPoint {
  timestamp: string;
  value: number;
}

export interface ContributorReport {
  keyLabels: string[];
  aggregateValue: number;
  uniqueContributors: number;
  contributors: Array<{ keys: string[]; value: number; points: ContributorPoint[] }>;
}

/** What a form edits. The name of a rule can't change. */
export type ContributorInsightsRuleSettings = Omit<ContributorInsightsRuleInput, 'name'>;

interface RuleBody {
  LogGroupNames?: unknown;
  LogFormat?: unknown;
  Contribution?: { Keys?: unknown; ValueOf?: unknown; Filters?: unknown };
  AggregateOn?: unknown;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readFilters(value: unknown): RuleFilter[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: Record<string, unknown>) => {
    const operator = RULE_FILTER_OPERATORS.find((name) => name in entry);
    if (typeof entry.Match !== 'string' || !operator) return [];
    const raw = entry[operator];
    const values = typeof raw === 'boolean' ? raw : Array.isArray(raw) ? raw : [raw];
    return [{ match: entry.Match, operator, values: values as RuleFilter['values'] }];
  });
}

/** A rule this page can show: a log rule; rules on other schemas are skipped. */
export function toContributorInsightsRule(rule: InsightRule): ContributorInsightsRule | null {
  let body: RuleBody;
  try {
    body = JSON.parse(rule.Definition ?? '{}') as RuleBody;
  } catch {
    return null;
  }
  const logFormat = body.LogFormat === 'CLF' ? 'CLF' : 'JSON';
  return {
    name: rule.Name ?? '',
    enabled: rule.State === 'ENABLED',
    logGroupNames: stringList(body.LogGroupNames),
    logFormat,
    keys: stringList(body.Contribution?.Keys),
    aggregateOn: body.AggregateOn === 'Sum' ? 'Sum' : 'Count',
    valueField: typeof body.Contribution?.ValueOf === 'string' ? body.Contribution.ValueOf : null,
    filters: readFilters(body.Contribution?.Filters),
    definition: JSON.stringify(body, null, 2),
    applyOnTransformedLogs: rule.ApplyOnTransformedLogs ?? false,
  };
}

function toRuleSettings(rule: ContributorInsightsRule): ContributorInsightsRuleSettings {
  const { enabled, logGroupNames, logFormat, keys, aggregateOn, valueField, filters } = rule;
  return {
    enabled,
    logGroupNames,
    logFormat,
    keys,
    aggregateOn,
    valueField: valueField ?? undefined,
    filters,
  };
}

function filterValue(filter: RuleFilter): unknown {
  if (filter.operator === 'IsPresent') return filter.values === true;
  const values = Array.isArray(filter.values) ? filter.values : [];
  const isComparison = ['GreaterThan', 'LessThan', 'EqualTo', 'NotEqualTo'].includes(
    filter.operator,
  );
  return isComparison ? values[0] : values;
}

function toFilterEntry(filter: RuleFilter): Record<string, unknown> {
  return { Match: filter.match, [filter.operator]: filterValue(filter) };
}

export function buildRuleBody(input: ContributorInsightsRuleInput): string {
  return JSON.stringify({
    Schema: RULE_SCHEMA,
    LogGroupNames: input.logGroupNames,
    LogFormat: input.logFormat,
    Contribution: {
      Keys: input.keys,
      ...(input.aggregateOn === 'Sum' && input.valueField ? { ValueOf: input.valueField } : {}),
      Filters: input.filters.map(toFilterEntry),
    },
    AggregateOn: input.aggregateOn,
  });
}

/** The stored filters with the edit of the user. A filter that Playground can't read stays. */
function editFilters(stored: unknown, edited: RuleFilter[], loaded: RuleFilter[]): unknown[] {
  const includes = (filters: RuleFilter[], filter: RuleFilter) =>
    filters.some((candidate) => isDeepStrictEqual(candidate, filter));
  const kept = (Array.isArray(stored) ? stored : []).filter((entry: unknown) => {
    const [filter] = readFilters([entry]);
    return !filter || includes(edited, filter) || !includes(loaded, filter);
  });
  const added = edited.filter(
    (filter) => !includes(readFilters(kept), filter) && !includes(loaded, filter),
  );
  return [...kept, ...added.map(toFilterEntry)];
}

/**
 * The stored rule body with what the user changed since `loaded`. The parts that the form doesn't
 * have stay, such as the names of the fields of a log format and log groups named by their ARN.
 */
export function editRuleBody(
  definition: string,
  current: ContributorInsightsRuleSettings,
  edited: ContributorInsightsRuleSettings,
  loaded: ContributorInsightsRuleSettings,
): string {
  const body = JSON.parse(definition) as RuleBody;
  const settings = mergeEdit(current, edited, loaded, {
    lists: ['logGroupNames', 'keys'],
    groups: [AGGREGATION_FIELDS],
  });
  const contribution = { ...body.Contribution };
  delete contribution.ValueOf;
  return JSON.stringify({
    ...body,
    ...(body.LogGroupNames !== undefined || settings.logGroupNames.length > 0
      ? { LogGroupNames: settings.logGroupNames }
      : {}),
    LogFormat: settings.logFormat,
    Contribution: {
      ...contribution,
      Keys: settings.keys,
      ...(settings.valueField ? { ValueOf: settings.valueField } : {}),
      Filters: editFilters(contribution.Filters, edited.filters, loaded.filters),
    },
    AggregateOn: settings.aggregateOn,
  });
}

export function createContributorInsightsService(clients: LogSettingsClients) {
  async function describeRules(): Promise<InsightRule[]> {
    const rules: InsightRule[] = [];
    const pages = paginateDescribeInsightRules(
      { client: clients.cloudwatch(), stopOnSameToken: true },
      {},
    );
    for await (const page of pages) {
      rules.push(...(page.InsightRules ?? []));
    }
    return rules;
  }

  async function listRules(): Promise<ContributorInsightsRule[]> {
    return (await describeRules())
      .map(toContributorInsightsRule)
      .filter((rule): rule is ContributorInsightsRule => rule !== null);
  }

  async function listRulesOfLogGroup(logGroupName: string): Promise<ContributorInsightsRule[]> {
    return (await listRules()).filter((rule) => rule.logGroupNames.includes(logGroupName));
  }

  async function getRule(name: string): Promise<ContributorInsightsRule> {
    const rule = (await listRules()).find((candidate) => candidate.name === name);
    if (!rule) throw notFoundError(`The Contributor Insights rule ${name} does not exist.`);
    return rule;
  }

  /** PutInsightRule overwrites a rule of the same name, so creating checks first. */
  async function createRule(input: ContributorInsightsRuleInput): Promise<ContributorInsightsRule> {
    if ((await listRules()).some((rule) => rule.name === input.name)) {
      throw alreadyExistsError(`A Contributor Insights rule named ${input.name} already exists.`);
    }
    await clients.cloudwatch().send(
      new PutInsightRuleCommand({
        RuleName: input.name,
        RuleState: input.enabled ? 'ENABLED' : 'DISABLED',
        RuleDefinition: buildRuleBody(input),
      }),
    );
    return getRule(input.name);
  }

  /**
   * PutInsightRule with an existing name replaces the rule's definition and state, so it gets the
   * stored ones with what differs from `loaded`, the settings that the form was opened with.
   * Without it, for other clients of the API, the rule gets all of `edited`.
   */
  async function updateRule(
    name: string,
    edited: ContributorInsightsRuleSettings,
    loaded?: ContributorInsightsRuleSettings,
  ): Promise<ContributorInsightsRule> {
    const current = await getRule(name);
    assertNotChangedByBoth(
      `The Contributor Insights rule ${name}`,
      { current: toRuleSettings(current), edited, loaded },
      [AGGREGATION_FIELDS],
    );
    const isEnabled = edited.enabled === loaded?.enabled ? current.enabled : edited.enabled;
    await clients.cloudwatch().send(
      new PutInsightRuleCommand({
        RuleName: name,
        RuleState: isEnabled ? 'ENABLED' : 'DISABLED',
        RuleDefinition: loaded
          ? editRuleBody(current.definition, toRuleSettings(current), edited, loaded)
          : buildRuleBody({ ...edited, name }),
        ApplyOnTransformedLogs: current.applyOnTransformedLogs,
      }),
    );
    return getRule(name);
  }

  async function setRuleEnabled(name: string, enabled: boolean): Promise<void> {
    await getRule(name);
    const command = enabled
      ? new EnableInsightRulesCommand({ RuleNames: [name] })
      : new DisableInsightRulesCommand({ RuleNames: [name] });
    await clients.cloudwatch().send(command);
  }

  async function deleteRule(name: string): Promise<void> {
    await getRule(name);
    await clients.cloudwatch().send(new DeleteInsightRulesCommand({ RuleNames: [name] }));
  }

  async function getReport(
    name: string,
    window: { startTime: Date; endTime: Date; period: number },
  ): Promise<ContributorReport> {
    const response = await clients.cloudwatch().send(
      new GetInsightRuleReportCommand({
        RuleName: name,
        StartTime: window.startTime,
        EndTime: window.endTime,
        Period: window.period,
        MaxContributorCount: REPORT_CONTRIBUTORS,
      }),
    );
    return {
      keyLabels: response.KeyLabels ?? [],
      aggregateValue: response.AggregateValue ?? 0,
      uniqueContributors: response.ApproximateUniqueCount ?? 0,
      contributors: (response.Contributors ?? []).map((contributor) => ({
        keys: contributor.Keys ?? [],
        value: contributor.ApproximateAggregateValue ?? 0,
        points: (contributor.Datapoints ?? []).map((point) => ({
          timestamp: point.Timestamp?.toISOString() ?? '',
          value: point.ApproximateValue ?? 0,
        })),
      })),
    };
  }

  return {
    listRules,
    listRulesOfLogGroup,
    getRule,
    createRule,
    updateRule,
    setRuleEnabled,
    deleteRule,
    getReport,
  };
}

export type ContributorInsightsService = ReturnType<typeof createContributorInsightsService>;
