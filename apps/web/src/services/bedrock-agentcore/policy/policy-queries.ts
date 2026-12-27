import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import { TRANSITIONAL_REFRESH_MS } from '../identity-memory/identity-memory-format';
import { updateGateway } from '../tools/tools-api';
import { isSettling } from '../tools/tools-format';
import type { UpdateGatewayInput } from '../tools/tools-types';
import {
  createPolicy,
  createPolicyEngine,
  deletePolicy,
  deletePolicyEngine,
  getPolicy,
  getPolicyEngine,
  listAssociatedGateways,
  listPolicies,
  listPolicyEngines,
  updatePolicy,
  updatePolicyEngine,
} from './policy-api';
import type {
  AssociatedGateway,
  CreatePolicyInput,
  Policy,
  PolicyEngine,
  UpdatePolicyEngineInput,
  UpdatePolicyInput,
} from './policy-types';

const ENGINES_KEY = agentCoreKeys.area('policy-engines');

export const policyKeys = {
  engine: (id: string) => [...ENGINES_KEY, 'details', id] as const,
  gateways: (engineId: string) => [...ENGINES_KEY, 'gateways', engineId] as const,
  policies: (engineId: string) => [...ENGINES_KEY, 'policies', engineId, 'list'] as const,
  policy: (engineId: string, policyId: string) =>
    [...ENGINES_KEY, 'policies', engineId, 'details', policyId] as const,
};

interface WithStatus {
  status: string | null;
}

/** Reads again while a change is under way, which takes some seconds. */
function refreshWhileSettling(items: readonly WithStatus[]): number | false {
  return items.some(({ status }) => isSettling(status)) ? TRANSITIONAL_REFRESH_MS : false;
}

export function usePolicyEngines(): UseQueryResult<PolicyEngine[], ApiError> {
  return useQuery<PolicyEngine[], ApiError>({
    queryKey: [...ENGINES_KEY, 'list'],
    queryFn: listPolicyEngines,
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function usePolicyEngine(id: string): UseQueryResult<PolicyEngine, ApiError> {
  return useQuery<PolicyEngine, ApiError>({
    queryKey: policyKeys.engine(id),
    queryFn: () => getPolicyEngine(id),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ? [state.data] : []),
  });
}

export function useAssociatedGateways(
  engineId: string,
): UseQueryResult<AssociatedGateway[], ApiError> {
  return useQuery<AssociatedGateway[], ApiError>({
    queryKey: policyKeys.gateways(engineId),
    queryFn: () => listAssociatedGateways(engineId),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function usePolicies(engineId: string): UseQueryResult<Policy[], ApiError> {
  return useQuery<Policy[], ApiError>({
    queryKey: policyKeys.policies(engineId),
    queryFn: () => listPolicies(engineId),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function usePolicy(engineId: string, policyId: string): UseQueryResult<Policy, ApiError> {
  return useQuery<Policy, ApiError>({
    queryKey: policyKeys.policy(engineId, policyId),
    queryFn: () => getPolicy(engineId, policyId),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ? [state.data] : []),
  });
}

export function useCreatePolicyEngine() {
  return useAgentCoreMutation(createPolicyEngine, () => [ENGINES_KEY]);
}

export function useUpdatePolicyEngine(id: string) {
  return useAgentCoreMutation(
    (input: UpdatePolicyEngineInput) => updatePolicyEngine(id, input),
    () => [ENGINES_KEY],
  );
}

export function useDeletePolicyEngine() {
  return useAgentCoreMutation(
    deletePolicyEngine,
    () => [ENGINES_KEY],
    (id: string) => [
      policyKeys.engine(id),
      policyKeys.gateways(id),
      [...ENGINES_KEY, 'policies', id],
    ],
  );
}

/** Gives a gateway another policy engine or mode, or takes the policy engine away. */
export function useSetPolicyEngine() {
  return useAgentCoreMutation(
    ({
      gatewayId,
      ...input
    }: { gatewayId: string } & Pick<UpdateGatewayInput, 'policyEngine' | 'loaded'>) =>
      updateGateway(gatewayId, input),
    () => [agentCoreKeys.area('gateways'), ENGINES_KEY],
  );
}

export function useCreatePolicy(engineId: string) {
  return useAgentCoreMutation(
    (input: CreatePolicyInput) => createPolicy(engineId, input),
    () => [ENGINES_KEY],
  );
}

export function useUpdatePolicy(engineId: string, policyId: string) {
  return useAgentCoreMutation(
    (input: UpdatePolicyInput) => updatePolicy(engineId, policyId, input),
    () => [ENGINES_KEY],
  );
}

export function useDeletePolicy(engineId: string) {
  return useAgentCoreMutation(
    (policyId: string) => deletePolicy(engineId, policyId),
    () => [ENGINES_KEY],
    (policyId) => [policyKeys.policy(engineId, policyId)],
  );
}
