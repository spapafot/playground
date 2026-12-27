import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { rdsKeys, TRANSITION_POLL_INTERVAL_MS, useRdsMutation } from '../rds-queries';
import { connectionsApi } from './connections-api';
import type {
  CreateIntegrationInput,
  CreateProxyEndpointInput,
  CreateProxyInput,
  DimensionKey,
  InsightsWindow,
  Integration,
  MetricSeries,
  ModifyIntegrationInput,
  ModifyProxyEndpointInput,
  ModifyProxyInput,
  Proxy,
  ProxyEndpoint,
  ProxyTarget,
  ProxyTargetGroup,
  Secret,
  TopDimensionGroup,
} from './connections-types';
import type { OpenedProxy } from './proxies/proxy-changes';

const HEALTHY_TARGET_STATE = 'AVAILABLE';
// Proxies and integrations have their own settled states ('active', 'incompatible-network'...),
// so only these are polled
const CHANGING_STATUSES = new Set([
  'creating',
  'modifying',
  'deleting',
  'syncing',
  'suspending',
  'reactivating',
]);

export function isChangingStatus(status: string): boolean {
  return CHANGING_STATUSES.has(status);
}

/** Every key is under ['rds', 'query-editor' | 'proxies' | 'insights' | 'integrations', ...]. */
export const connectionsKeys = {
  queryEditorSecrets: [...rdsKeys.area('query-editor'), 'secrets'] as const,
  proxies: rdsKeys.area('proxies'),
  proxy: (name: string) => rdsKeys.resource('proxies', name),
  /** The proxy with its target group, as Modify proxy edits them. */
  proxyToModify: (name: string) => [...rdsKeys.resource('proxies', name), 'modify'] as const,
  proxySecrets: [...rdsKeys.area('proxies'), 'options', 'secrets'] as const,
  targetGroups: (name: string) => [...rdsKeys.resource('proxies', name), 'target-groups'] as const,
  targets: (name: string) => [...rdsKeys.resource('proxies', name), 'targets'] as const,
  proxyEndpoints: (proxyName: string) =>
    [...rdsKeys.resource('proxies', proxyName), 'endpoints'] as const,
  proxyEndpoint: (proxyName: string, endpointName: string) =>
    [...rdsKeys.resource('proxies', proxyName), 'endpoint', endpointName] as const,
  insights: rdsKeys.area('insights'),
  dbLoad: (resourceId: string, window: InsightsWindow) =>
    [
      ...rdsKeys.resource('insights', resourceId),
      'db-load',
      window.startTime.toISOString(),
      window.endTime.toISOString(),
      window.periodSeconds,
    ] as const,
  top: (resourceId: string, group: TopDimensionGroup, window: InsightsWindow) =>
    [
      ...rdsKeys.resource('insights', resourceId),
      'top',
      group,
      window.startTime.toISOString(),
      window.endTime.toISOString(),
    ] as const,
  integrations: rdsKeys.area('integrations'),
  integration: (name: string) => rdsKeys.resource('integrations', name),
};

function pollWhileChanging(status: string | undefined): number | false {
  return status !== undefined && isChangingStatus(status) ? TRANSITION_POLL_INTERVAL_MS : false;
}

export function useQueryEditorSecrets(enabled = true): UseQueryResult<Secret[], ApiError> {
  return useQuery<Secret[], ApiError>({
    queryKey: connectionsKeys.queryEditorSecrets,
    queryFn: connectionsApi.listQueryEditorSecrets,
    enabled,
  });
}

export function useCreateCredentials(): UseMutationResult<
  Secret,
  ApiError,
  { clusterId: string; username: string; password: string }
> {
  return useRdsMutation(connectionsApi.createCredentials, () => [
    connectionsKeys.queryEditorSecrets,
    connectionsKeys.proxySecrets,
  ]);
}

export function useProxies(): UseQueryResult<Proxy[], ApiError> {
  return useQuery<Proxy[], ApiError>({
    queryKey: connectionsKeys.proxies,
    queryFn: connectionsApi.listProxies,
    refetchInterval: (query) =>
      query.state.data?.some((proxy) => isChangingStatus(proxy.status))
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useProxy(name: string): UseQueryResult<Proxy, ApiError> {
  return useQuery<Proxy, ApiError>({
    queryKey: connectionsKeys.proxy(name),
    queryFn: () => connectionsApi.getProxy(name),
    refetchInterval: (query) => pollWhileChanging(query.state.data?.status),
  });
}

export function useProxyToModify(name: string): UseQueryResult<OpenedProxy, ApiError> {
  return useQuery<OpenedProxy, ApiError>({
    queryKey: connectionsKeys.proxyToModify(name),
    queryFn: async () => {
      const [proxy, groups] = await Promise.all([
        connectionsApi.getProxy(name),
        connectionsApi.listTargetGroups(name),
      ]);
      return { proxy, targetGroup: groups.find((group) => group.isDefault) ?? groups[0] };
    },
  });
}

export function useProxySecrets(): UseQueryResult<Secret[], ApiError> {
  return useQuery<Secret[], ApiError>({
    queryKey: connectionsKeys.proxySecrets,
    queryFn: connectionsApi.listProxySecrets,
  });
}

export function useTargetGroups(name: string): UseQueryResult<ProxyTargetGroup[], ApiError> {
  return useQuery<ProxyTargetGroup[], ApiError>({
    queryKey: connectionsKeys.targetGroups(name),
    queryFn: () => connectionsApi.listTargetGroups(name),
  });
}

/** Polls while a target is not available yet (health is computed on every describe). */
export function useTargets(name: string): UseQueryResult<ProxyTarget[], ApiError> {
  return useQuery<ProxyTarget[], ApiError>({
    queryKey: connectionsKeys.targets(name),
    queryFn: () => connectionsApi.listTargets(name),
    refetchInterval: (query) =>
      query.state.data?.some((target) => target.state !== HEALTHY_TARGET_STATE)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useCreateProxy(): UseMutationResult<Proxy, ApiError, CreateProxyInput> {
  return useRdsMutation(connectionsApi.createProxy, () => [connectionsKeys.proxies]);
}

export function useModifyProxy(): UseMutationResult<
  Proxy,
  ApiError,
  { name: string; input: ModifyProxyInput }
> {
  return useRdsMutation(
    ({ name, input }) => connectionsApi.modifyProxy(name, input),
    ({ name }) => [connectionsKeys.proxies, connectionsKeys.proxy(name)],
  );
}

export function useDeleteProxy(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(
    connectionsApi.deleteProxy,
    () => [connectionsKeys.proxies],
    (name) => [connectionsKeys.proxy(name)],
  );
}

export function useProxyEndpoints(proxyName: string): UseQueryResult<ProxyEndpoint[], ApiError> {
  return useQuery<ProxyEndpoint[], ApiError>({
    queryKey: connectionsKeys.proxyEndpoints(proxyName),
    queryFn: () => connectionsApi.listProxyEndpoints(proxyName),
    refetchInterval: (query) =>
      query.state.data?.some((endpoint) => isChangingStatus(endpoint.status))
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useProxyEndpoint(
  proxyName: string,
  endpointName: string,
): UseQueryResult<ProxyEndpoint, ApiError> {
  return useQuery<ProxyEndpoint, ApiError>({
    queryKey: connectionsKeys.proxyEndpoint(proxyName, endpointName),
    queryFn: () => connectionsApi.getProxyEndpoint(proxyName, endpointName),
    refetchInterval: (query) => pollWhileChanging(query.state.data?.status),
  });
}

export function useCreateProxyEndpoint(
  proxyName: string,
): UseMutationResult<ProxyEndpoint, ApiError, CreateProxyEndpointInput> {
  return useRdsMutation(
    (input) => connectionsApi.createProxyEndpoint(proxyName, input),
    () => [connectionsKeys.proxyEndpoints(proxyName)],
  );
}

export function useModifyProxyEndpoint(
  proxyName: string,
  endpointName: string,
): UseMutationResult<ProxyEndpoint, ApiError, ModifyProxyEndpointInput> {
  const endpointKey = connectionsKeys.proxyEndpoint(proxyName, endpointName);
  return useRdsMutation(
    (input) => connectionsApi.modifyProxyEndpoint(proxyName, endpointName, input),
    ({ newName }) => [
      connectionsKeys.proxyEndpoints(proxyName),
      ...(newName === undefined ? [endpointKey] : []),
    ],
  );
}

export function useDeleteProxyEndpoint(
  proxyName: string,
  endpointName: string,
): UseMutationResult<void, ApiError, void> {
  return useRdsMutation(
    () => connectionsApi.deleteProxyEndpoint(proxyName, endpointName),
    () => [connectionsKeys.proxyEndpoints(proxyName)],
    () => [connectionsKeys.proxyEndpoint(proxyName, endpointName)],
  );
}

export function useDbLoad(
  resourceId: string | null,
  window: InsightsWindow,
): UseQueryResult<MetricSeries[], ApiError> {
  return useQuery<MetricSeries[], ApiError>({
    queryKey: connectionsKeys.dbLoad(resourceId ?? '', window),
    queryFn: () => connectionsApi.getDbLoad(resourceId ?? '', window),
    enabled: resourceId !== null,
  });
}

export function useTopDimensions(
  resourceId: string | null,
  group: TopDimensionGroup,
  window: InsightsWindow,
): UseQueryResult<DimensionKey[], ApiError> {
  return useQuery<DimensionKey[], ApiError>({
    queryKey: connectionsKeys.top(resourceId ?? '', group, window),
    queryFn: () => connectionsApi.getTopDimensions(resourceId ?? '', group, window),
    enabled: resourceId !== null,
  });
}

export function useIntegrations(): UseQueryResult<Integration[], ApiError> {
  return useQuery<Integration[], ApiError>({
    queryKey: connectionsKeys.integrations,
    queryFn: connectionsApi.listIntegrations,
    refetchInterval: (query) =>
      query.state.data?.some((integration) => isChangingStatus(integration.status))
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useIntegration(name: string): UseQueryResult<Integration, ApiError> {
  return useQuery<Integration, ApiError>({
    queryKey: connectionsKeys.integration(name),
    queryFn: () => connectionsApi.getIntegration(name),
    refetchInterval: (query) => pollWhileChanging(query.state.data?.status),
  });
}

export function useCreateIntegration(): UseMutationResult<
  Integration,
  ApiError,
  CreateIntegrationInput
> {
  return useRdsMutation(connectionsApi.createIntegration, () => [connectionsKeys.integrations]);
}

export function useModifyIntegration(): UseMutationResult<
  Integration,
  ApiError,
  { name: string; input: ModifyIntegrationInput }
> {
  return useRdsMutation(
    ({ name, input }) => connectionsApi.modifyIntegration(name, input),
    ({ name }) => [connectionsKeys.integrations, connectionsKeys.integration(name)],
  );
}

export function useDeleteIntegration(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(
    connectionsApi.deleteIntegration,
    () => [connectionsKeys.integrations],
    (name) => [connectionsKeys.integration(name)],
  );
}
