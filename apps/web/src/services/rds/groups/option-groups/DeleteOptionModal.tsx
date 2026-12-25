import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useRemoveOptions } from '../groups-queries';
import type { OptionGroup } from '../groups-types';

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
  const reportError = useReportError();
  const removeOptions = useRemoveOptions();
  const [optionNames, setOptionNames] = useState<string[]>([...initialOptionNames]);
  const [applyImmediately, setApplyImmediately] = useState(true);
  const options = group.options.map((option) => ({ value: option.name, label: option.name }));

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
        onError: (error) => reportError(error, `Failed to delete options from ${group.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Delete option"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={optionNames.length === 0}
              loading={removeOptions.isPending}
              onClick={confirmDelete}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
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
        <FormField
          label="Apply immediately"
          description="Apply the change now, or during the next maintenance window of the DB instances that use the group."
        >
          <RadioGroup
            value={applyImmediately ? 'yes' : 'no'}
            onChange={({ detail }) => setApplyImmediately(detail.value === 'yes')}
            items={[
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
