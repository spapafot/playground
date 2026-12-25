import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { useBedrockMutation } from '../../../bedrock-queries';
import { policyKeys } from '../../safeguards-queries';
import {
  createPolicyTest,
  deletePolicyTest,
  getPolicyTest,
  listPolicyTests,
  runPolicyTests,
  updatePolicyTest,
} from './policy-tests-api';
import { isTestRunning } from './policy-test-format';
import type {
  PolicyTest,
  PolicyTestEdit,
  PolicyTests,
  PolicyTestSettings,
  TestRunInput,
} from './policy-tests-types';

const RUN_REFRESH_MS = 1000;

export const policyTestKeys = {
  list: (policyId: string) => [...policyKeys.policy(policyId), 'tests'] as const,
  test: (policyId: string, testId: string) =>
    [...policyKeys.policy(policyId), 'tests', testId] as const,
};

/** Refreshes every second while a test runs. */
export function usePolicyTests(policyId: string): UseQueryResult<PolicyTests, ApiError> {
  return useQuery<PolicyTests, ApiError>({
    queryKey: policyTestKeys.list(policyId),
    queryFn: () => listPolicyTests(policyId),
    refetchInterval: ({ state }) =>
      (state.data?.tests ?? []).some(({ result }) => isTestRunning(result))
        ? RUN_REFRESH_MS
        : false,
  });
}

export function usePolicyTest(
  policyId: string,
  testId: string,
): UseQueryResult<PolicyTest, ApiError> {
  return useQuery<PolicyTest, ApiError>({
    queryKey: policyTestKeys.test(policyId, testId),
    queryFn: () => getPolicyTest(policyId, testId),
  });
}

export function useCreatePolicyTest(policyId: string) {
  return useBedrockMutation(
    (settings: PolicyTestSettings) => createPolicyTest(policyId, settings),
    () => [policyTestKeys.list(policyId)],
  );
}

export function useUpdatePolicyTest(policyId: string, testId: string) {
  return useBedrockMutation(
    (edit: PolicyTestEdit) => updatePolicyTest(policyId, testId, edit),
    () => [policyTestKeys.list(policyId)],
  );
}

export function useDeletePolicyTest(policyId: string) {
  return useBedrockMutation(
    (test: Pick<PolicyTest, 'id' | 'updatedAt'>) => deletePolicyTest(policyId, test),
    () => [policyTestKeys.list(policyId)],
    (test) => [policyTestKeys.test(policyId, test.id)],
  );
}

export function useRunPolicyTests(policyId: string) {
  return useBedrockMutation(
    (input: TestRunInput) => runPolicyTests(policyId, input),
    () => [policyTestKeys.list(policyId)],
  );
}
