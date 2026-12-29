import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { executionBlocker } from '../change-set/change-set-state';
import { cloudformationPaths } from '../cloudformation-paths';
import { useChangeSet, useExecuteChangeSet } from '../cloudformation-queries';
import type { LoadedStackState, StackSummary } from '../cloudformation-types';
import { DELETION_POLICY_URL, FAILURE_OPTIONS_URL } from '../documentation';
import {
  DELETE_ALL,
  DELETE_NEW_RESOURCES_DESCRIPTION,
  DELETE_NEW_RESOURCES_ITEMS,
  DELETE_NEW_RESOURCES_LABEL,
  PRESERVE,
  PRESERVE_DESCRIPTION,
  ROLL_BACK,
  ROLL_BACK_DESCRIPTION,
  USE_POLICY,
} from '../failure-options';
import { useClientRequestToken } from './stack-dialog';

interface ExecuteChangeSetModalProps {
  stack: Pick<StackSummary, 'id' | 'status' | 'updatedTime'>;
  changeSetId: string;
  changeSetName: string;
  onDismiss: () => void;
}

export function ExecuteChangeSetModal({
  stack,
  changeSetId,
  changeSetName,
  onDismiss,
}: ExecuteChangeSetModalProps) {
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const query = useChangeSet(stack.id, changeSetId);
  const changeSet = freshData(query);
  const execute = useExecuteChangeSet(stack.id, changeSetId);
  const clientRequestToken = useClientRequestToken();
  // The state that the user saw: polling must not swap it while the dialog is open
  const [loaded] = useState<LoadedStackState>(() => ({
    status: stack.status,
    updatedTime: stack.updatedTime,
  }));
  const [deletesAll, setDeletesAll] = useState(false);
  const blocker = changeSet ? executionBlocker(changeSet) : null;

  function confirm(): void {
    execute.mutate(
      { retainExceptOnCreate: deletesAll, clientRequestToken, loaded },
      {
        onSuccess: () => {
          notify({ type: 'info', content: `${changeSetId} has been executed` });
          onDismiss();
          navigate(cloudformationPaths.stack(stack.id, 'events'));
        },
      },
    );
  }

  return (
    <FormModal
      header="Execute change set?"
      saving={execute.isPending}
      saveLabel="Execute change set"
      saveDisabled={!changeSet || blocker !== null}
      error={dialogFailure(execute.error, `Failed to execute ${changeSetName}`)}
      onSave={confirm}
      onDismiss={() => {
        if (!execute.isPending) onDismiss();
      }}
    >
      <SpaceBetween size="l">
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="the change set"
            onRetry={() => void query.refetch()}
          />
        )}
        {blocker ? (
          <Alert type="warning">{blocker}</Alert>
        ) : (
          <Alert type="info">
            Rollback behavior was configured when this change set was created and cannot be changed
            during execution.
          </Alert>
        )}
        <FormField
          label="Behavior on provisioning failure"
          description={
            <>
              Specify the roll back behavior for a stack failure.{' '}
              <Link href={FAILURE_OPTIONS_URL} external fontSize="inherit">
                Learn more
              </Link>
            </>
          }
        >
          <RadioGroup
            value={changeSet ? (changeSet.disableRollback ? PRESERVE : ROLL_BACK) : null}
            items={[
              {
                value: ROLL_BACK,
                label: 'Roll back all stack resources',
                description: ROLL_BACK_DESCRIPTION,
                disabled: true,
              },
              {
                value: PRESERVE,
                label: 'Preserve successfully provisioned resources',
                description: PRESERVE_DESCRIPTION,
                disabled: true,
              },
            ]}
          />
        </FormField>
        <FormField
          label={DELETE_NEW_RESOURCES_LABEL}
          description={
            <>
              {DELETE_NEW_RESOURCES_DESCRIPTION}{' '}
              <Link href={DELETION_POLICY_URL} external fontSize="inherit">
                Learn more
              </Link>
            </>
          }
        >
          <RadioGroup
            value={deletesAll ? DELETE_ALL : USE_POLICY}
            items={DELETE_NEW_RESOURCES_ITEMS}
            onChange={({ detail }) => setDeletesAll(detail.value === DELETE_ALL)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
