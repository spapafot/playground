import { GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  DescribeFieldIndexesCommand,
  DescribeSubscriptionFiltersCommand,
  GetTransformerCommand,
  type ListAggregateLogGroupSummariesGroupBy,
  type LogGroup,
  ListSyslogConfigurationsCommand,
  paginateDescribeLogGroups,
  paginateListAggregateLogGroupSummaries,
  paginateListLogAnomalyDetectors,
} from '@aws-sdk/client-cloudwatch-logs';
import { logGroupNameFromArn } from './anomaly-detectors-service.js';
import type { ContributorInsightsService } from './contributor-insights-service.js';
import { type LogSettingsClients, describeLogGroup } from './log-settings-clients.js';

/** Sensitive data is counted over the last two weeks: older events are refused at ingestion. */
export const SENSITIVE_DATA_WINDOW_SECONDS = 14 * 24 * 60 * 60;
const MS_PER_SECOND = 1000;
const SENSITIVE_DATA_METRIC = 'LogEventsWithFindings';
const LOGS_NAMESPACE = 'AWS/Logs';
/** GetMetricData takes up to 500 queries per request. */
const MAX_METRIC_QUERIES = 500;
/** Subscription filters are read per group; this keeps a page of 50 groups to a few at a time. */
const SUBSCRIPTION_READ_CONCURRENCY = 5;

/** What the log groups list shows beside DescribeLogGroups' own fields. */
export interface LogGroupSettingsSummary {
  name: string;
  /** ACTIVATED, DELETED, ARCHIVED or DISABLED; null for a group that never had a policy. */
  dataProtectionStatus: string | null;
  bearerTokenAuthentication: boolean;
  /** The account retention policy that applies to the group, if any. */
  accountRetentionPolicy: string | null;
  /** Null when the filters could not be read. */
  subscriptionFilterCount: number | null;
  anomalyDetectorCount: number;
  contributorInsightsRuleCount: number;
  /** Events with sensitive data found in the last two weeks; null when unknown. */
  sensitiveDataCount: number | null;
}

/** The log group page adds the settings that take one request per group. */
export interface LogGroupSettingsDetail extends LogGroupSettingsSummary {
  hasTransformer: boolean;
  customFieldIndexCount: number;
  syslogIngestion: boolean;
}

export interface DataSourceSummary {
  name: string;
  type: string;
  format: string | null;
  logGroupCount: number;
}

async function mapWithConcurrency<Item, Result>(
  items: readonly Item[],
  limit: number,
  map: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = new Array<Result>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await map(items[index] as Item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function countBy(names: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

export function createSettingsSummaryService(
  clients: LogSettingsClients,
  contributorInsights: ContributorInsightsService,
) {
  async function anomalyDetectorCounts(): Promise<Map<string, number>> {
    const names: string[] = [];
    const pages = paginateListLogAnomalyDetectors(
      { client: clients.logs(), stopOnSameToken: true },
      {},
    );
    for await (const page of pages) {
      for (const detector of page.anomalyDetectors ?? []) {
        names.push(...(detector.logGroupArnList ?? []).map(logGroupNameFromArn));
      }
    }
    return countBy(names);
  }

  async function ruleCounts(): Promise<Map<string, number>> {
    const rules = await contributorInsights.listRules();
    return countBy(rules.flatMap((rule) => rule.logGroupNames));
  }

  async function subscriptionFilterCount(logGroupName: string): Promise<number | null> {
    try {
      const response = await clients
        .logs()
        .send(new DescribeSubscriptionFiltersCommand({ logGroupName }));
      return response.subscriptionFilters?.length ?? 0;
    } catch {
      // A group deleted while the list was open has no filters to count
      return null;
    }
  }

  /** The Sum of LogEventsWithFindings per group over the window, 500 groups per request. */
  async function sensitiveDataCounts(names: readonly string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - SENSITIVE_DATA_WINDOW_SECONDS * MS_PER_SECOND);
    for (let offset = 0; offset < names.length; offset += MAX_METRIC_QUERIES) {
      const chunk = names.slice(offset, offset + MAX_METRIC_QUERIES);
      const response = await clients.cloudwatch().send(
        new GetMetricDataCommand({
          StartTime: startTime,
          EndTime: endTime,
          MetricDataQueries: chunk.map((name, index) => ({
            Id: `g${index}`,
            MetricStat: {
              Metric: {
                Namespace: LOGS_NAMESPACE,
                MetricName: SENSITIVE_DATA_METRIC,
                Dimensions: [
                  { Name: 'DataProtectionOperation', Value: 'Audit' },
                  { Name: 'LogGroupName', Value: name },
                ],
              },
              Period: SENSITIVE_DATA_WINDOW_SECONDS,
              Stat: 'Sum',
            },
          })),
        }),
      );
      for (const result of response.MetricDataResults ?? []) {
        const name = chunk[Number((result.Id ?? '').slice(1))];
        if (name === undefined) continue;
        counts.set(
          name,
          (result.Values ?? []).reduce((sum, value) => sum + value, 0),
        );
      }
    }
    return counts;
  }

  async function listSummaries(groups: readonly LogGroup[]): Promise<LogGroupSettingsSummary[]> {
    const names = groups.map((group) => group.logGroupName ?? '');
    const [detectors, rules, sensitive, subscriptions] = await Promise.all([
      anomalyDetectorCounts(),
      ruleCounts(),
      sensitiveDataCounts(names).catch(() => null),
      mapWithConcurrency(names, SUBSCRIPTION_READ_CONCURRENCY, subscriptionFilterCount),
    ]);
    return groups.map((group, index) => {
      const name = names[index] ?? '';
      return {
        name,
        dataProtectionStatus: group.dataProtectionStatus ?? null,
        bearerTokenAuthentication: group.bearerTokenAuthenticationEnabled ?? false,
        accountRetentionPolicy: group.retentionPolicyName ?? null,
        subscriptionFilterCount: subscriptions[index] ?? null,
        anomalyDetectorCount: detectors.get(name) ?? 0,
        contributorInsightsRuleCount: rules.get(name) ?? 0,
        sensitiveDataCount: sensitive ? (sensitive.get(name) ?? 0) : null,
      };
    });
  }

  /** Every log group's summary, for the log groups list. */
  async function listAllSummaries(): Promise<LogGroupSettingsSummary[]> {
    const groups: LogGroup[] = [];
    const pages = paginateDescribeLogGroups({ client: clients.logs(), stopOnSameToken: true }, {});
    for await (const page of pages) groups.push(...(page.logGroups ?? []));
    return listSummaries(groups);
  }

  async function getDetail(logGroupName: string): Promise<LogGroupSettingsDetail> {
    const group = await describeLogGroup(clients.logs(), logGroupName);
    const [[summary], transformer, indexes, syslog] = await Promise.all([
      listSummaries([group]),
      clients.logs().send(new GetTransformerCommand({ logGroupIdentifier: logGroupName })),
      clients.logs().send(new DescribeFieldIndexesCommand({ logGroupIdentifiers: [logGroupName] })),
      clients
        .logs()
        .send(new ListSyslogConfigurationsCommand({ logGroupIdentifier: group.logGroupArn })),
    ]);
    return {
      ...(summary as LogGroupSettingsSummary),
      hasTransformer: (transformer.transformerConfig ?? []).length > 0,
      customFieldIndexCount: (indexes.fieldIndexes ?? []).filter(
        (index) => index.indexCategory !== 'DEFAULT',
      ).length,
      syslogIngestion: (syslog.syslogConfigurations ?? []).length > 0,
    };
  }

  async function listDataSources(
    groupBy: ListAggregateLogGroupSummariesGroupBy,
  ): Promise<DataSourceSummary[]> {
    const sources: DataSourceSummary[] = [];
    const pages = paginateListAggregateLogGroupSummaries(
      { client: clients.logs(), stopOnSameToken: true },
      { groupBy },
    );
    for await (const page of pages) {
      for (const summary of page.aggregateLogGroupSummaries ?? []) {
        const identifiers = new Map(
          (summary.groupingIdentifiers ?? []).map((identifier) => [
            identifier.key ?? '',
            identifier.value ?? '',
          ]),
        );
        sources.push({
          name: identifiers.get('dataSource.Name') ?? '',
          type: identifiers.get('dataSource.Type') ?? '',
          format: identifiers.get('dataSource.Format') ?? null,
          logGroupCount: summary.logGroupCount ?? 0,
        });
      }
    }
    return sources;
  }

  return { listAllSummaries, getDetail, listDataSources };
}

export type SettingsSummaryService = ReturnType<typeof createSettingsSummaryService>;
