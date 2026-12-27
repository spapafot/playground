import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { useBedrockMutation } from '../../../bedrock-queries';
import { getBuildResults, getPolicyDefinition, startBuildWorkflow } from '../../safeguards-api';
import { canCancelBuild } from '../../safeguards-format';
import { policyKeys } from '../../safeguards-queries';
import type { BuildResults, PolicyDefinition } from '../../safeguards-types';
import {
  buildConflict,
  isSameDefinition,
  policyBuildsOf,
  readBuildsNow,
  SCENARIO_BUILD,
  testRunBuildOf,
} from '../policy-builds';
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
} from './policy-tests-types';

const RUN_REFRESH_MS = 1000;

export const SCENARIOS_BLOCKED_REASON = 'A build is running. Generate scenarios when it has ended.';

export const policyTestKeys = {
  list: (policyId: string) => [...policyKeys.policy(policyId), 'tests'] as const,
  onBuild: (policyId: string, buildWorkflowId: string | undefined) =>
    [...policyKeys.policy(policyId), 'tests', { buildWorkflowId }] as const,
  test: (policyId: string, testId: string) =>
    [...policyKeys.policy(policyId), 'tests', testId] as const,
};

/**
 * The tests with their results on `buildWorkflowId`, so a newer build is read as soon as the list
 * of builds has it. Refreshes every second while a test runs.
 */
export function usePolicyTests(
  policyId: string,
  buildWorkflowId: string | undefined,
  enabled: boolean,
): UseQueryResult<PolicyTests, ApiError> {
  return useQuery<PolicyTests, ApiError>({
    queryKey: policyTestKeys.onBuild(policyId, buildWorkflowId),
    queryFn: () => listPolicyTests(policyId, buildWorkflowId),
    enabled,
    placeholderData: keepPreviousData,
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

/** Runs the given tests, or all of them, on the build that is the newest one at that moment. */
export function useRunPolicyTests(policyId: string) {
  const queryClient = useQueryClient();
  return useBedrockMutation(
    async (testIds: string[] | undefined) => {
      const builds = policyBuildsOf(await readBuildsNow(queryClient, policyId));
      const { buildWorkflowId, blockedReason } = testRunBuildOf(builds);
      if (blockedReason !== undefined) throw buildConflict(blockedReason);
      await runPolicyTests(policyId, { buildWorkflowId, testIds });
    },
    () => [policyTestKeys.list(policyId), policyKeys.definition(policyId)],
  );
}

/**
 * Answers the ID of a build with the scenarios of the policy as it is now: the one that runs, the
 * last one while the definition is still the same, or else a new one.
 */
export function useScenarioBuild(policyId: string) {
  const queryClient = useQueryClient();
  return useBedrockMutation(
    async () => {
      const [builds, definition] = await Promise.all([
        readBuildsNow(queryClient, policyId),
        queryClient.fetchQuery<PolicyDefinition, ApiError>({
          queryKey: policyKeys.definition(policyId),
          queryFn: () => getPolicyDefinition(policyId),
        }),
      ]);
      const { running } = policyBuildsOf(builds);
      const generating = running.find(
        ({ type, status }) => type === SCENARIO_BUILD && canCancelBuild(status),
      );
      if (generating) return generating.id;
      if (running.length > 0) throw buildConflict(SCENARIOS_BLOCKED_REASON);
      const last = builds.find(
        ({ type, status }) => type === SCENARIO_BUILD && status === 'COMPLETED',
      );
      if (last) {
        const results = await queryClient.fetchQuery<BuildResults, ApiError>({
          queryKey: policyKeys.buildResults(policyId, last.id),
          queryFn: () => getBuildResults(policyId, last.id),
        });
        if (results.definition && isSameDefinition(results.definition, definition)) return last.id;
      }
      return (await startBuildWorkflow(policyId, { type: SCENARIO_BUILD })).id;
    },
    () => [policyKeys.buildWorkflows(policyId)],
  );
}
