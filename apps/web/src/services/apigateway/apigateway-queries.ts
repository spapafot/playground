import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { apigatewayApi } from './apigateway-api';
import type {
  AccountSettings,
  ApiProtocol,
  ApiSummary,
  CorsChanges,
  CreateHttpApiInput,
  CreateHttpStageInput,
  CreateMethodInput,
  CreateRestApiInput,
  CreateRouteInput,
  DeployRestApiInput,
  Deployment,
  HttpApiDetail,
  HttpIntegration,
  HttpRoute,
  HttpStage,
  IntegrationInput,
  ReimportInput,
  ReimportResult,
  RestApiDetail,
  RestMethodDetail,
  RestResource,
  RestStage,
  RouteSettingsInput,
  SaveTagsInput,
  TaggableApiKind,
  TestInvokeInput,
  TestInvokeResult,
  UpdateRouteInput,
} from './apigateway-types';

export const apigatewayKeys = {
  all: ['apigateway'] as const,
  apis: ['apigateway', 'apis'] as const,
  httpApi: (apiId: string) => ['apigateway', 'http-apis', apiId] as const,
  httpRoutes: (apiId: string) => ['apigateway', 'http-apis', apiId, 'routes'] as const,
  httpIntegrations: (apiId: string) => ['apigateway', 'http-apis', apiId, 'integrations'] as const,
  httpStages: (apiId: string) => ['apigateway', 'http-apis', apiId, 'stages'] as const,
  restApi: (apiId: string) => ['apigateway', 'rest-apis', apiId] as const,
  restResources: (apiId: string) => ['apigateway', 'rest-apis', apiId, 'resources'] as const,
  restMethod: (apiId: string, resourceId: string, httpMethod: string) =>
    ['apigateway', 'rest-apis', apiId, 'methods', resourceId, httpMethod] as const,
  restStages: (apiId: string) => ['apigateway', 'rest-apis', apiId, 'stages'] as const,
  restDeployments: (apiId: string) => ['apigateway', 'rest-apis', apiId, 'deployments'] as const,
  account: ['apigateway', 'account'] as const,
  apiTags: (kind: TaggableApiKind, apiId: string) =>
    ['apigateway', kind === 'http' ? 'http-apis' : 'rest-apis', apiId, 'tags'] as const,
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

async function invalidateApiList(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useApis(): UseQueryResult<ApiSummary[], ApiError> {
  return useQuery<ApiSummary[], ApiError>({
    queryKey: apigatewayKeys.apis,
    queryFn: apigatewayApi.listApis,
  });
}

export interface DeleteApisResult {
  deletedIds: string[];
  failures: { id: string; error: ApiError }[];
}

/** Deletes each API in turn and reports which ones failed instead of stopping. */
export function useDeleteApis(): UseMutationResult<
  DeleteApisResult,
  ApiError,
  { id: string; protocol: ApiProtocol }[]
> {
  const queryClient = useQueryClient();
  return useMutation<DeleteApisResult, ApiError, { id: string; protocol: ApiProtocol }[]>({
    mutationFn: async (apis) => {
      const result: DeleteApisResult = { deletedIds: [], failures: [] };
      for (const api of apis) {
        try {
          await (api.protocol === 'REST'
            ? apigatewayApi.deleteRestApi(api.id)
            : apigatewayApi.deleteHttpApi(api.id));
          result.deletedIds.push(api.id);
        } catch (error) {
          result.failures.push({ id: api.id, error: toApiError(error) });
        }
      }
      return result;
    },
    onSettled: () => invalidateApiList(queryClient),
  });
}

export function useCreateHttpApi(): UseMutationResult<HttpApiDetail, ApiError, CreateHttpApiInput> {
  const queryClient = useQueryClient();
  return useMutation<HttpApiDetail, ApiError, CreateHttpApiInput>({
    mutationFn: apigatewayApi.createHttpApi,
    onSuccess: () => invalidateApiList(queryClient),
  });
}

export function useHttpApi(apiId: string): UseQueryResult<HttpApiDetail, ApiError> {
  return useQuery<HttpApiDetail, ApiError>({
    queryKey: apigatewayKeys.httpApi(apiId),
    queryFn: () => apigatewayApi.getHttpApi(apiId),
  });
}

export function useHttpRoutes(apiId: string): UseQueryResult<HttpRoute[], ApiError> {
  return useQuery<HttpRoute[], ApiError>({
    queryKey: apigatewayKeys.httpRoutes(apiId),
    queryFn: () => apigatewayApi.listRoutes(apiId),
  });
}

export function useHttpIntegrations(apiId: string): UseQueryResult<HttpIntegration[], ApiError> {
  return useQuery<HttpIntegration[], ApiError>({
    queryKey: apigatewayKeys.httpIntegrations(apiId),
    queryFn: () => apigatewayApi.listIntegrations(apiId),
  });
}

export function useHttpStages(apiId: string): UseQueryResult<HttpStage[], ApiError> {
  return useQuery<HttpStage[], ApiError>({
    queryKey: apigatewayKeys.httpStages(apiId),
    queryFn: () => apigatewayApi.listHttpStages(apiId),
  });
}

/** Route and integration changes redeploy auto-deploy stages, so stages refresh too. */
async function invalidateHttpApiContent(queryClient: QueryClient, apiId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpRoutes(apiId) }),
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpIntegrations(apiId) }),
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  ]);
}

export function useCreateRoute(
  apiId: string,
): UseMutationResult<HttpRoute, ApiError, CreateRouteInput> {
  const queryClient = useQueryClient();
  return useMutation<HttpRoute, ApiError, CreateRouteInput>({
    mutationFn: (input) => apigatewayApi.createRoute(apiId, input),
    onSuccess: () => invalidateHttpApiContent(queryClient, apiId),
  });
}

export function useUpdateRoute(
  apiId: string,
): UseMutationResult<HttpRoute, ApiError, { routeId: string; input: UpdateRouteInput }> {
  const queryClient = useQueryClient();
  return useMutation<HttpRoute, ApiError, { routeId: string; input: UpdateRouteInput }>({
    mutationFn: ({ routeId, input }) => apigatewayApi.updateRoute(apiId, routeId, input),
    onSettled: () => invalidateHttpApiContent(queryClient, apiId),
  });
}

export function useDeleteRoute(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (routeId) => apigatewayApi.deleteRoute(apiId, routeId),
    onSuccess: () => invalidateHttpApiContent(queryClient, apiId),
  });
}

export interface CreateIntegrationRequest {
  integration: IntegrationInput;
  /** A route to attach the new integration to. */
  routeId?: string;
}

export function useCreateIntegration(
  apiId: string,
): UseMutationResult<HttpIntegration, ApiError, CreateIntegrationRequest> {
  const queryClient = useQueryClient();
  return useMutation<HttpIntegration, ApiError, CreateIntegrationRequest>({
    mutationFn: async ({ integration, routeId }) => {
      const created = await apigatewayApi.createIntegration(apiId, integration);
      if (routeId) {
        await apigatewayApi.updateRoute(apiId, routeId, { integrationId: created.id });
      }
      return created;
    },
    onSettled: () => invalidateHttpApiContent(queryClient, apiId),
  });
}

export function useDeleteIntegration(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (integrationId) => apigatewayApi.deleteIntegration(apiId, integrationId),
    onSuccess: () => invalidateHttpApiContent(queryClient, apiId),
  });
}

export function useCreateHttpStage(
  apiId: string,
): UseMutationResult<HttpStage, ApiError, CreateHttpStageInput> {
  const queryClient = useQueryClient();
  return useMutation<HttpStage, ApiError, CreateHttpStageInput>({
    mutationFn: (input) => apigatewayApi.createHttpStage(apiId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useUpdateHttpStage(
  apiId: string,
): UseMutationResult<void, ApiError, { stageName: string; autoDeploy: boolean }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { stageName: string; autoDeploy: boolean }>({
    mutationFn: ({ stageName, autoDeploy }) =>
      apigatewayApi.updateHttpStage(apiId, stageName, autoDeploy),
    onSettled: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useDeleteHttpStage(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (stageName) => apigatewayApi.deleteHttpStage(apiId, stageName),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useDeployHttpStage(
  apiId: string,
): UseMutationResult<Deployment, ApiError, { stageName: string; description?: string }> {
  const queryClient = useQueryClient();
  return useMutation<Deployment, ApiError, { stageName: string; description?: string }>({
    mutationFn: ({ stageName, description }) =>
      apigatewayApi.deployHttpStage(apiId, stageName, description),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useUpdateCors(
  apiId: string,
): UseMutationResult<HttpApiDetail, ApiError, CorsChanges> {
  const queryClient = useQueryClient();
  return useMutation<HttpApiDetail, ApiError, CorsChanges>({
    mutationFn: (input) => apigatewayApi.updateCors(apiId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpApi(apiId) }),
  });
}

export function useDeleteCors(apiId: string): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => apigatewayApi.deleteCors(apiId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpApi(apiId) }),
  });
}

/** Reimport renames the API and replaces its routes and integrations, so all of it refreshes. */
export function useReimportApi(
  apiId: string,
): UseMutationResult<ReimportResult, ApiError, ReimportInput> {
  const queryClient = useQueryClient();
  return useMutation<ReimportResult, ApiError, ReimportInput>({
    mutationFn: (input) => apigatewayApi.reimportApi(apiId, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpApi(apiId) }),
        invalidateApiList(queryClient),
      ]),
  });
}

export interface RouteSettingsChange {
  stageName: string;
  /** A route's own settings; the stage's default route settings when left out. */
  routeKey?: string;
  input: RouteSettingsInput;
}

export function useUpdateRouteSettings(
  apiId: string,
): UseMutationResult<HttpStage, ApiError, RouteSettingsChange> {
  const queryClient = useQueryClient();
  return useMutation<HttpStage, ApiError, RouteSettingsChange>({
    mutationFn: ({ stageName, routeKey, input }) =>
      routeKey === undefined
        ? apigatewayApi.updateDefaultRouteSettings(apiId, stageName, input)
        : apigatewayApi.updateRouteSettings(apiId, stageName, routeKey, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useDeleteRouteSettings(
  apiId: string,
): UseMutationResult<void, ApiError, { stageName: string; routeKey: string }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { stageName: string; routeKey: string }>({
    mutationFn: ({ stageName, routeKey }) =>
      apigatewayApi.deleteRouteSettings(apiId, stageName, routeKey),
    onSettled: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export function useApigatewayAccount(): UseQueryResult<AccountSettings, ApiError> {
  return useQuery<AccountSettings, ApiError>({
    queryKey: apigatewayKeys.account,
    queryFn: apigatewayApi.getAccount,
  });
}

export function useApiTags(
  kind: TaggableApiKind,
  apiId: string,
): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: apigatewayKeys.apiTags(kind, apiId),
    queryFn: () => apigatewayApi.getApiTags(kind, apiId),
  });
}

export function useSetApiTags(
  kind: TaggableApiKind,
  apiId: string,
): UseMutationResult<void, ApiError, SaveTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => apigatewayApi.setApiTags(kind, apiId, input),
    // Also after a failure, which may have saved a part
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: apigatewayKeys.apiTags(kind, apiId) });
    },
  });
}

export function useCreateRestApi(): UseMutationResult<RestApiDetail, ApiError, CreateRestApiInput> {
  const queryClient = useQueryClient();
  return useMutation<RestApiDetail, ApiError, CreateRestApiInput>({
    mutationFn: apigatewayApi.createRestApi,
    onSuccess: () => invalidateApiList(queryClient),
  });
}

export function useRestApi(apiId: string): UseQueryResult<RestApiDetail, ApiError> {
  return useQuery<RestApiDetail, ApiError>({
    queryKey: apigatewayKeys.restApi(apiId),
    queryFn: () => apigatewayApi.getRestApi(apiId),
  });
}

export function useRestResources(apiId: string): UseQueryResult<RestResource[], ApiError> {
  return useQuery<RestResource[], ApiError>({
    queryKey: apigatewayKeys.restResources(apiId),
    queryFn: () => apigatewayApi.listResources(apiId),
  });
}

export function useRestMethod(
  apiId: string,
  resourceId: string,
  httpMethod: string,
): UseQueryResult<RestMethodDetail, ApiError> {
  return useQuery<RestMethodDetail, ApiError>({
    queryKey: apigatewayKeys.restMethod(apiId, resourceId, httpMethod),
    queryFn: () => apigatewayApi.getMethod(apiId, resourceId, httpMethod),
  });
}

export function useRestStages(apiId: string): UseQueryResult<RestStage[], ApiError> {
  return useQuery<RestStage[], ApiError>({
    queryKey: apigatewayKeys.restStages(apiId),
    queryFn: () => apigatewayApi.listRestStages(apiId),
  });
}

export function useCreateResource(
  apiId: string,
): UseMutationResult<RestResource, ApiError, { parentId: string; pathPart: string }> {
  const queryClient = useQueryClient();
  return useMutation<RestResource, ApiError, { parentId: string; pathPart: string }>({
    mutationFn: (input) => apigatewayApi.createResource(apiId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: apigatewayKeys.restResources(apiId) }),
  });
}

export function useDeleteResource(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (resourceId) => apigatewayApi.deleteResource(apiId, resourceId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: apigatewayKeys.restResources(apiId) }),
  });
}

export function useCreateMethod(
  apiId: string,
  resourceId: string,
): UseMutationResult<RestMethodDetail, ApiError, CreateMethodInput> {
  const queryClient = useQueryClient();
  return useMutation<RestMethodDetail, ApiError, CreateMethodInput>({
    mutationFn: (input) => apigatewayApi.createMethod(apiId, resourceId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: apigatewayKeys.restResources(apiId) }),
  });
}

export function useDeleteMethod(
  apiId: string,
  resourceId: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (httpMethod) => apigatewayApi.deleteMethod(apiId, resourceId, httpMethod),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: apigatewayKeys.restResources(apiId) }),
  });
}

export function useTestInvokeMethod(
  apiId: string,
  resourceId: string,
  httpMethod: string,
): UseMutationResult<TestInvokeResult, ApiError, TestInvokeInput> {
  return useMutation<TestInvokeResult, ApiError, TestInvokeInput>({
    mutationFn: (input) => apigatewayApi.testInvokeMethod(apiId, resourceId, httpMethod, input),
  });
}

export function useDeployRestApi(
  apiId: string,
): UseMutationResult<Deployment, ApiError, DeployRestApiInput> {
  const queryClient = useQueryClient();
  return useMutation<Deployment, ApiError, DeployRestApiInput>({
    mutationFn: (input) => apigatewayApi.deployRestApi(apiId, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.restStages(apiId) }),
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.restDeployments(apiId) }),
      ]),
  });
}

export function useDeleteRestStage(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  const stagesKey = apigatewayKeys.restStages(apiId);
  return useMutation<void, ApiError, string>({
    mutationFn: (stageName) => apigatewayApi.deleteRestStage(apiId, stageName),
    // The deleted stage's own details are left alone: refetching them would only answer 404
    // while its panel is still open.
    onSuccess: (_result, stageName) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: stagesKey,
          predicate: (query) => query.queryKey[stagesKey.length] !== stageName,
        }),
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.restDeployments(apiId) }),
      ]),
  });
}
