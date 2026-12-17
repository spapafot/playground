import { request } from '../../../api/client';
import type { Analyzer, BucketFinding } from './access-analyzer-types';

const ACCESS_ANALYZER_PATH = '/s3/access-analyzer';

export const accessAnalyzerApi = {
  getAnalyzer: async () =>
    (await request<{ analyzer: Analyzer | null }>(ACCESS_ANALYZER_PATH)).analyzer,
  createAnalyzer: (name: string) =>
    request<unknown>(ACCESS_ANALYZER_PATH, { method: 'POST', body: { name } }),
  deleteAnalyzer: (name: string) =>
    request<void>(`${ACCESS_ANALYZER_PATH}/analyzers/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),
  listFindings: async () =>
    (await request<{ findings: BucketFinding[] }>(`${ACCESS_ANALYZER_PATH}/findings`)).findings,
  blockPublicAccess: (bucketName: string) =>
    request<void>(
      `${ACCESS_ANALYZER_PATH}/buckets/${encodeURIComponent(bucketName)}/block-public-access`,
      { method: 'POST' },
    ),
};
