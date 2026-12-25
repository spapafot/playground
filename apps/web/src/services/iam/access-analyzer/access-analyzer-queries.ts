import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useIamMutation } from '../iam-queries';
import type { TagsChange } from '../iam-types';
import {
  type Analyzer,
  accessAnalyzerApi,
  type ArchiveRule,
  type ArchiveRuleEdit,
  type ArchiveRuleInput,
  type CreateAnalyzerInput,
  type Finding,
  type FindingStatus,
} from './access-analyzer-api';

/** Under ['iam', ...] so useIamMutation refreshes them with the rest of IAM. */
export const accessAnalyzerQueryKeys = {
  analyzers: ['iam', 'access-analyzer', 'analyzers'] as const,
  analyzer: (name: string) => ['iam', 'access-analyzer', 'analyzers', name] as const,
  findings: (name: string, status: FindingStatus | undefined) =>
    ['iam', 'access-analyzer', 'analyzers', name, 'findings', status ?? 'ALL'] as const,
  finding: (name: string, findingId: string) =>
    ['iam', 'access-analyzer', 'analyzers', name, 'finding', findingId] as const,
  archiveRules: (name: string) =>
    ['iam', 'access-analyzer', 'analyzers', name, 'archive-rules'] as const,
  archiveRule: (name: string, ruleName: string) =>
    ['iam', 'access-analyzer', 'analyzers', name, 'archive-rules', ruleName] as const,
};

export function useAnalyzers(): UseQueryResult<Analyzer[], ApiError> {
  return useQuery<Analyzer[], ApiError>({
    queryKey: accessAnalyzerQueryKeys.analyzers,
    queryFn: accessAnalyzerApi.listAnalyzers,
  });
}

export function useAnalyzer(name: string): UseQueryResult<Analyzer, ApiError> {
  return useQuery<Analyzer, ApiError>({
    queryKey: accessAnalyzerQueryKeys.analyzer(name),
    queryFn: () => accessAnalyzerApi.getAnalyzer(name),
  });
}

export function useFindings(
  analyzerName: string | null,
  status: FindingStatus | undefined,
): UseQueryResult<Finding[], ApiError> {
  return useQuery<Finding[], ApiError>({
    queryKey: accessAnalyzerQueryKeys.findings(analyzerName ?? '', status),
    queryFn: () => accessAnalyzerApi.listFindings(analyzerName ?? '', status),
    enabled: analyzerName !== null,
  });
}

export function useFinding(analyzerName: string, findingId: string) {
  return useQuery<Finding, ApiError>({
    queryKey: accessAnalyzerQueryKeys.finding(analyzerName, findingId),
    queryFn: () => accessAnalyzerApi.getFinding(analyzerName, findingId),
  });
}

export function useArchiveRules(analyzerName: string): UseQueryResult<ArchiveRule[], ApiError> {
  return useQuery<ArchiveRule[], ApiError>({
    queryKey: accessAnalyzerQueryKeys.archiveRules(analyzerName),
    queryFn: () => accessAnalyzerApi.listArchiveRules(analyzerName),
  });
}

export function useArchiveRule(
  analyzerName: string,
  ruleName: string,
): UseQueryResult<ArchiveRule, ApiError> {
  return useQuery<ArchiveRule, ApiError>({
    queryKey: accessAnalyzerQueryKeys.archiveRule(analyzerName, ruleName),
    queryFn: () => accessAnalyzerApi.getArchiveRule(analyzerName, ruleName),
  });
}

export function useCreateAnalyzer() {
  return useIamMutation((input: CreateAnalyzerInput) => accessAnalyzerApi.createAnalyzer(input));
}

export function useDeleteAnalyzer() {
  return useIamMutation(
    (name: string) => accessAnalyzerApi.deleteAnalyzer(name),
    (name) => [accessAnalyzerQueryKeys.analyzer(name)],
  );
}

export function useSetAnalyzerTags(name: string) {
  return useIamMutation((change: TagsChange) => accessAnalyzerApi.setAnalyzerTags(name, change));
}

export function useRescanFinding(analyzerName: string) {
  return useIamMutation((findingId: string) =>
    accessAnalyzerApi.rescanFinding(analyzerName, findingId),
  );
}

export function useCreateArchiveRule(analyzerName: string) {
  return useIamMutation((input: ArchiveRuleInput & { ruleName: string }) =>
    accessAnalyzerApi.createArchiveRule(analyzerName, input),
  );
}

export function useUpdateArchiveRule(analyzerName: string, ruleName: string) {
  return useIamMutation((edit: ArchiveRuleEdit) =>
    accessAnalyzerApi.updateArchiveRule(analyzerName, ruleName, edit),
  );
}

export function useApplyArchiveRule(analyzerName: string) {
  return useIamMutation((ruleName: string) =>
    accessAnalyzerApi.applyArchiveRule(analyzerName, ruleName),
  );
}

export function useDeleteArchiveRule(analyzerName: string) {
  return useIamMutation(
    (ruleName: string) => accessAnalyzerApi.deleteArchiveRule(analyzerName, ruleName),
    (ruleName) => [accessAnalyzerQueryKeys.archiveRule(analyzerName, ruleName)],
  );
}
