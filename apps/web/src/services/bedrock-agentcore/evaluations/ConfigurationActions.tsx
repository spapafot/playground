import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications } from '../../../shell/notifications';
import { DeleteDialog } from '../components/DeleteDialog';
import { updateFailure } from '../components/update-failure';
import { NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { isChanging } from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import {
  useDeleteEvaluationConfiguration,
  useUpdateEvaluationConfiguration,
} from './evaluations-queries';
import type { EvaluationConfigurationSummary } from './evaluations-types';

interface ConfigurationActionsProps {
  /** Undefined while none is selected or loaded. */
  configuration: EvaluationConfigurationSummary | undefined;
  onDeleted?: () => void;
  /** The console has another order and another label there. */
  isOnDetailsPage?: boolean;
  /** The primary button of the list. */
  children?: ReactNode;
}

/** Edit, Delete and Enable or Disable, for the list and the details page. */
export function ConfigurationActions({
  configuration,
  onDeleted,
  isOnDetailsPage = false,
  children,
}: ConfigurationActionsProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateConfiguration = useUpdateEvaluationConfiguration();
  const deleteConfiguration = useDeleteEvaluationConfiguration();
  const [deleting, setDeleting] = useState<EvaluationConfigurationSummary | null>(null);
  const isBusy = configuration !== undefined && isChanging(configuration);
  const disabled = !configuration || isBusy;
  const disabledReason = isBusy ? NO_CHANGE_WHILE_SETTLING : undefined;
  const toggleLabel = configuration?.isEnabled ? 'Disable' : 'Enable';
  const listToggleLabel = configuration ? toggleLabel : 'Enable/Disable';

  function toggle({ id, name, isEnabled }: EvaluationConfigurationSummary): void {
    updateConfiguration.mutate(
      { id, input: { isEnabled: !isEnabled } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Evaluation configuration ${name} ${isEnabled ? 'disabled' : 'enabled'}.`,
          }),
        onError: (error) => notify(updateFailure(error, `evaluation configuration ${name}`)),
      },
    );
  }

  const editButton = (
    <Button
      key="edit"
      disabled={disabled}
      disabledReason={disabledReason}
      onClick={() => configuration && navigate(evaluationPaths.editConfiguration(configuration.id))}
    >
      Edit
    </Button>
  );
  const deleteButton = (
    <Button
      key="delete"
      disabled={disabled}
      disabledReason={disabledReason}
      onClick={() => configuration && setDeleting(configuration)}
    >
      Delete
    </Button>
  );

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        {isOnDetailsPage ? [deleteButton, editButton] : [editButton, deleteButton]}
        {/* The second click of a double click would undo the first */}
        <DoubleClickGuard key="toggle">
          <Button
            disabled={disabled}
            disabledReason={disabledReason}
            loading={updateConfiguration.isPending}
            onClick={() => configuration && toggle(configuration)}
          >
            {isOnDetailsPage ? `${toggleLabel} evaluation` : listToggleLabel}
          </Button>
        </DoubleClickGuard>
        {children}
      </SpaceBetween>
      {deleting && (
        <DeleteDialog
          title="Delete evaluation configuration"
          confirmationText="confirm"
          fieldLabel='To avoid accidental deletions, we ask you to provide additional written consent. To confirm this delete, type "confirm".'
          deletion={deleteConfiguration}
          variables={deleting.id}
          successText={`Evaluation configuration ${deleting.name} was deleted.`}
          failureTitle="Failed to delete evaluation configuration"
          onDismiss={() => setDeleting(null)}
          onDeleted={onDeleted}
        >
          {`This action will permanently delete the evaluation configuration "${deleting.name}".`}
        </DeleteDialog>
      )}
    </>
  );
}
