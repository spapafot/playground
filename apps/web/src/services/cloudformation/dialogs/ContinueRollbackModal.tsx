import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { useContinueRollback, useStackResources } from '../cloudformation-queries';
import type { StackResource } from '../cloudformation-types';
import { type StackDialogProps, useClientRequestToken } from './stack-dialog';

/** CloudFormation skips only resources whose rollback failed. */
function canBeSkipped({ status }: StackResource): boolean {
  return status === 'UPDATE_FAILED';
}

export function ContinueRollbackModal({ stack, onDismiss, onStarted }: StackDialogProps) {
  const { notify } = useNotifications();
  const query = useStackResources(stack);
  const failed = freshData(query)?.filter(canBeSkipped);
  const continueRollback = useContinueRollback(stack.id);
  const clientRequestToken = useClientRequestToken();
  const [skipped, setSkipped] = useState<readonly string[]>([]);

  function toggle(logicalId: string, isSkipped: boolean): void {
    setSkipped((current) =>
      isSkipped ? [...current, logicalId] : current.filter((id) => id !== logicalId),
    );
  }

  function confirm(): void {
    continueRollback.mutate(
      { resourcesToSkip: [...skipped], clientRequestToken },
      {
        onSuccess: () => {
          notify({ type: 'info', content: `Continue update rollback initiated for ${stack.id}` });
          onStarted?.();
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Continue update rollback"
      saving={continueRollback.isPending}
      saveLabel="Continue update rollback"
      error={dialogFailure(continueRollback.error, 'Failed to continue the rollback')}
      onSave={confirm}
      onDismiss={() => {
        if (!continueRollback.isPending) onDismiss();
      }}
    >
      <SpaceBetween size="m">
        <Box>
          CloudFormation tries again to take <b>{stack.name}</b> back to the state before the last
          update. Remove the cause of the failure first, or skip the resources that cannot be rolled
          back.
        </Box>
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="resources"
            onRetry={() => void query.refetch()}
          />
        )}
        {!failed && !query.error && <LoadingState text="Loading resources" />}
        {failed && (
          <FormField
            label="Resources to skip - optional"
            description="Resources whose rollback failed."
          >
            {failed.length === 0 ? (
              <Box color="text-status-inactive">No resources can be skipped.</Box>
            ) : (
              <SpaceBetween size="xs">
                {failed.map(({ logicalId, type, statusReason }) => (
                  <Checkbox
                    key={logicalId}
                    checked={skipped.includes(logicalId)}
                    description={[type, statusReason].filter(Boolean).join(' - ')}
                    onChange={({ detail }) => toggle(logicalId, detail.checked)}
                  >
                    {logicalId}
                  </Checkbox>
                ))}
              </SpaceBetween>
            )}
          </FormField>
        )}
        {skipped.length > 0 && (
          <Alert type="warning">
            CloudFormation shows skipped resources as UPDATE_COMPLETE, although they are not as the
            template says. Correct them or the template before the next update.
          </Alert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
