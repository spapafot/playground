import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStartBuildWorkflow } from '../safeguards-queries';
import type { UnbuiltDefinition } from './policy-builds';

const TEXTS: Record<UnbuiltDefinition, { header: string; content: string }> = {
  'newer-than-build': {
    header: 'The definition is newer than the last completed build',
    content: 'The results and the tests of that build use the older definition.',
  },
  'without-build': {
    header: 'The definition has no completed build',
    content: 'Tests need one.',
  },
};

interface UnbuiltDefinitionAlertProps {
  policyId: string;
  /** From useUnbuiltDefinition. */
  unbuilt: UnbuiltDefinition;
  /** The button waits for the build that runs: two together can be more than a policy may have. */
  isBuildRunning: boolean;
}

/** Built without a capture: a definition can be saved while a build of an older one runs. */
export function UnbuiltDefinitionAlert({
  policyId,
  unbuilt,
  isBuildRunning,
}: UnbuiltDefinitionAlertProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const startBuild = useStartBuildWorkflow();
  const { header, content } = TEXTS[unbuilt];

  // The alert is gone once the list has the new build, so callbacks of mutate() would be lost
  async function build(): Promise<void> {
    try {
      await startBuild.mutateAsync({ policyId, build: { type: 'IMPORT_POLICY' } });
      notify({ type: 'success', content: 'The build of the definition has started.' });
    } catch (error) {
      reportError(error as ApiError, 'Failed to start the policy build');
    }
  }

  return (
    <Alert
      type="warning"
      header={header}
      action={
        <DoubleClickGuard>
          <Button
            disabled={isBuildRunning}
            disabledReason="Another build is running."
            loading={startBuild.isPending}
            onClick={() => void build()}
          >
            Build definition
          </Button>
        </DoubleClickGuard>
      }
    >
      {content}
    </Alert>
  );
}
