import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  saveWithOptionalRole,
  saveWithRole,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { isTransitional } from '../runtime/runtime-format';
import {
  createHarness,
  deleteHarness,
  getHarness,
  listHarnesses,
  updateHarness,
} from './harness-api';
import type {
  CreateHarnessInput,
  Harness,
  HarnessSummary,
  UpdateHarnessInput,
} from './harness-types';
import { skillS3Uris } from './skill-values';

const TRANSITION_REFRESH_MS = 2000;

export const harnessKeys = {
  list: [...agentCoreKeys.area('harnesses'), 'list'] as const,
  harness: (id: string) => agentCoreKeys.resource('harnesses', id),
};

export function useHarnesses(): UseQueryResult<HarnessSummary[], ApiError> {
  return useQuery<HarnessSummary[], ApiError>({
    queryKey: harnessKeys.list,
    queryFn: listHarnesses,
    refetchInterval: (query) =>
      (query.state.data ?? []).some(({ status }) => isTransitional(status))
        ? TRANSITION_REFRESH_MS
        : false,
  });
}

export function useHarness(id: string, enabled = true): UseQueryResult<Harness, ApiError> {
  return useQuery<Harness, ApiError>({
    queryKey: harnessKeys.harness(id),
    queryFn: () => getHarness(id),
    enabled,
    refetchInterval: (query) =>
      isTransitional(query.state.data?.status ?? null) ? TRANSITION_REFRESH_MS : false,
  });
}

/** The service can make or keep a memory for a harness, so the memories are read again too. */
export function useCreateHarness() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateHarnessInput>) =>
      saveWithRole(role, (roleArn) => createHarness({ ...input, roleArn }), {
        skillS3Uris: skillS3Uris(input.skills),
      }),
    () => [harnessKeys.list, agentCoreKeys.serviceRoles, agentCoreKeys.area('memories')],
  );
}

/** `harness` is what the save changes: a new role must read its skills, also the unchanged ones. */
export function useUpdateHarness({ id, skills }: Pick<Harness, 'id' | 'skills'>) {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<UpdateHarnessInput>) =>
      saveWithOptionalRole(role, (roleArn) => updateHarness(id, { ...input, roleArn }), {
        skillS3Uris: skillS3Uris(input.skills ?? skills),
      }),
    () => [
      harnessKeys.harness(id),
      harnessKeys.list,
      agentCoreKeys.serviceRoles,
      agentCoreKeys.area('memories'),
    ],
  );
}

export function useDeleteHarness() {
  return useAgentCoreMutation(
    ({ id, withManagedMemory }: { id: string; withManagedMemory: boolean }) =>
      deleteHarness(id, withManagedMemory),
    () => [harnessKeys.list, agentCoreKeys.area('memories')],
    ({ id }) => [harnessKeys.harness(id)],
  );
}
