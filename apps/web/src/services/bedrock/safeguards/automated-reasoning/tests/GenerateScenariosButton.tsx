import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../../components/DoubleClickGuard';
import { useReportError } from '../../../../../shell/notifications';
import { type PolicyBuilds, SCENARIO_BUILD } from '../policy-builds';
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
  const isGenerating = builds.running.some(({ type }) => type === SCENARIO_BUILD);

  function generate(): void {
    scenarioBuild.mutate(undefined, {
      onSuccess: setOpenWorkflowId,
      onError: (error) => reportError(error, 'Failed to generate scenarios'),
    });
  }

  return (
    <>
      <DoubleClickGuard>
        <Button
          disabled={builds.running.length > 0 && !isGenerating}
          disabledReason={SCENARIOS_BLOCKED_REASON}
          loading={scenarioBuild.isPending}
          onClick={generate}
        >
          Generate
        </Button>
      </DoubleClickGuard>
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
