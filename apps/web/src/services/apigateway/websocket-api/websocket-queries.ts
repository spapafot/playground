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
import { apigatewayKeys } from '../apigateway-queries';
import { webSocketApi } from './websocket-api';
import type {
  CreateWebSocketApiInput,
  CreateWebSocketStageInput,
  UpdateWebSocketApiInput,
  WebSocketApiDetail,
  WebSocketRoute,
  WebSocketRouteInput,
  WebSocketStage,
} from './websocket-types';

export const webSocketKeys = {
  api: (apiId: string) => ['apigateway', 'websocket-apis', apiId] as const,
  routes: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'routes'] as const,
  stages: (apiId: string) => ['apigateway', 'websocket-apis', apiId, 'stages'] as const,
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

/** Route changes reach auto-deploy stages, so their deployment IDs move too. */
function useRoutesMutation<Data, Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Data>,
): UseMutationResult<Data, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Data, ApiError, Variables>({
    mutationFn,
    onSuccess: () =>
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
  return useRoutesMutation<
    WebSocketRoute[],
    { routeId: string; input: Omit<WebSocketRouteInput, 'routeKey'> }
  >(apiId, ({ routeId, input }) => webSocketApi.updateRoute(apiId, routeId, input));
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
