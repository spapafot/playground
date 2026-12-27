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
  createAbTest,
  deleteAbTest,
  getAbTest,
  listAbTests,
  updateAbTest,
} from './optimizations-api';
import type {
  AbTest,
  AbTestSummary,
  CreateAbTestInput,
  UpdateAbTestInput,
} from './optimizations-types';

const AB_TESTS_KEY = agentCoreKeys.area('ab-tests');

export const abTestKey = (id: string) => [...AB_TESTS_KEY, 'details', id] as const;

function refreshWhileSettling(tests: readonly AbTestSummary[]): number | false {
  return tests.some(({ status }) => isSettling(status)) ? TRANSITIONAL_REFRESH_MS : false;
}

export function useAbTests(): UseQueryResult<AbTestSummary[], ApiError> {
  return useQuery<AbTestSummary[], ApiError>({
    queryKey: [...AB_TESTS_KEY, 'list'],
    queryFn: listAbTests,
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function useAbTest(id: string): UseQueryResult<AbTest, ApiError> {
  return useQuery<AbTest, ApiError>({
    queryKey: abTestKey(id),
    queryFn: () => getAbTest(id),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ? [state.data] : []),
  });
}

/** A new service role shows up in the role picker of every AgentCore form. */
export function useCreateAbTest() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateAbTestInput>) =>
      saveWithRole(role, (roleArn) => createAbTest({ ...input, roleArn })),
    () => [AB_TESTS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateAbTest(id: string) {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<UpdateAbTestInput>) =>
      saveWithOptionalRole(role, (roleArn) => updateAbTest(id, { ...input, roleArn })),
    () => [AB_TESTS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useDeleteAbTest() {
  return useAgentCoreMutation(
    deleteAbTest,
    () => [AB_TESTS_KEY],
    (id: string) => [abTestKey(id)],
  );
}
