import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications } from '../../../shell/notifications';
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
  /** The primary button of the list. */
  children?: ReactNode;
}

/** Edit, Delete and Enable or Disable, for the list and the details page. */
export function ConfigurationActions({
  configuration,
  onDeleted,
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

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={disabled}
          disabledReason={disabledReason}
          onClick={() =>
            configuration && navigate(evaluationPaths.editConfiguration(configuration.id))
          }
        >
          Edit
        </Button>
        <Button
          disabled={disabled}
          disabledReason={disabledReason}
          onClick={() => configuration && setDeleting(configuration)}
        >
          Delete
        </Button>
        {/* The second click of a double click would undo the first */}
        <DoubleClickGuard>
          <Button
            disabled={disabled}
            disabledReason={disabledReason}
            loading={updateConfiguration.isPending}
            onClick={() => configuration && toggle(configuration)}
          >
            {configuration ? toggleLabel : 'Enable/Disable'}
          </Button>
        </DoubleClickGuard>
        {children}
      </SpaceBetween>
      {deleting && (
        <DeleteResourceModal
          resourceType="evaluation configuration"
          name={deleting.name}
          deletion={deleteConfiguration}
          variables={deleting.id}
          onDismiss={() => setDeleting(null)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}
