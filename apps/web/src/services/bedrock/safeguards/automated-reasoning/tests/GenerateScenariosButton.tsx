import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { useReportError } from '../../../../../shell/notifications';
import { useBuildWorkflows, usePolicy, useStartBuildWorkflow } from '../../safeguards-queries';
import type { BuildWorkflow, Policy } from '../../safeguards-types';
import { GenerateScenariosModal } from './GenerateScenariosModal';
import type { PolicyTest } from './policy-tests-types';

const SCENARIO_BUILD = 'GENERATE_POLICY_SCENARIOS';

/** The last build of scenarios, if the policy did not change after it. */
function currentScenarioBuild(
  builds: readonly BuildWorkflow[],
  policy: Policy | undefined,
): BuildWorkflow | undefined {
  // The API lists the newest build first
  const latest = builds.find(
    ({ type, status }) => type === SCENARIO_BUILD && status === 'COMPLETED',
  );
  if (!latest?.createdAt || !policy?.updatedAt) return undefined;
  return latest.createdAt >= policy.updatedAt ? latest : undefined;
}

interface GenerateScenariosButtonProps {
  policyId: string;
  tests: readonly PolicyTest[];
}

/** "Generate": starts a build of scenarios, unless there is one of the policy as it is now. */
export function GenerateScenariosButton({ policyId, tests }: GenerateScenariosButtonProps) {
  const reportError = useReportError();
  const policy = usePolicy(policyId);
  const builds = useBuildWorkflows(policyId);
  const startBuild = useStartBuildWorkflow();
  const [openWorkflowId, setOpenWorkflowId] = useState<string>();

  function generate(): void {
    const current = currentScenarioBuild(builds.data ?? [], policy.data);
    if (current) {
      setOpenWorkflowId(current.id);
      return;
    }
    startBuild.mutate(
      { policyId, build: { type: SCENARIO_BUILD } },
      {
        onSuccess: ({ id }) => setOpenWorkflowId(id),
        onError: (error) => reportError(error, 'Failed to generate scenarios'),
      },
    );
  }

  return (
    <>
      <Button
        disabled={policy.isPending || builds.isPending}
        loading={startBuild.isPending}
        onClick={generate}
      >
        Generate
      </Button>
      {openWorkflowId && (
        <GenerateScenariosModal
          policyId={policyId}
          workflowId={openWorkflowId}
          tests={tests}
          onDismiss={() => setOpenWorkflowId(undefined)}
        />
      )}
    </>
  );
}
