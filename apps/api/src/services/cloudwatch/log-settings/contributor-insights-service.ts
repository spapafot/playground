import {
  DeleteInsightRulesCommand,
  DisableInsightRulesCommand,
  EnableInsightRulesCommand,
  GetInsightRuleReportCommand,
  type InsightRule,
  PutInsightRuleCommand,
  paginateDescribeInsightRules,
} from '@aws-sdk/client-cloudwatch';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import type { LogSettingsClients } from './log-settings-clients.js';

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

export function buildRuleBody(input: ContributorInsightsRuleInput): string {
  return JSON.stringify({
    Schema: RULE_SCHEMA,
    LogGroupNames: input.logGroupNames,
    LogFormat: input.logFormat,
    Contribution: {
      Keys: input.keys,
      ...(input.aggregateOn === 'Sum' && input.valueField ? { ValueOf: input.valueField } : {}),
      Filters: input.filters.map((filter) => ({
        Match: filter.match,
        [filter.operator]: filterValue(filter),
      })),
    },
    AggregateOn: input.aggregateOn,
  });
}

export function createContributorInsightsService(clients: LogSettingsClients) {
  async function listRules(): Promise<ContributorInsightsRule[]> {
    const rules: ContributorInsightsRule[] = [];
    const pages = paginateDescribeInsightRules(
      { client: clients.cloudwatch(), stopOnSameToken: true },
      {},
    );
    for await (const page of pages) {
      for (const rule of page.InsightRules ?? []) {
        const parsed = toContributorInsightsRule(rule);
        if (parsed) rules.push(parsed);
      }
    }
    return rules;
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

  /** PutInsightRule with an existing name replaces the rule's definition and state. */
  async function updateRule(
    name: string,
    input: Omit<ContributorInsightsRuleInput, 'name'>,
  ): Promise<ContributorInsightsRule> {
    await getRule(name);
    await clients.cloudwatch().send(
      new PutInsightRuleCommand({
        RuleName: name,
        RuleState: input.enabled ? 'ENABLED' : 'DISABLED',
        RuleDefinition: buildRuleBody({ ...input, name }),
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
    createRule,
    updateRule,
    setRuleEnabled,
    deleteRule,
    getReport,
  };
}

export type ContributorInsightsService = ReturnType<typeof createContributorInsightsService>;
