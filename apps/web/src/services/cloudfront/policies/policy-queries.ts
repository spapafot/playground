import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { refreshAfterDelete } from '../../../api/remove-queries-once-unused';
import { cloudFrontKeys } from '../cloudfront-queries';
import type {
  Edit,
  PolicyBase,
  PolicyDetail,
  PolicyKind,
  PolicySummary,
} from '../cloudfront-types';
import { POLICY_KINDS } from './policy-kinds';

/** What changes with a policy. The options are those of the behavior forms. */
export const POLICY_CHANGE_KEYS = [cloudFrontKeys.policies, cloudFrontKeys.policyOptions] as const;

function policiesPath(kind: PolicyKind, id?: string): string {
  const path = `/cloudfront/${kind}-policies`;
  return id === undefined ? path : `${path}/${encodeURIComponent(id)}`;
}

export function createPolicy(kind: PolicyKind, settings: PolicyBase): Promise<unknown> {
  return request<unknown>(policiesPath(kind), { method: 'POST', body: settings });
}

export function updatePolicy(
  kind: PolicyKind,
  id: string,
  edit: Edit<PolicyBase>,
): Promise<unknown> {
  return request<void>(policiesPath(kind, id), { method: 'PUT', body: edit });
}

export function usePolicies(kind: PolicyKind): UseQueryResult<PolicySummary[], ApiError> {
  return useQuery<PolicySummary[], ApiError>({
    queryKey: cloudFrontKeys.policyList(kind),
    queryFn: async () => {
      const { many } = POLICY_KINDS[kind];
      return (await request<Record<string, PolicySummary[]>>(policiesPath(kind)))[many] ?? [];
    },
  });
}

/** The settings are those of the kind. */
export async function readPolicy(kind: PolicyKind, id: string): Promise<PolicyDetail<PolicyBase>> {
  const answer = await request<Record<string, PolicyDetail<PolicyBase>>>(policiesPath(kind, id));
  return answer[POLICY_KINDS[kind].one] as PolicyDetail<PolicyBase>;
}

export function usePolicy(
  kind: PolicyKind,
  id: string,
): UseQueryResult<PolicyDetail<PolicyBase>, ApiError> {
  return useQuery<PolicyDetail<PolicyBase>, ApiError>({
    queryKey: cloudFrontKeys.policy(kind, id),
    queryFn: () => readPolicy(kind, id),
  });
}

export function useDeletePolicy(kind: PolicyKind): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (id) => request<void>(policiesPath(kind, id), { method: 'DELETE' }),
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.policy(kind, id), POLICY_CHANGE_KEYS),
  });
}
