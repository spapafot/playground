import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { useRemoveOptions } from '../groups-queries';
import type { OptionGroup } from '../groups-types';
import { ApplyImmediatelyField } from './ApplyImmediatelyField';

interface DeleteOptionModalProps {
  group: OptionGroup;
  /** Preselected options, for example those selected in the Options table. */
  initialOptionNames: readonly string[];
  onDismiss: () => void;
}

/** "Delete option" (built without a capture): ModifyOptionGroup with OptionsToRemove. */
export function DeleteOptionModal({
  group,
  initialOptionNames,
  onDismiss,
}: DeleteOptionModalProps) {
  const { notify } = useNotifications();
  const removeOptions = useRemoveOptions();
  const options = group.options.map(({ name, permanent }) => ({
    value: name,
    label: name,
    disabled: permanent,
    disabledReason: permanent ? "A permanent option can't be removed." : undefined,
  }));
  const [optionNames, setOptionNames] = useState<string[]>(() =>
    options.flatMap(({ value, disabled }) =>
      !disabled && initialOptionNames.includes(value) ? [value] : [],
    ),
  );
  const [applyImmediately, setApplyImmediately] = useState(true);

  function confirmDelete(): void {
    removeOptions.mutate(
      { name: group.name, optionNames, applyImmediately },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully deleted ${optionNames.join(', ')} from ${group.name}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Delete option"
      saveLabel="Delete"
      saveDisabled={optionNames.length === 0}
      saving={removeOptions.isPending}
      error={dialogFailure(removeOptions.error, `Failed to delete options from ${group.name}`)}
      onSave={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Options"
          controlId="delete-option-names"
          description={`The options to delete from ${group.name}.`}
        >
          <Multiselect
            controlId="delete-option-names"
            placeholder="Choose options"
            deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
            options={options}
            selectedOptions={options.filter((option) => optionNames.includes(option.value))}
            onChange={({ detail }) =>
              setOptionNames(detail.selectedOptions.map((option) => option.value ?? ''))
            }
          />
        </FormField>
        <ApplyImmediatelyField value={applyImmediately} onChange={setApplyImmediately} />
      </SpaceBetween>
    </FormModal>
  );
}
