import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { invalidateEventBridge } from '../eventbridge-queries';
import type { TagsChange } from '../eventbridge-types';
import type {
  CodeBindingLanguage,
  CodeBindingStatus,
  CreateRegistryInput,
  CreateSchemaInput,
  RegistryDetail,
  RegistrySettings,
  RegistrySummary,
  SchemaDetail,
  SchemaSummary,
  UpdateSchemaInput,
} from './schema-types';
import { schemasApi } from './schemas-api';

const CODE_BINDING_REFRESH_MS = 500;
const CODE_BINDING_IN_PROGRESS = 'CREATE_IN_PROGRESS';

export const schemaKeys = {
  registries: ['eventbridge', 'schema-registries'] as const,
  registry: (registryName: string) => ['eventbridge', 'schema-registries', registryName] as const,
  schemas: (registryName: string) =>
    ['eventbridge', 'schema-registries', registryName, 'schemas'] as const,
  schema: (registryName: string, schemaName: string) =>
    ['eventbridge', 'schema-registries', registryName, 'schemas', schemaName] as const,
  /** Without a version, the latest one. */
  schemaVersion: (registryName: string, schemaName: string, version = 'latest') =>
    ['eventbridge', 'schema-registries', registryName, 'schemas', schemaName, version] as const,
  codeBinding: (registryName: string, schemaName: string, language: string, version: string) =>
    [
      'eventbridge',
      'schema-registries',
      registryName,
      'schemas',
      schemaName,
      'code-bindings',
      language,
      version,
    ] as const,
};

export function useRegistries(): UseQueryResult<RegistrySummary[], ApiError> {
  return useQuery<RegistrySummary[], ApiError>({
    queryKey: schemaKeys.registries,
    queryFn: schemasApi.listRegistries,
  });
}

export function useRegistry(
  registryName: string,
  isEnabled = true,
): UseQueryResult<RegistryDetail, ApiError> {
  return useQuery<RegistryDetail, ApiError>({
    queryKey: schemaKeys.registry(registryName),
    queryFn: () => schemasApi.getRegistry(registryName),
    enabled: isEnabled && registryName !== '',
  });
}

export function useSchemas(
  registryName: string,
  keywords = '',
): UseQueryResult<SchemaSummary[], ApiError> {
  return useQuery<SchemaSummary[], ApiError>({
    // Under the key of the list, so that a change to the registry refreshes the search too
    queryKey: keywords
      ? [...schemaKeys.schemas(registryName), { keywords }]
      : schemaKeys.schemas(registryName),
    queryFn: () => schemasApi.listSchemas(registryName, keywords),
    enabled: registryName !== '',
  });
}

/** Loads a schema through the cache that useSchema fills, for event handlers. */
export function useFetchSchema(): (
  registryName: string,
  schemaName: string,
) => Promise<SchemaDetail> {
  const queryClient = useQueryClient();
  return (registryName, schemaName) =>
    queryClient.fetchQuery<SchemaDetail, ApiError>({
      queryKey: schemaKeys.schemaVersion(registryName, schemaName),
      queryFn: () => schemasApi.getSchema(registryName, schemaName, undefined),
    });
}

export function useSchema(
  registryName: string,
  schemaName: string,
  version: string | undefined,
): UseQueryResult<SchemaDetail, ApiError> {
  return useQuery<SchemaDetail, ApiError>({
    queryKey: schemaKeys.schemaVersion(registryName, schemaName, version),
    queryFn: () => schemasApi.getSchema(registryName, schemaName, version),
    enabled: registryName !== '' && schemaName !== '',
  });
}

/**
 * The code of a version, polled while EventBridge generates it. Enable it only after asking for
 * the code: before that EventBridge answers not found.
 */
export function useCodeBinding(
  registryName: string,
  schemaName: string,
  language: CodeBindingLanguage,
  version: string,
  isEnabled: boolean,
): UseQueryResult<CodeBindingStatus, ApiError> {
  return useQuery<CodeBindingStatus, ApiError>({
    queryKey: schemaKeys.codeBinding(registryName, schemaName, language, version),
    queryFn: () => schemasApi.getCodeBinding(registryName, schemaName, language, version),
    enabled: isEnabled,
    refetchInterval: ({ state }) =>
      state.data?.status === CODE_BINDING_IN_PROGRESS ? CODE_BINDING_REFRESH_MS : false,
  });
}

function useSchemaMutation<Variables, Result>(
  mutationFn: (variables: Variables) => Promise<Result>,
  deletedKey?: (variables: Variables) => readonly string[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // After a refused save too: the form then takes over the new state
    onSettled: (_result, _error, variables) =>
      invalidateEventBridge(queryClient, deletedKey ? [deletedKey(variables)] : []),
  });
}

export function useCreateRegistry() {
  return useSchemaMutation((input: CreateRegistryInput) => schemasApi.createRegistry(input));
}

export function useUpdateRegistry(registryName: string) {
  return useSchemaMutation(
    ({ settings, loaded }: { settings: RegistrySettings; loaded: RegistrySettings }) =>
      schemasApi.updateRegistry(registryName, settings, loaded),
  );
}

export function useDeleteRegistry() {
  return useSchemaMutation(schemasApi.deleteRegistry, schemaKeys.registry);
}

export function useCreateSchema() {
  return useSchemaMutation(
    ({ registryName, ...input }: CreateSchemaInput & { registryName: string }) =>
      schemasApi.createSchema(registryName, input),
  );
}

export function useUpdateSchema(registryName: string, schemaName: string) {
  return useSchemaMutation((input: UpdateSchemaInput) =>
    schemasApi.updateSchema(registryName, schemaName, input),
  );
}

export function useSetSchemaTags(registryName: string, schemaName: string) {
  return useSchemaMutation((change: TagsChange) =>
    schemasApi.setSchemaTags(registryName, schemaName, change),
  );
}

export function useDeleteSchema(registryName: string) {
  return useSchemaMutation(
    (schemaName: string) => schemasApi.deleteSchema(registryName, schemaName),
    (schemaName) => schemaKeys.schema(registryName, schemaName),
  );
}

export function useDeleteSchemaVersion(registryName: string, schemaName: string) {
  return useSchemaMutation(
    (version: string) => schemasApi.deleteSchemaVersion(registryName, schemaName, version),
    (version) => [...schemaKeys.schema(registryName, schemaName), version],
  );
}

export function useGenerateCodeBinding(registryName: string, schemaName: string) {
  const queryClient = useQueryClient();
  return useMutation<
    CodeBindingStatus,
    ApiError,
    { language: CodeBindingLanguage; version: string }
  >({
    mutationFn: ({ language, version }) =>
      schemasApi.generateCodeBinding(registryName, schemaName, language, version),
    onSuccess: (status, { language, version }) =>
      queryClient.setQueryData(
        schemaKeys.codeBinding(registryName, schemaName, language, version),
        status,
      ),
  });
}

export function useDiscoverSchema() {
  return useMutation<string, ApiError, { event: string; type: CreateSchemaInput['type'] }>({
    mutationFn: ({ event, type }) => schemasApi.discoverSchema(event, type),
  });
}

/** The schema as JSON Schema Draft 4, which EventBridge gives only for AWS events. */
export function useExportedSchema(
  registryName: string,
  schemaName: string,
  version: string,
): UseQueryResult<string, ApiError> {
  return useQuery<string, ApiError>({
    queryKey: [...schemaKeys.schema(registryName, schemaName), 'export', version],
    queryFn: () => schemasApi.exportSchema(registryName, schemaName, version),
  });
}
