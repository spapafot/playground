import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { accessAnalyzerApi } from './access-analyzer-api';
import { countExternalAccess, type ExternalAccessCounts } from './access-analyzer-text';
import type { Analyzer, BucketFinding } from './access-analyzer-types';

const keys = {
  analyzer: ['s3', 'access-analyzer', 'analyzer'] as const,
  findings: ['s3', 'access-analyzer', 'findings'] as const,
};

/** The analyzer of the account in this Region, or null when there is none. */
export function useAccountAnalyzer() {
  return useQuery<Analyzer | null, ApiError>({
    queryKey: keys.analyzer,
    queryFn: accessAnalyzerApi.getAnalyzer,
  });
}

/** Only an account with an analyzer has findings; without one the API answers 404. */
export function useBucketFindings({ hasAnalyzer }: { hasAnalyzer: boolean }) {
  return useQuery<BucketFinding[], ApiError>({
    queryKey: keys.findings,
    queryFn: accessAnalyzerApi.listFindings,
    enabled: hasAnalyzer,
  });
}

/** The counts of the bucket list's "External access summary", or null while there are none. */
export function useExternalAccessCounts(): ExternalAccessCounts | null {
  const { data: analyzer } = useAccountAnalyzer();
  const hasAnalyzer = Boolean(analyzer);
  const { data: findings } = useBucketFindings({ hasAnalyzer });
  return hasAnalyzer && findings ? countExternalAccess(findings) : null;
}

export function useCreateAnalyzer() {
  return useInvalidatingMutation(accessAnalyzerApi.createAnalyzer, [keys.analyzer, keys.findings]);
}

export function useDeleteAnalyzer() {
  return useInvalidatingMutation(accessAnalyzerApi.deleteAnalyzer, [keys.analyzer]);
}

export function useBlockPublicAccess() {
  return useInvalidatingMutation(accessAnalyzerApi.blockPublicAccess, [
    keys.findings,
    queryKeys.buckets,
  ]);
}
