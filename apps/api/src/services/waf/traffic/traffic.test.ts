import {
  CloudWatchClient,
  GetMetricDataCommand,
  ListMetricsCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  GetSampledRequestsCommand,
  GetWebACLCommand,
  type VisibilityConfig,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const cloudwatchMock = mockClient(CloudWatchClient);
const send = createTestRoutes();

const ARN = 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/shop/1';
const TIME = new Date('2026-01-01T10:00:00Z');
const WINDOW = `startTime=${TIME.getTime()}&endTime=${TIME.getTime() + 3_600_000}&period=60`;

const visibility = (metricName: string): VisibilityConfig => ({
  MetricName: metricName,
  CloudWatchMetricsEnabled: true,
  SampledRequestsEnabled: true,
});

beforeEach(() => {
  wafMock.reset();
  cloudwatchMock.reset();
  wafMock.on(GetWebACLCommand).resolves({
    LockToken: 'token',
    WebACL: {
      Id: '1',
      Name: 'shop',
      ARN,
      DefaultAction: { Allow: {} },
      VisibilityConfig: visibility('shop-metric'),
      Rules: [
        { Name: 'block', Priority: 0, Statement: {}, VisibilityConfig: visibility('block-metric') },
      ],
    },
  });
});

describe('the traffic of a web ACL', () => {
  it('should read the totals and the metrics that each rule has', async () => {
    const dimensions = (rule: string) => [
      { Name: 'Region', Value: 'Global' },
      { Name: 'Rule', Value: rule },
      { Name: 'WebACL', Value: 'shop-metric' },
    ];
    cloudwatchMock.on(ListMetricsCommand).resolves({
      Metrics: [{ MetricName: 'BlockedRequests', Dimensions: dimensions('block-metric') }],
    });
    cloudwatchMock.on(GetMetricDataCommand).callsFake(({ MetricDataQueries: queries }) => ({
      MetricDataResults: queries.map(({ Id }: { Id: string }) => ({
        Id,
        Timestamps: [TIME],
        Values: [2],
      })),
    }));

    const { body } = await send('GET', `/web-acls/global/shop/1/metrics?${WINDOW}`);

    const points = [{ timestamp: TIME.toISOString(), value: 2 }];
    expect(body.traffic.actions.map(({ label }: { label: string }) => label)).toEqual([
      'ALLOW',
      'BLOCK',
      'CAPTCHA',
      'CHALLENGE',
    ]);
    const label = 'block-metric - BlockedRequests';
    expect(body.traffic.rules).toEqual([{ id: label, label, points }]);
    const metrics = cloudwatchMock
      .commandCalls(GetMetricDataCommand)
      .map(({ args }) => args[0].input.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions);
    expect(metrics).toEqual([dimensions('ALL'), dimensions('block-metric')]);
  });

  it('should read the samples of the default action and of every rule, the newest first', async () => {
    const sample = (time: string, action: string) => ({
      SampledRequests: [
        {
          Weight: 1,
          Timestamp: new Date(time),
          Action: action,
          Request: { ClientIP: '127.0.0.1', Method: 'GET', URI: '/cart' },
        },
      ],
    });
    wafMock
      .on(GetSampledRequestsCommand, { RuleMetricName: 'shop-metric' })
      .resolves(sample('2026-01-01T10:00:00Z', 'ALLOW'))
      .on(GetSampledRequestsCommand, { RuleMetricName: 'block-metric' })
      .resolves(sample('2026-01-01T10:00:01Z', 'BLOCK'));

    const { body } = await send('GET', '/web-acls/global/shop/1/sampled-requests');

    expect(body.sampledRequests).toEqual([
      expect.objectContaining({ metricName: 'block-metric', action: 'BLOCK', uri: '/cart' }),
      expect.objectContaining({ metricName: 'shop-metric', action: 'ALLOW', country: null }),
    ]);
    const [call] = wafMock.commandCalls(GetSampledRequestsCommand);
    expect(call?.args[0].input).toMatchObject({ WebAclArn: ARN, Scope: 'CLOUDFRONT' });
  });
});
