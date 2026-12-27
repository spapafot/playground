import type { QueryClient } from '@tanstack/react-query';

import { ApiError } from '../../../../api/client';
import { listBuildWorkflows } from '../safeguards-api';
import { isBuildRunning } from '../safeguards-format';
import { policyKeys, useBuildResults, usePolicyDefinition } from '../safeguards-queries';
import type { BuildWorkflow, PolicyDefinition } from '../safeguards-types';

export const SCENARIO_BUILD = 'GENERATE_POLICY_SCENARIOS';

/** Builds that make no definition: tests don't run on them. */
const REPORT_BUILD_TYPES = new Set([SCENARIO_BUILD, 'GENERATE_FIDELITY_REPORT']);

const HTTP_CONFLICT = 409;

/** What the list of a policy's builds says. Every page takes it from here. */
export interface PolicyBuilds {
  /** The build that runs now, of any type. A policy runs one build at a time. */
  running: BuildWorkflow | undefined;
  /** The build that tests run on: the newest completed one that made a definition. */
  latest: BuildWorkflow | undefined;
}

/** The build that a test run uses, or why there can't be one now. */
export type TestRunBuild =
  | { buildWorkflowId: string; blockedReason?: undefined }
  | { buildWorkflowId?: undefined; blockedReason: string };

function makesDefinition({ type }: BuildWorkflow): boolean {
  return !REPORT_BUILD_TYPES.has(type);
}

/** `builds` has the newest one first, as the API lists them. */
export function policyBuildsOf(builds: readonly BuildWorkflow[]): PolicyBuilds {
  const running = builds.find(({ status }) => isBuildRunning(status));
  const latest = builds.find((build) => build.status === 'COMPLETED' && makesDefinition(build));
  return { running, latest };
}

export function testRunBuildOf({ running, latest }: PolicyBuilds): TestRunBuild {
  // The page shows the results on the newest build, so it would drop those of a run made now
  if (running && makesDefinition(running)) {
    return { blockedReason: 'A build is running. Run the tests when it has ended.' };
  }
  return latest
    ? { buildWorkflowId: latest.id }
    : { blockedReason: 'Tests run on a completed build, and the policy has none.' };
}

/**
 * True when the types, variables and rules are equal. A build writes the expression where a rule
 * has no text.
 */
export function isSameDefinition(first: PolicyDefinition, second: PolicyDefinition): boolean {
  const content = ({ types, variables, rules }: PolicyDefinition) =>
    JSON.stringify([
      types,
      variables,
      rules.map(({ id, expression, alternateExpression }) => [
        id,
        expression,
        alternateExpression ?? expression,
      ]),
    ]);
  return content(first) === content(second);
}

export type UnbuiltDefinition = 'newer-than-build' | 'without-build';

/** Whether the stored definition still needs a build, undefined while one runs or is read. */
export function useUnbuiltDefinition(
  policyId: string,
  builds: readonly BuildWorkflow[] | undefined,
): UnbuiltDefinition | undefined {
  const { running, latest } = policyBuildsOf(builds ?? []);
  const { data: definition } = usePolicyDefinition(policyId);
  const { data: results } = useBuildResults(policyId, latest?.id ?? '', Boolean(latest));
  if (!builds || !definition || (running && makesDefinition(running))) return undefined;
  if (!latest) return 'without-build';
  const built = results?.definition;
  return built && !isSameDefinition(built, definition) ? 'newer-than-build' : undefined;
}

/** The builds as they are now. A page that is open for a while can miss one started elsewhere. */
export function readBuildsNow(
  queryClient: QueryClient,
  policyId: string,
): Promise<BuildWorkflow[]> {
  return queryClient.fetchQuery<BuildWorkflow[], ApiError>({
    queryKey: policyKeys.buildWorkflows(policyId),
    queryFn: () => listBuildWorkflows(policyId),
  });
}

export function buildConflict(message: string): ApiError {
  return new ApiError(HTTP_CONFLICT, 'BuildConflict', message);
}
