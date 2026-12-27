import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  saveWithOptionalRole,
  saveWithRole,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { TRANSITIONAL_REFRESH_MS } from '../identity-memory/identity-memory-format';
import { isSettling } from '../tools/tools-format';
import {
  createConsentPortal,
  deleteConsentPortal,
  getConsentPortal,
  listConsentPortals,
  updateConsentPortal,
} from './consent-portals-api';
import type {
  ConsentPortal,
  ConsentPortalSummary,
  CreateConsentPortalInput,
  UpdateConsentPortalInput,
} from './consent-portals-types';

const PORTALS_KEY = agentCoreKeys.area('consent-portals');

export const consentPortalKey = (id: string) => [...PORTALS_KEY, 'details', id] as const;

function refreshWhileSettling(portals: readonly ConsentPortalSummary[]): number | false {
  return portals.some(({ status }) => isSettling(status)) ? TRANSITIONAL_REFRESH_MS : false;
}

export function useConsentPortals(): UseQueryResult<ConsentPortalSummary[], ApiError> {
  return useQuery<ConsentPortalSummary[], ApiError>({
    queryKey: [...PORTALS_KEY, 'list'],
    queryFn: listConsentPortals,
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function useConsentPortal(id: string): UseQueryResult<ConsentPortal, ApiError> {
  return useQuery<ConsentPortal, ApiError>({
    queryKey: consentPortalKey(id),
    queryFn: () => getConsentPortal(id),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ? [state.data] : []),
  });
}

/** A new service role shows up in the role picker of every AgentCore form. */
export function useCreateConsentPortal() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateConsentPortalInput>) =>
      saveWithRole(role, (roleArn) => createConsentPortal({ ...input, roleArn })),
    () => [PORTALS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateConsentPortal(id: string) {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<UpdateConsentPortalInput>) =>
      saveWithOptionalRole(role, (roleArn) => updateConsentPortal(id, { ...input, roleArn })),
    () => [PORTALS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useDeleteConsentPortal() {
  return useAgentCoreMutation(
    deleteConsentPortal,
    () => [PORTALS_KEY],
    (id: string) => [consentPortalKey(id)],
  );
}
