import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { telemetryApi } from './telemetry-api';
import type {
  AssociateDataSourceInput,
  CreateS3TableIntegrationInput,
  CreateTelemetryRuleInput,
  OTelEnrichment,
  OTelEnrichmentInput,
  PipelineTestInput,
  PipelineTestResult,
  ResourceTelemetry,
  S3TableIntegration,
  S3TableIntegrationDataSource,
  TelemetryEnrichment,
  TelemetryEvaluation,
  TelemetryPipelineDetail,
  TelemetryPipelineSummary,
  TelemetryRuleDetail,
  TelemetryRuleEdit,
  TelemetryRuleSummary,
} from './telemetry-types';

// Evaluation and pipelines pass through STARTING / CREATING for about a second
const TRANSITION_REFETCH_MS = 2000;
const EVALUATION_TRANSITIONS = new Set(['STARTING', 'STOPPING']);
const PIPELINE_TRANSITIONS = new Set(['CREATING', 'UPDATING', 'DELETING']);
// A removed data source is listed while its data is deleted, a few seconds on the emulator
const DATA_SOURCE_REMOVING = 'DATA_SOURCE_DELETE_IN_PROGRESS';

export const telemetryQueryKeys = {
  evaluation: ['cloudwatch', 'telemetry', 'evaluation'] as const,
  resources: ['cloudwatch', 'telemetry', 'resources'] as const,
  rules: ['cloudwatch', 'telemetry', 'rules'] as const,
  rule: (name: string) => ['cloudwatch', 'telemetry', 'rules', name] as const,
  pipelines: ['cloudwatch', 'telemetry', 'pipelines'] as const,
  pipeline: (name: string) => ['cloudwatch', 'telemetry', 'pipelines', name] as const,
  enrichment: ['cloudwatch', 'telemetry', 'enrichment'] as const,
  otelEnrichment: ['cloudwatch', 'telemetry', 'otel-enrichment'] as const,
  s3TableIntegrations: ['cloudwatch', 'telemetry', 's3-table-integrations'] as const,
  s3TableIntegrationSources: (integrationArn: string) =>
    ['cloudwatch', 'telemetry', 's3-table-integrations', integrationArn, 'sources'] as const,
};

export function useTelemetryEvaluation(): UseQueryResult<TelemetryEvaluation, ApiError> {
  return useQuery<TelemetryEvaluation, ApiError>({
    queryKey: telemetryQueryKeys.evaluation,
    queryFn: telemetryApi.getEvaluation,
    refetchInterval: (query) =>
      EVALUATION_TRANSITIONS.has(query.state.data?.status ?? '') ? TRANSITION_REFETCH_MS : false,
  });
}

export function useSetTelemetryEvaluation(): UseMutationResult<
  TelemetryEvaluation,
  ApiError,
  boolean
> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryEvaluation, ApiError, boolean>({
    mutationFn: telemetryApi.setEvaluation,
    onSuccess: (evaluation) => {
      queryClient.setQueryData(telemetryQueryKeys.evaluation, evaluation);
      void queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.resources });
    },
  });
}

export function useResourceTelemetry(
  enabled: boolean,
): UseQueryResult<ResourceTelemetry[], ApiError> {
  return useQuery<ResourceTelemetry[], ApiError>({
    queryKey: telemetryQueryKeys.resources,
    queryFn: telemetryApi.listResources,
    enabled,
  });
}

export function useTelemetryRules(): UseQueryResult<TelemetryRuleSummary[], ApiError> {
  return useQuery<TelemetryRuleSummary[], ApiError>({
    queryKey: telemetryQueryKeys.rules,
    queryFn: telemetryApi.listRules,
  });
}

export function useTelemetryRule(name: string): UseQueryResult<TelemetryRuleDetail, ApiError> {
  return useQuery<TelemetryRuleDetail, ApiError>({
    queryKey: telemetryQueryKeys.rule(name),
    queryFn: () => telemetryApi.getRule(name),
  });
}

export function useCreateTelemetryRule(): UseMutationResult<
  TelemetryRuleDetail,
  ApiError,
  CreateTelemetryRuleInput
> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryRuleDetail, ApiError, CreateTelemetryRuleInput>({
    mutationFn: telemetryApi.createRule,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.rules }),
  });
}

export function useUpdateTelemetryRule(
  name: string,
): UseMutationResult<TelemetryRuleDetail, ApiError, TelemetryRuleEdit> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryRuleDetail, ApiError, TelemetryRuleEdit>({
    mutationFn: (edit) => telemetryApi.updateRule(name, edit),
    // Also after a failure: the rule may have changed elsewhere
    onSettled: () => queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.rules }),
  });
}

export function useDeleteTelemetryRule(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: telemetryApi.deleteRule,
    // Only the list: an open rule query would refetch into a 404
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.rules, exact: true }),
  });
}

export function useTelemetryPipelines(): UseQueryResult<TelemetryPipelineSummary[], ApiError> {
  return useQuery<TelemetryPipelineSummary[], ApiError>({
    queryKey: telemetryQueryKeys.pipelines,
    queryFn: telemetryApi.listPipelines,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((pipeline) => PIPELINE_TRANSITIONS.has(pipeline.status))
        ? TRANSITION_REFETCH_MS
        : false,
  });
}

export function useTelemetryPipeline(
  name: string,
): UseQueryResult<TelemetryPipelineDetail, ApiError> {
  return useQuery<TelemetryPipelineDetail, ApiError>({
    queryKey: telemetryQueryKeys.pipeline(name),
    queryFn: () => telemetryApi.getPipeline(name),
  });
}

export function useCreateTelemetryPipeline(): UseMutationResult<
  TelemetryPipelineDetail,
  ApiError,
  { name: string; configuration: string }
> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryPipelineDetail, ApiError, { name: string; configuration: string }>({
    mutationFn: telemetryApi.createPipeline,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.pipelines }),
  });
}

export function useUpdateTelemetryPipeline(
  name: string,
): UseMutationResult<TelemetryPipelineDetail, ApiError, { configuration: string; loaded: string }> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryPipelineDetail, ApiError, { configuration: string; loaded: string }>({
    mutationFn: (edit) => telemetryApi.updatePipeline(name, edit),
    onSettled: () => queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.pipelines }),
  });
}

export function useDeleteTelemetryPipeline(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: telemetryApi.deletePipeline,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.pipelines, exact: true }),
  });
}

export function useTestTelemetryPipeline(): UseMutationResult<
  PipelineTestResult[],
  ApiError,
  PipelineTestInput
> {
  return useMutation<PipelineTestResult[], ApiError, PipelineTestInput>({
    mutationFn: telemetryApi.testPipeline,
  });
}

export function useRefreshTelemetryPipeline(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: telemetryApi.refreshPipeline,
    onSuccess: (_result, name) => {
      void queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.pipelines, exact: true });
      void queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.pipeline(name) });
    },
  });
}

export function useTelemetryEnrichment(): UseQueryResult<TelemetryEnrichment, ApiError> {
  return useQuery<TelemetryEnrichment, ApiError>({
    queryKey: telemetryQueryKeys.enrichment,
    queryFn: telemetryApi.getTelemetryEnrichment,
  });
}

export function useSetTelemetryEnrichment(): UseMutationResult<
  TelemetryEnrichment,
  ApiError,
  boolean
> {
  const queryClient = useQueryClient();
  return useMutation<TelemetryEnrichment, ApiError, boolean>({
    mutationFn: telemetryApi.setTelemetryEnrichment,
    onSuccess: (enrichment) => queryClient.setQueryData(telemetryQueryKeys.enrichment, enrichment),
  });
}

export function useOTelEnrichment(): UseQueryResult<OTelEnrichment, ApiError> {
  return useQuery<OTelEnrichment, ApiError>({
    queryKey: telemetryQueryKeys.otelEnrichment,
    queryFn: telemetryApi.getOTelEnrichment,
  });
}

export function useSetOTelEnrichment(): UseMutationResult<
  OTelEnrichment,
  ApiError,
  OTelEnrichmentInput
> {
  const queryClient = useQueryClient();
  return useMutation<OTelEnrichment, ApiError, OTelEnrichmentInput>({
    mutationFn: telemetryApi.setOTelEnrichment,
    onSuccess: (otelEnrichment) =>
      queryClient.setQueryData(telemetryQueryKeys.otelEnrichment, otelEnrichment),
    // It may have been changed elsewhere
    onError: () => queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.otelEnrichment }),
  });
}

export function useS3TableIntegrations(): UseQueryResult<S3TableIntegration[], ApiError> {
  return useQuery<S3TableIntegration[], ApiError>({
    queryKey: telemetryQueryKeys.s3TableIntegrations,
    queryFn: telemetryApi.listS3TableIntegrations,
  });
}

export function useCreateS3TableIntegration(): UseMutationResult<
  S3TableIntegration,
  ApiError,
  CreateS3TableIntegrationInput
> {
  const queryClient = useQueryClient();
  return useMutation<S3TableIntegration, ApiError, CreateS3TableIntegrationInput>({
    mutationFn: telemetryApi.createS3TableIntegration,
    // A failed create can still have tried a new role, so the role list is read again either way
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: telemetryQueryKeys.s3TableIntegrations }),
        queryClient.invalidateQueries({ queryKey: serviceRolesQueryKey('cloudwatch') }),
      ]),
  });
}

export function useS3TableIntegrationSources(
  integrationArn: string,
): UseQueryResult<S3TableIntegrationDataSource[], ApiError> {
  return useQuery<S3TableIntegrationDataSource[], ApiError>({
    queryKey: telemetryQueryKeys.s3TableIntegrationSources(integrationArn),
    queryFn: () => telemetryApi.listS3TableIntegrationSources(integrationArn),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((source) => source.status === DATA_SOURCE_REMOVING)
        ? TRANSITION_REFETCH_MS
        : false,
  });
}

export function useAssociateS3TableIntegrationSource(
  integrationArn: string,
): UseMutationResult<string, ApiError, AssociateDataSourceInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, AssociateDataSourceInput>({
    mutationFn: (input) => telemetryApi.associateS3TableIntegrationSource(integrationArn, input),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: telemetryQueryKeys.s3TableIntegrationSources(integrationArn),
        exact: true,
      }),
  });
}

export function useDisassociateS3TableIntegrationSource(
  integrationArn: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (identifier) =>
      telemetryApi.disassociateS3TableIntegrationSource(integrationArn, identifier),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: telemetryQueryKeys.s3TableIntegrationSources(integrationArn),
        exact: true,
      }),
  });
}

export function useDeleteS3TableIntegration(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: telemetryApi.deleteS3TableIntegration,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: telemetryQueryKeys.s3TableIntegrations,
        exact: true,
      }),
  });
}
