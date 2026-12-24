import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { type LoadedState, useLoadedState } from '../../../api/use-loaded-state';
import { apigatewayKeys } from '../apigateway-queries';
import type { AccessLogChange } from '../http-logging/http-logging-queries';
import type { StageMetricsSource } from '../http-metrics/http-metrics-queries';
import { webSocketApi, webSocketStageMetricsPath } from './websocket-api';
import type {
  ConnectAuthorizationInput,
  CreateWebSocketApiInput,
  CreateWebSocketModelInput,
  UpdateWebSocketModelInput,
  CreateWebSocketStageInput,
  SaveRequestModelsInput,
  UpdateWebSocketApiInput,
  UpdateWebSocketRouteInput,
  WebSocketApiDetail,
  WebSocketAuthorizer,
  WebSocketAuthorizerChanges,
  WebSocketAuthorizerInput,
  WebSocketModel,
  WebSocketRoute,
  WebSocketRouteInput,
  WebSocketStage,
} from './websocket-types';

export const webSocketKeys = {
  api: (apiId: string) => ['apigateway', 'websocket-apis', apiId] as const,
  routes: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'routes'] as const,
  stages: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'stages'] as const,
  models: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'models'] as const,
  authorizers: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'authorizers'] as const,
};

function invalidateApiList(queryClient: QueryClient): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useWebSocketApi(apiId: string): UseQueryResult<WebSocketApiDetail, ApiError> {
  return useQuery<WebSocketApiDetail, ApiError>({
    queryKey: webSocketKeys.api(apiId),
    queryFn: () => webSocketApi.get(apiId),
  });
}

export function useCreateWebSocketApi(): UseMutationResult<
  WebSocketApiDetail,
  ApiError,
  CreateWebSocketApiInput
> {
  const queryClient = useQueryClient();
  return useMutation<WebSocketApiDetail, ApiError, CreateWebSocketApiInput>({
    mutationFn: webSocketApi.create,
    onSuccess: () => invalidateApiList(queryClient),
  });
}

export function useUpdateWebSocketApi(
  apiId: string,
): UseMutationResult<WebSocketApiDetail, ApiError, UpdateWebSocketApiInput> {
  const queryClient = useQueryClient();
  return useMutation<WebSocketApiDetail, ApiError, UpdateWebSocketApiInput>({
    mutationFn: (input) => webSocketApi.update(apiId, input),
    onSuccess: (api) => {
      queryClient.setQueryData(webSocketKeys.api(apiId), api);
      return queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis });
    },
  });
}

export function useWebSocketRoutes(apiId: string): UseQueryResult<WebSocketRoute[], ApiError> {
  return useQuery<WebSocketRoute[], ApiError>({
    queryKey: webSocketKeys.routes(apiId),
    queryFn: () => webSocketApi.listRoutes(apiId),
  });
}

/** The route that a dialog was opened with, or the stored one after a save that was refused. */
export function useLoadedRoute<Opened extends WebSocketRoute | null>(
  apiId: string,
  route: Opened,
): Pick<LoadedState<WebSocketRoute[]>, 'hasChanged' | 'reloadAfter'> & {
  loadedRoute: WebSocketRoute | Opened;
} {
  const { state, hasChanged, reloadAfter } = useLoadedState<WebSocketRoute[]>(
    webSocketKeys.routes(apiId),
    route ? [route] : [],
  );
  const stored = state.find((item) => item.id === route?.id);
  const loadedRoute: WebSocketRoute | Opened = stored ?? route;
  return { loadedRoute, hasChanged, reloadAfter };
}

/** Route changes reach auto-deploy stages, so their deployment IDs move too. */
function useRoutesMutation<Data, Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Data>,
): UseMutationResult<Data, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Data, ApiError, Variables>({
    mutationFn,
    // A dialog needs the stored route after a refused save
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: webSocketKeys.routes(apiId) }),
        queryClient.invalidateQueries({ queryKey: webSocketKeys.stages(apiId) }),
      ]),
  });
}

export function useCreateWebSocketRoute(apiId: string) {
  return useRoutesMutation<WebSocketRoute[], WebSocketRouteInput>(apiId, (input) =>
    webSocketApi.createRoute(apiId, input),
  );
}

export function useUpdateWebSocketRoute(apiId: string) {
  return useRoutesMutation<WebSocketRoute[], { routeId: string; input: UpdateWebSocketRouteInput }>(
    apiId,
    ({ routeId, input }) => webSocketApi.updateRoute(apiId, routeId, input),
  );
}

export function useSetConnectAuthorization(apiId: string) {
  return useRoutesMutation<WebSocketRoute[], { routeId: string; input: ConnectAuthorizationInput }>(
    apiId,
    ({ routeId, input }) => webSocketApi.setConnectAuthorization(apiId, routeId, input),
  );
}

export function useSetRequestModels(apiId: string) {
  return useRoutesMutation<WebSocketRoute[], { routeId: string; input: SaveRequestModelsInput }>(
    apiId,
    ({ routeId, input }) => webSocketApi.setRequestModels(apiId, routeId, input),
  );
}

export function useWebSocketModels(apiId: string): UseQueryResult<WebSocketModel[], ApiError> {
  return useQuery<WebSocketModel[], ApiError>({
    queryKey: webSocketKeys.models(apiId),
    queryFn: () => webSocketApi.listModels(apiId),
  });
}

/** A model change applies to the routes that use it, which auto-deploy stages redeploy. */
function useModelsMutation<Data, Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Data>,
): UseMutationResult<Data, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Data, ApiError, Variables>({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: webSocketKeys.models(apiId) }),
        queryClient.invalidateQueries({ queryKey: webSocketKeys.stages(apiId) }),
      ]),
  });
}

export function useCreateWebSocketModel(apiId: string) {
  return useModelsMutation<WebSocketModel, CreateWebSocketModelInput>(apiId, (input) =>
    webSocketApi.createModel(apiId, input),
  );
}

export function useUpdateWebSocketModel(apiId: string) {
  return useModelsMutation<WebSocketModel, { modelId: string; input: UpdateWebSocketModelInput }>(
    apiId,
    ({ modelId, input }) => webSocketApi.updateModel(apiId, modelId, input),
  );
}

export function useDeleteWebSocketModel(apiId: string) {
  return useModelsMutation<void, string>(apiId, (modelId) =>
    webSocketApi.deleteModel(apiId, modelId),
  );
}

export function useWebSocketAuthorizers(
  apiId: string,
): UseQueryResult<WebSocketAuthorizer[], ApiError> {
  return useQuery<WebSocketAuthorizer[], ApiError>({
    queryKey: webSocketKeys.authorizers(apiId),
    queryFn: () => webSocketApi.listAuthorizers(apiId),
  });
}

/** Authorizer changes also show on the $connect route, which names its authorizer. */
function useAuthorizersMutation<Data, Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Data>,
): UseMutationResult<Data, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Data, ApiError, Variables>({
    mutationFn,
    // The dialog needs the stored authorizer after a refused save
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: webSocketKeys.authorizers(apiId) }),
        queryClient.invalidateQueries({ queryKey: webSocketKeys.routes(apiId) }),
      ]),
  });
}

export function useCreateWebSocketAuthorizer(apiId: string) {
  return useAuthorizersMutation<WebSocketAuthorizer, WebSocketAuthorizerInput>(apiId, (input) =>
    webSocketApi.createAuthorizer(apiId, input),
  );
}

export function useUpdateWebSocketAuthorizer(apiId: string) {
  return useAuthorizersMutation<
    WebSocketAuthorizer,
    { authorizerId: string; input: WebSocketAuthorizerChanges }
  >(apiId, ({ authorizerId, input }) => webSocketApi.updateAuthorizer(apiId, authorizerId, input));
}

export function useDeleteWebSocketAuthorizer(apiId: string) {
  return useAuthorizersMutation<void, string>(apiId, (authorizerId) =>
    webSocketApi.deleteAuthorizer(apiId, authorizerId),
  );
}

export function useDeleteWebSocketRoute(apiId: string) {
  return useRoutesMutation<void, string>(apiId, (routeId) =>
    webSocketApi.deleteRoute(apiId, routeId),
  );
}

export function useWebSocketStages(apiId: string): UseQueryResult<WebSocketStage[], ApiError> {
  return useQuery<WebSocketStage[], ApiError>({
    queryKey: webSocketKeys.stages(apiId),
    queryFn: () => webSocketApi.listStages(apiId),
  });
}

function useStagesMutation<Data, Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Data>,
): UseMutationResult<Data, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Data, ApiError, Variables>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: webSocketKeys.stages(apiId) }),
  });
}

export function useCreateWebSocketStage(apiId: string) {
  return useStagesMutation<WebSocketStage[], CreateWebSocketStageInput>(apiId, (input) =>
    webSocketApi.createStage(apiId, input),
  );
}

export function useSaveWebSocketAccessLog(
  apiId: string,
): UseMutationResult<WebSocketStage[], ApiError, AccessLogChange> {
  const queryClient = useQueryClient();
  return useMutation<WebSocketStage[], ApiError, AccessLogChange>({
    mutationFn: ({ stageName, input }) => webSocketApi.setAccessLog(apiId, stageName, input),
    onSuccess: (stages) => queryClient.setQueryData(webSocketKeys.stages(apiId), stages),
    // The dialog needs the stored settings after a refused save
    onError: () => queryClient.invalidateQueries({ queryKey: webSocketKeys.stages(apiId) }),
  });
}

export function webSocketStageMetricsSource(apiId: string, stageName: string): StageMetricsSource {
  return {
    path: webSocketStageMetricsPath(apiId, stageName),
    queryKey: [...webSocketKeys.stages(apiId), stageName, 'metrics'],
  };
}

export function useDeleteWebSocketStage(apiId: string) {
  return useStagesMutation<void, string>(apiId, (stageName) =>
    webSocketApi.deleteStage(apiId, stageName),
  );
}

export function useDeployWebSocketApi(apiId: string) {
  return useStagesMutation<WebSocketStage[], { stageName: string; description: string }>(
    apiId,
    ({ stageName, description }) => webSocketApi.deploy(apiId, stageName, description),
  );
}
