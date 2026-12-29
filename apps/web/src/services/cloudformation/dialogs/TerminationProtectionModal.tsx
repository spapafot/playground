import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { formatActivated } from '../cloudformation-format';
import { useSetTerminationProtection, useStack } from '../cloudformation-queries';
import type { StackDialogProps } from './stack-dialog';

const ACTIVATED = 'activated';
const DEACTIVATED = 'deactivated';

export function TerminationProtectionModal({ stack, onDismiss }: StackDialogProps) {
  const { notify } = useNotifications();
  const query = useStack(stack.id);
  const current = freshData(query)?.terminationProtection;
  const setProtection = useSetTerminationProtection(stack.id);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const isActive = chosen ?? current;

  function save(): void {
    if (isActive === undefined) return;
    setProtection.mutate(isActive, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Termination protection of ${stack.name} is ${formatActivated(isActive).toLowerCase()}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit termination protection"
      saving={setProtection.isPending}
      saveLabel="Save"
      saveDisabled={isActive === undefined || isActive === current}
      error={dialogFailure(setProtection.error, 'Failed to change the termination protection')}
      onSave={save}
      onDismiss={() => {
        if (!setProtection.isPending) onDismiss();
      }}
    >
      <SpaceBetween size="m">
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="the stack"
            onRetry={() => void query.refetch()}
          />
        )}
        <FormField
          label="Termination protection"
          description="Prevents the stack from being accidentally deleted. It applies to its nested stacks too."
        >
          <RadioGroup
            value={isActive === undefined ? null : isActive ? ACTIVATED : DEACTIVATED}
            onChange={({ detail }) => setChosen(detail.value === ACTIVATED)}
            items={[
              {
                value: DEACTIVATED,
                label: formatActivated(false),
                disabled: current === undefined,
              },
              { value: ACTIVATED, label: formatActivated(true), disabled: current === undefined },
            ]}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
