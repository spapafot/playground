import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { metricTimeWindow, type MetricTimeRangeId } from '../../components/metric-time-range';
import { lambdaApi } from './lambda-api';
import type {
  ExpensiveInvocation,
  FailedInvocation,
  AddPermissionInput,
  CreateAliasInput,
  CreateFunctionInput,
  DeployCodeInput,
  EventSourceMapping,
  FunctionAlias,
  FunctionCode,
  FunctionConfiguration,
  FunctionDetail,
  FunctionMetrics,
  FunctionPolicy,
  FunctionSummary,
  FunctionUrlConfig,
  FunctionUrlInput,
  FunctionUrlUpdate,
  InvocationResult,
  InvokeInput,
  PermissionFields,
  PolicyStatement,
  RecentInvocation,
  RoleOption,
  UpdateAliasInput,
  UpdateConfigurationInput,
} from './lambda-types';

const LATEST_VERSION = '$LATEST';

export const lambdaQueryKeys = {
  all: ['lambda'] as const,
  /** Prefix of every function query; exact for the list itself. */
  functions: ['lambda', 'functions'] as const,
  /** Prefix of every query about one function: detail, code, versions, aliases, triggers. */
  functionScope: (functionName: string) => ['lambda', 'functions', functionName] as const,
  function: (functionName: string, qualifier = LATEST_VERSION) =>
    ['lambda', 'functions', functionName, 'detail', qualifier] as const,
  code: (functionName: string, qualifier = LATEST_VERSION) =>
    ['lambda', 'functions', functionName, 'code', qualifier] as const,
  policyScope: (functionName: string) => ['lambda', 'functions', functionName, 'policy'] as const,
  policy: (functionName: string, qualifier = '') =>
    ['lambda', 'functions', functionName, 'policy', qualifier] as const,
  eventSourceMappings: (functionName: string, qualifier = '') =>
    ['lambda', 'functions', functionName, 'event-source-mappings', qualifier] as const,
  versions: (functionName: string) => ['lambda', 'functions', functionName, 'versions'] as const,
  aliases: (functionName: string) => ['lambda', 'functions', functionName, 'aliases'] as const,
  alias: (functionName: string, aliasName: string) =>
    ['lambda', 'functions', functionName, 'aliases', aliasName] as const,
  functionUrl: (functionName: string) => ['lambda', 'functions', functionName, 'url'] as const,
  invocations: (functionName: string, version = '') =>
    ['lambda', 'functions', functionName, 'invocations', version] as const,
  /** Prefix of the Monitor graphs of every time range. */
  metricsScope: (functionName: string) => ['lambda', 'functions', functionName, 'metrics'] as const,
  metrics: (functionName: string, range: MetricTimeRangeId, resource = '') =>
    ['lambda', 'functions', functionName, 'metrics', range, resource] as const,
  /** The Monitor tab's log tables follow its time range and refresh with the graphs. */
  logTable: (
    functionName: string,
    table: 'expensive' | 'failed',
    range: MetricTimeRangeId,
    version = '',
  ) => ['lambda', 'functions', functionName, 'metrics', table, range, version] as const,
  /** Other services' lists, cached under this service so their pickers refresh independently. */
  roleOptions: ['lambda', 'role-options'] as const,
};

export function useFunctions(): UseQueryResult<FunctionSummary[], ApiError> {
  return useQuery<FunctionSummary[], ApiError>({
    queryKey: lambdaQueryKeys.functions,
    queryFn: lambdaApi.listFunctions,
  });
}

export function useFunction(
  functionName: string,
  qualifier?: string,
): UseQueryResult<FunctionDetail, ApiError> {
  return useQuery<FunctionDetail, ApiError>({
    queryKey: lambdaQueryKeys.function(functionName, qualifier),
    queryFn: () => lambdaApi.getFunction(functionName, qualifier),
  });
}

export function useFunctionCode(
  functionName: string,
  qualifier?: string,
): UseQueryResult<FunctionCode, ApiError> {
  return useQuery<FunctionCode, ApiError>({
    queryKey: lambdaQueryKeys.code(functionName, qualifier),
    queryFn: () => lambdaApi.getCode(functionName, qualifier),
    // A refetch would replace the files under the user's unsaved edits
    refetchOnWindowFocus: false,
  });
}

export function useFunctionPolicy(
  functionName: string,
  qualifier?: string,
): UseQueryResult<FunctionPolicy, ApiError> {
  return useQuery<FunctionPolicy, ApiError>({
    queryKey: lambdaQueryKeys.policy(functionName, qualifier),
    queryFn: () => lambdaApi.getPolicy(functionName, qualifier),
  });
}

export function useEventSourceMappings(
  functionName: string,
  qualifier?: string,
): UseQueryResult<EventSourceMapping[], ApiError> {
  return useQuery<EventSourceMapping[], ApiError>({
    queryKey: lambdaQueryKeys.eventSourceMappings(functionName, qualifier),
    queryFn: () => lambdaApi.listEventSourceMappings(functionName, qualifier),
  });
}

export function useVersions(
  functionName: string,
): UseQueryResult<FunctionConfiguration[], ApiError> {
  return useQuery<FunctionConfiguration[], ApiError>({
    queryKey: lambdaQueryKeys.versions(functionName),
    queryFn: () => lambdaApi.listVersions(functionName),
  });
}

export function useAliases(functionName: string): UseQueryResult<FunctionAlias[], ApiError> {
  return useQuery<FunctionAlias[], ApiError>({
    queryKey: lambdaQueryKeys.aliases(functionName),
    queryFn: () => lambdaApi.listAliases(functionName),
  });
}

export function useAlias(
  functionName: string,
  aliasName: string,
): UseQueryResult<FunctionAlias, ApiError> {
  return useQuery<FunctionAlias, ApiError>({
    queryKey: lambdaQueryKeys.alias(functionName, aliasName),
    queryFn: () => lambdaApi.getAlias(functionName, aliasName),
  });
}

export function useFunctionUrl(
  functionName: string,
): UseQueryResult<FunctionUrlConfig | null, ApiError> {
  return useQuery<FunctionUrlConfig | null, ApiError>({
    queryKey: lambdaQueryKeys.functionUrl(functionName),
    queryFn: () => lambdaApi.getFunctionUrl(functionName),
  });
}

export function useRecentInvocations(
  functionName: string,
  version?: string,
): UseQueryResult<RecentInvocation[], ApiError> {
  return useQuery<RecentInvocation[], ApiError>({
    queryKey: lambdaQueryKeys.invocations(functionName, version),
    queryFn: () => lambdaApi.listRecentInvocations(functionName, version),
  });
}

/** The window is computed when the query runs, so every refetch moves it up to now. */
export function useFunctionMetrics(
  functionName: string,
  range: MetricTimeRangeId,
  resource?: string,
): UseQueryResult<FunctionMetrics, ApiError> {
  return useQuery<FunctionMetrics, ApiError>({
    queryKey: lambdaQueryKeys.metrics(functionName, range, resource),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await lambdaApi.getMetrics(functionName, window, resource) };
    },
  });
}

export function useExpensiveInvocations(
  functionName: string,
  range: MetricTimeRangeId,
  version?: string,
): UseQueryResult<ExpensiveInvocation[], ApiError> {
  return useQuery<ExpensiveInvocation[], ApiError>({
    queryKey: lambdaQueryKeys.logTable(functionName, 'expensive', range, version),
    queryFn: () =>
      lambdaApi.listExpensiveInvocations(functionName, metricTimeWindow(range), version),
  });
}

export function useFailedInvocations(
  functionName: string,
  range: MetricTimeRangeId,
  version?: string,
): UseQueryResult<FailedInvocation[], ApiError> {
  return useQuery<FailedInvocation[], ApiError>({
    queryKey: lambdaQueryKeys.logTable(functionName, 'failed', range, version),
    queryFn: () => lambdaApi.listFailedInvocations(functionName, metricTimeWindow(range), version),
  });
}

/** Roles from the IAM module; fails fast so the form can fall back to a role ARN. */
export function useRoleOptions(): UseQueryResult<RoleOption[], Error> {
  return useQuery<RoleOption[], Error>({
    queryKey: lambdaQueryKeys.roleOptions,
    queryFn: lambdaApi.listRoles,
    retry: false,
  });
}

/** Queues from the SQS module; fails fast so the form can fall back to a queue ARN. */
async function invalidateFunction(queryClient: QueryClient, functionName: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
    queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functionScope(functionName) }),
  ]);
}

export function useCreateFunction(): UseMutationResult<
  FunctionDetail,
  ApiError,
  CreateFunctionInput
> {
  const queryClient = useQueryClient();
  return useMutation<FunctionDetail, ApiError, CreateFunctionInput>({
    mutationFn: lambdaApi.createFunction,
    onSuccess: async () => {
      // A new execution role may have been created as well
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.roleOptions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteFunction(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: lambdaApi.deleteFunction,
    onSuccess: async (_result, functionName) => {
      // Only the unused queries go: removing the open page's query would refetch it into a 404
      // before the page navigates away
      queryClient.removeQueries({
        queryKey: lambdaQueryKeys.functionScope(functionName),
        type: 'inactive',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeployCode(
  functionName: string,
): UseMutationResult<FunctionDetail, ApiError, DeployCodeInput> {
  const queryClient = useQueryClient();
  return useMutation<FunctionDetail, ApiError, DeployCodeInput>({
    mutationFn: (changes) => lambdaApi.deployCode(functionName, changes),
    onSuccess: async (updated) => {
      queryClient.setQueryData(lambdaQueryKeys.function(functionName), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.code(functionName) }),
      ]);
    },
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.code(functionName) });
    },
  });
}

export function useUpdateConfiguration(
  functionName: string,
): UseMutationResult<FunctionDetail, ApiError, UpdateConfigurationInput> {
  const queryClient = useQueryClient();
  return useMutation<FunctionDetail, ApiError, UpdateConfigurationInput>({
    mutationFn: (input) => lambdaApi.updateConfiguration(functionName, input),
    onSuccess: async (updated) => {
      queryClient.setQueryData(lambdaQueryKeys.function(functionName), updated);
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true });
    },
    // The form reads the new state from the cache when the function was changed elsewhere
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.function(functionName) });
    },
  });
}

export function useInvokeFunction(
  functionName: string,
): UseMutationResult<InvocationResult, ApiError, InvokeInput> {
  const queryClient = useQueryClient();
  return useMutation<InvocationResult, ApiError, InvokeInput>({
    mutationFn: (input) => lambdaApi.invoke(functionName, input),
    onSettled: async () => {
      await Promise.all([
        // Every version's list: the prefix without the version
        queryClient.invalidateQueries({
          queryKey: [...lambdaQueryKeys.functionScope(functionName), 'invocations'],
        }),
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.metricsScope(functionName) }),
      ]);
    },
  });
}

export function useRemovePolicyStatement(
  functionName: string,
  qualifier?: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (statementId) =>
      lambdaApi.removePolicyStatement(functionName, statementId, qualifier),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.policyScope(functionName) });
    },
  });
}

export function useAddPolicyStatement(
  functionName: string,
  qualifier?: string,
): UseMutationResult<PolicyStatement, ApiError, AddPermissionInput> {
  const queryClient = useQueryClient();
  return useMutation<PolicyStatement, ApiError, AddPermissionInput>({
    mutationFn: (input) => lambdaApi.addPolicyStatement(functionName, input, qualifier),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.policyScope(functionName) });
    },
  });
}

export interface PolicyStatementUpdate {
  statementId: string;
  fields: PermissionFields;
}

export function useReplacePolicyStatement(
  functionName: string,
  qualifier?: string,
): UseMutationResult<PolicyStatement, ApiError, PolicyStatementUpdate> {
  const queryClient = useQueryClient();
  return useMutation<PolicyStatement, ApiError, PolicyStatementUpdate>({
    mutationFn: ({ statementId, fields }) =>
      lambdaApi.replacePolicyStatement(functionName, statementId, fields, qualifier),
    // A refused edit may still have changed the policy if the old statement could not go back
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.policyScope(functionName) });
    },
  });
}

export function usePublishVersion(
  functionName: string,
): UseMutationResult<FunctionConfiguration, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<FunctionConfiguration, ApiError, string>({
    mutationFn: (description) => lambdaApi.publishVersion(functionName, description),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.versions(functionName) });
    },
  });
}

export function useDeleteVersion(functionName: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (version) => lambdaApi.deleteVersion(functionName, version),
    onSuccess: async (_result, version) => {
      queryClient.removeQueries({
        queryKey: lambdaQueryKeys.function(functionName, version),
        type: 'inactive',
      });
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.versions(functionName) });
    },
  });
}

export function useCreateAlias(
  functionName: string,
): UseMutationResult<FunctionAlias, ApiError, CreateAliasInput> {
  const queryClient = useQueryClient();
  return useMutation<FunctionAlias, ApiError, CreateAliasInput>({
    mutationFn: (input) => lambdaApi.createAlias(functionName, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.aliases(functionName) });
    },
  });
}

export function useUpdateAlias(
  functionName: string,
  aliasName: string,
): UseMutationResult<FunctionAlias, ApiError, UpdateAliasInput> {
  const queryClient = useQueryClient();
  return useMutation<FunctionAlias, ApiError, UpdateAliasInput>({
    mutationFn: (input) => lambdaApi.updateAlias(functionName, aliasName, input),
    // The form needs the stored alias after a refused save
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.aliases(functionName) });
    },
  });
}

export function useDeleteAlias(functionName: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (aliasName) => lambdaApi.deleteAlias(functionName, aliasName),
    onSuccess: async (_result, aliasName) => {
      queryClient.removeQueries({
        queryKey: lambdaQueryKeys.alias(functionName, aliasName),
        type: 'inactive',
      });
      await queryClient.invalidateQueries({
        queryKey: lambdaQueryKeys.aliases(functionName),
        exact: true,
      });
    },
  });
}

async function invalidateFunctionUrl(queryClient: QueryClient, functionName: string) {
  // The URL shows in the function overview, and NONE auth changes the resource-based policy
  await Promise.all([
    invalidateFunction(queryClient, functionName),
    queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functionUrl(functionName) }),
  ]);
}

export function useCreateFunctionUrl(
  functionName: string,
): UseMutationResult<FunctionUrlConfig, ApiError, FunctionUrlInput> {
  const queryClient = useQueryClient();
  return useMutation<FunctionUrlConfig, ApiError, FunctionUrlInput>({
    mutationFn: (input) => lambdaApi.createFunctionUrl(functionName, input),
    onSettled: () => invalidateFunctionUrl(queryClient, functionName),
  });
}

export function useUpdateFunctionUrl(
  functionName: string,
): UseMutationResult<FunctionUrlConfig, ApiError, FunctionUrlUpdate> {
  const queryClient = useQueryClient();
  return useMutation<FunctionUrlConfig, ApiError, FunctionUrlUpdate>({
    mutationFn: (input) => lambdaApi.updateFunctionUrl(functionName, input),
    onSettled: () => invalidateFunctionUrl(queryClient, functionName),
  });
}

export function useDeleteFunctionUrl(
  functionName: string,
): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => lambdaApi.deleteFunctionUrl(functionName),
    onSettled: () => invalidateFunctionUrl(queryClient, functionName),
  });
}
