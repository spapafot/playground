import {
  type CloudWatchClient,
  type Dimension,
  ListMetricsCommand,
} from '@aws-sdk/client-cloudwatch';
import type { Scope } from '@aws-sdk/client-wafv2';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import { readEach } from '../../shared/read-each.js';

const NAMESPACE = 'AWS/WAFV2';
/** The value of the dimension Rule for the counts of all rules together. */
const ALL_RULES = 'ALL';
const GLOBAL_REGION = 'Global';

/** What WAF did in the end with a request. A counted one is also in one of these. */
const ACTION_METRICS: readonly MetricDefinition[] = [
  { id: 'allowed', label: 'ALLOW', metricName: 'AllowedRequests', stat: 'Sum' },
  { id: 'blocked', label: 'BLOCK', metricName: 'BlockedRequests', stat: 'Sum' },
  { id: 'captcha', label: 'CAPTCHA', metricName: 'CaptchaRequests', stat: 'Sum' },
  { id: 'challenge', label: 'CHALLENGE', metricName: 'ChallengeRequests', stat: 'Sum' },
];

export interface TrafficDto {
  /** The requests by what WAF did with them. */
  actions: MetricSeries[];
  /** What each rule did, by its metric name. The default action has that of the web ACL. */
  rules: MetricSeries[];
}

export interface TrafficSource {
  scope: Scope;
  region: string;
  /** The metric name of the web ACL. */
  metricName: string;
}

const toDimensions = ({ scope, region, metricName }: TrafficSource, rule: string): Dimension[] => [
  { Name: 'Region', Value: scope === 'CLOUDFRONT' ? GLOBAL_REGION : region },
  { Name: 'Rule', Value: rule },
  { Name: 'WebACL', Value: metricName },
];

/** The metric names that each rule of the web ACL has data for, by the name of the rule. */
async function listRuleMetrics(
  client: CloudWatchClient,
  source: TrafficSource,
): Promise<Map<string, string[]>> {
  const namesByRule = new Map<string, string[]>();
  const [region, , webAcl] = toDimensions(source, ALL_RULES);
  let nextToken: string | undefined;
  do {
    const answer = await client.send(
      new ListMetricsCommand({
        Namespace: NAMESPACE,
        Dimensions: [region, webAcl].filter((dimension) => dimension !== undefined),
        NextToken: nextToken,
      }),
    );
    for (const { MetricName: metricName, Dimensions: dimensions = [] } of answer.Metrics ?? []) {
      const rule = dimensions.find(({ Name: name }) => name === 'Rule')?.Value;
      if (!rule || !metricName) continue;
      namesByRule.set(rule, [...(namesByRule.get(rule) ?? []), metricName]);
    }
    nextToken = answer.NextToken;
  } while (nextToken);
  return namesByRule;
}

export async function readTraffic(
  client: CloudWatchClient,
  source: TrafficSource,
  window: MetricWindow,
): Promise<TrafficDto> {
  const readRule = (rule: string, metrics: readonly MetricDefinition[]) =>
    getResourceMetrics(client, {
      namespace: NAMESPACE,
      dimensions: toDimensions(source, rule),
      metrics,
      window,
    });

  const [actions, namesByRule] = await Promise.all([
    readRule(ALL_RULES, ACTION_METRICS),
    listRuleMetrics(client, source),
  ]);
  const rules = await readEach([...namesByRule].sort(), async ([rule, metricNames]) => {
    const series = await readRule(
      rule,
      metricNames.sort().map((metricName, index) => ({
        id: `m${index}`,
        label: `${rule} - ${metricName}`,
        metricName,
        stat: 'Sum',
      })),
    );
    return series.map((metric) => ({ ...metric, id: metric.label }));
  });
  return { actions, rules: rules.flat() };
}
