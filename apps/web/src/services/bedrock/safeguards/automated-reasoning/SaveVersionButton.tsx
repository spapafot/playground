import Button from '@cloudscape-design/components/button';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useCreatePolicyVersion } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';

/**
 * "Save as new version": a snapshot of the working draft with the definition hash that the page
 * shows. Bedrock refuses an old hash (409).
 */
export function SaveVersionButton({ policy }: { policy: Policy }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createVersion = useCreatePolicyVersion(policy.id);

  function create(): void {
    if (!policy.definitionHash) return;
    createVersion.mutate(policy.definitionHash, {
      onSuccess: () => notify({ type: 'success', content: 'Version created successfully.' }),
      onError: (error) => reportError(error, 'Failed to create version'),
    });
  }

  return (
    <DoubleClickGuard>
      <Button disabled={!policy.definitionHash} loading={createVersion.isPending} onClick={create}>
        Save as new version
      </Button>
    </DoubleClickGuard>
  );
}
