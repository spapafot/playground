import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  saveWithOptionalRole,
  saveWithRole,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import {
  createAgentRuntime,
  createAgentRuntimeEndpoint,
  deleteAgentRuntime,
  deleteAgentRuntimeAndEndpoints,
  deleteAgentRuntimeEndpoint,
  getAgentRuntime,
  listAgentRuntimeEndpoints,
  listAgentRuntimes,
  listAgentRuntimeVersions,
  updateAgentRuntime,
  updateAgentRuntimeEndpoint,
} from './runtime-api';
import { isTransitional } from './runtime-format';
import type {
  AgentRuntime,
  AgentRuntimeEndpoint,
  AgentRuntimeSummary,
  CreateAgentRuntimeInput,
  CreateEndpointInput,
  UpdateAgentRuntimeInput,
  UpdateEndpointInput,
} from './runtime-types';

const RUNTIMES_KEY = agentCoreKeys.area('agent-runtimes');
/** Runtimes settle in about half a second in the emulator, endpoints and deletes in about 3. */
const TRANSITION_REFRESH_MS = 2000;

export const runtimeKeys = {
  all: RUNTIMES_KEY,
  list: [...RUNTIMES_KEY, 'list'] as const,
  runtime: (id: string) => agentCoreKeys.resource('agent-runtimes', id),
  version: (id: string, version: string | undefined) =>
    [...agentCoreKeys.resource('agent-runtimes', id), 'version', version ?? 'latest'] as const,
  versions: (id: string) => [...agentCoreKeys.resource('agent-runtimes', id), 'versions'] as const,
  endpoints: (id: string) =>
    [...agentCoreKeys.resource('agent-runtimes', id), 'endpoints'] as const,
};

function refreshWhileTransitional(statuses: readonly (string | null)[]): number | false {
  return statuses.some(isTransitional) ? TRANSITION_REFRESH_MS : false;
}

export function useAgentRuntimes(): UseQueryResult<AgentRuntimeSummary[], ApiError> {
  return useQuery<AgentRuntimeSummary[], ApiError>({
    queryKey: runtimeKeys.list,
    queryFn: listAgentRuntimes,
    refetchInterval: (query) =>
      refreshWhileTransitional((query.state.data ?? []).map((runtime) => runtime.status)),
  });
}

/** The latest version without `version`. */
export function useAgentRuntime(
  id: string,
  version?: string,
  enabled = true,
): UseQueryResult<AgentRuntime, ApiError> {
  return useQuery<AgentRuntime, ApiError>({
    queryKey: runtimeKeys.version(id, version),
    queryFn: () => getAgentRuntime(id, version),
    enabled,
    refetchInterval: (query) => refreshWhileTransitional([query.state.data?.status ?? null]),
  });
}

export function useAgentRuntimeVersions(
  id: string,
): UseQueryResult<AgentRuntimeSummary[], ApiError> {
  return useQuery<AgentRuntimeSummary[], ApiError>({
    queryKey: runtimeKeys.versions(id),
    queryFn: () => listAgentRuntimeVersions(id),
  });
}

export function useAgentRuntimeEndpoints(
  id: string,
): UseQueryResult<AgentRuntimeEndpoint[], ApiError> {
  return useQuery<AgentRuntimeEndpoint[], ApiError>({
    queryKey: runtimeKeys.endpoints(id),
    queryFn: () => listAgentRuntimeEndpoints(id),
    refetchInterval: (query) =>
      refreshWhileTransitional((query.state.data ?? []).map((endpoint) => endpoint.status)),
  });
}

/** A new role shows up in the service role picker of every AgentCore form. */
export function useCreateAgentRuntime() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateAgentRuntimeInput>) =>
      saveWithRole(role, (roleArn) => createAgentRuntime({ ...input, roleArn })),
    () => [RUNTIMES_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateAgentRuntime(id: string) {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<UpdateAgentRuntimeInput>) =>
      saveWithOptionalRole(role, (roleArn) => updateAgentRuntime(id, { ...input, roleArn })),
    () => [runtimeKeys.runtime(id), runtimeKeys.list, agentCoreKeys.serviceRoles],
  );
}

export interface DeleteAgentRuntimeVariables {
  id: string;
  /** Deletes the endpoints other than DEFAULT first. */
  withEndpoints: boolean;
}

export function useDeleteAgentRuntime() {
  return useAgentCoreMutation(
    ({ id, withEndpoints }: DeleteAgentRuntimeVariables) =>
      withEndpoints ? deleteAgentRuntimeAndEndpoints(id) : deleteAgentRuntime(id),
    () => [runtimeKeys.list],
    ({ id }) => [runtimeKeys.runtime(id)],
  );
}

export function useCreateAgentRuntimeEndpoint(id: string) {
  return useAgentCoreMutation(
    (input: CreateEndpointInput) => createAgentRuntimeEndpoint(id, input),
    () => [runtimeKeys.endpoints(id)],
  );
}

export function useUpdateAgentRuntimeEndpoint(id: string) {
  return useAgentCoreMutation(
    ({ name, input }: { name: string; input: UpdateEndpointInput }) =>
      updateAgentRuntimeEndpoint(id, name, input),
    () => [runtimeKeys.endpoints(id)],
  );
}

export function useDeleteAgentRuntimeEndpoint(id: string) {
  return useAgentCoreMutation(
    (name: string) => deleteAgentRuntimeEndpoint(id, name),
    () => [runtimeKeys.endpoints(id)],
  );
}
