import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { useReportError } from '../../../../../shell/notifications';
import type { PolicyBuilds } from '../policy-builds';
import { SCENARIO_BUILD } from '../policy-builds';
import { GenerateScenariosModal } from './GenerateScenariosModal';
import { SCENARIOS_BLOCKED_REASON, useScenarioBuild } from './policy-tests-queries';
import type { PolicyTest } from './policy-tests-types';

interface GenerateScenariosButtonProps {
  policyId: string;
  builds: PolicyBuilds;
  tests: readonly PolicyTest[];
}

/** "Generate": opens the build with the scenarios of the policy as it is now. */
export function GenerateScenariosButton({ policyId, builds, tests }: GenerateScenariosButtonProps) {
  const reportError = useReportError();
  const scenarioBuild = useScenarioBuild(policyId);
  const [openWorkflowId, setOpenWorkflowId] = useState<string>();

  function generate(): void {
    scenarioBuild.mutate(undefined, {
      onSuccess: setOpenWorkflowId,
      onError: (error) => reportError(error, 'Failed to generate scenarios'),
    });
  }

  return (
    <>
      <Button
        disabled={builds.running !== undefined && builds.running.type !== SCENARIO_BUILD}
        disabledReason={SCENARIOS_BLOCKED_REASON}
        loading={scenarioBuild.isPending}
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
