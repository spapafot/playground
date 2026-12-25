import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';
import type { ExecutionRoleInput } from '../lambda-types';
import { useDeleteMutation } from '../use-delete-mutation';

export type ComputeResourceType = 'MicroVm' | 'WebFunction';
export type NetworkProtocol = 'IPv4' | 'DualStack';

export interface NetworkConnectorSummary {
  name: string;
  arn: string;
  id: string;
  type: string;
  state: string;
  latestVersion: number | null;
  lastModified: string | null;
}

export interface VpcEgressSettings {
  subnetIds: string[];
  securityGroupIds: string[];
  networkProtocol: NetworkProtocol | null;
  /** Null when the connector serves both MicroVMs and Web Functions. */
  computeResourceType: ComputeResourceType | null;
}

export interface NetworkConnectorVersion {
  version: number;
  state: string | null;
  stateReason: string | null;
  lastModified: string | null;
}

export interface NetworkConnectorDetail extends NetworkConnectorSummary, VpcEgressSettings {
  vpcId: string | null;
  operatorRoleArn: string | null;
  stateReason: string | null;
  versions: NetworkConnectorVersion[];
}

export interface CreateNetworkConnectorInput extends VpcEgressSettings {
  name: string;
  operatorRole: ExecutionRoleInput;
}

/** What is left out stays as it is. */
export interface UpdateNetworkConnectorInput extends Partial<VpcEgressSettings> {
  /** The settings that the page was opened with. */
  loaded: VpcEgressSettings;
}

const CONNECTORS_PATH = '/lambda/network-connectors';
export const CONNECTORS_KEY = [...lambdaQueryKeys.all, 'network-connectors'];
const PENDING_REFETCH_MS = 2000;
const TRANSITIONAL_STATES = new Set(['PENDING', 'DELETING']);

export function connectorKey(name: string): string[] {
  return [...CONNECTORS_KEY, name];
}

function connectorPath(name: string): string {
  return `${CONNECTORS_PATH}/${encodeURIComponent(name)}`;
}

function isInTransition(connector: NetworkConnectorSummary | undefined): boolean {
  return connector !== undefined && TRANSITIONAL_STATES.has(connector.state);
}

/** All connectors, or with serves only those a MicroVM or a Web Function can use. */
export function useNetworkConnectors(
  serves?: ComputeResourceType,
): UseQueryResult<NetworkConnectorSummary[], ApiError> {
  return useQuery<NetworkConnectorSummary[], ApiError>({
    queryKey: serves ? [...CONNECTORS_KEY, { serves }] : CONNECTORS_KEY,
    queryFn: async () =>
      (
        await request<{ networkConnectors: NetworkConnectorSummary[] }>(
          serves ? `${CONNECTORS_PATH}?serves=${serves}` : CONNECTORS_PATH,
        )
      ).networkConnectors,
    refetchInterval: ({ state }) => (state.data?.some(isInTransition) ? PENDING_REFETCH_MS : false),
  });
}

export function useNetworkConnector(
  name: string,
): UseQueryResult<NetworkConnectorDetail, ApiError> {
  return useQuery<NetworkConnectorDetail, ApiError>({
    queryKey: connectorKey(name),
    queryFn: async () =>
      (await request<{ networkConnector: NetworkConnectorDetail }>(connectorPath(name)))
        .networkConnector,
    refetchInterval: ({ state }) => (isInTransition(state.data) ? PENDING_REFETCH_MS : false),
  });
}

function useConnectorMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONNECTORS_KEY }),
  });
}

export function useCreateNetworkConnector(): UseMutationResult<
  unknown,
  ApiError,
  CreateNetworkConnectorInput
> {
  return useConnectorMutation((input: CreateNetworkConnectorInput) =>
    request<unknown>(CONNECTORS_PATH, { method: 'POST', body: input }),
  );
}

export function useUpdateNetworkConnector(
  name: string,
): UseMutationResult<void, ApiError, UpdateNetworkConnectorInput> {
  return useConnectorMutation((input: UpdateNetworkConnectorInput) =>
    request<void>(connectorPath(name), { method: 'PUT', body: input }),
  );
}

export function useDeleteNetworkConnector(): UseMutationResult<void, ApiError, string> {
  return useDeleteMutation<string>({
    mutationFn: (name) => request<void>(connectorPath(name), { method: 'DELETE' }),
    detailKey: connectorKey,
    refreshes: [CONNECTORS_KEY],
  });
}
