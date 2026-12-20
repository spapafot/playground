import type { MetricStreamDetail } from './metric-streams-types';

export const STREAMS_URL = '/api/cloudwatch/metric-streams';
export const ROLES_URL = '/api/cloudwatch/service-roles';
export const STREAM_NAME = 'lc-all-metrics';
export const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/lc-metrics';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-metric-stream';

export function streamUrl(name: string): string {
  return `${STREAMS_URL}/${encodeURIComponent(name)}`;
}

export function createStream(overrides: Partial<MetricStreamDetail> = {}): MetricStreamDetail {
  return {
    name: STREAM_NAME,
    arn: `arn:aws:cloudwatch:us-east-1:000000000000:metric-stream/${STREAM_NAME}`,
    state: 'running',
    outputFormat: 'json',
    firehoseArn: FIREHOSE_ARN,
    createdAt: '2026-12-18T08:00:00.000Z',
    updatedAt: '2026-12-18T09:00:00.000Z',
    roleArn: ROLE_ARN,
    filterMode: 'include',
    filters: [{ namespace: 'AWS/Lambda', metricNames: ['Errors', 'Duration'] }],
    additionalStatistics: [
      { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99', 'p50'] },
    ],
    tags: { team: 'web' },
    ...overrides,
  };
}
