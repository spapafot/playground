import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useAddUserToGroup } from '../users-groups-queries';

export interface PickerOption {
  value: string;
  label: string;
  description?: string;
}

interface AddUserToGroupModalProps {
  poolId: string;
  /** "group": the user is fixed and a group is picked; "user": the other way round. */
  pick: 'group' | 'user';
  /** The fixed side: the user name or the group name. */
  fixedName: string;
  /** The display name of the fixed side, for the messages. */
  fixedLabel: string;
  options: readonly PickerOption[];
  optionsLoading: boolean;
  onDismiss: () => void;
}

/**
 * "Add user to group" on the user page (pick a group) and on the group page (pick a user).
 * Built without a capture. Mount it while it is open.
 */
export function AddUserToGroupModal({
  poolId,
  pick,
  fixedName,
  fixedLabel,
  options,
  optionsLoading,
  onDismiss,
}: AddUserToGroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addUser = useAddUserToGroup(poolId);
  const [selected, setSelected] = useState<SelectProps.Option | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fieldLabel = pick === 'group' ? 'Group' : 'User';

  function add(): void {
    setHasSubmitted(true);
    const pickedName = selected?.value;
    if (!pickedName) return;
    const pickedLabel = selected.label ?? pickedName;
    const membership =
      pick === 'group'
        ? { groupName: pickedName, userName: fixedName }
        : { groupName: fixedName, userName: pickedName };
    const [userLabel, groupLabel] =
      pick === 'group' ? [fixedLabel, pickedLabel] : [pickedLabel, fixedLabel];
    addUser.mutate(membership, {
      onSuccess: () => {
        notify({ type: 'success', content: `User ${userLabel} added to group ${groupLabel}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to add user ${userLabel} to the group`),
    });
  }

  return (
    <Modal
      visible
      header="Add user to group"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={addUser.isPending} onClick={add}>
              Add
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label={fieldLabel}
        errorText={hasSubmitted && !selected ? `Choose a ${fieldLabel.toLowerCase()}.` : undefined}
      >
        <Select
          selectedOption={selected}
          options={options}
          ariaLabel={fieldLabel}
          placeholder={`Choose a ${fieldLabel.toLowerCase()}`}
          filteringType="auto"
          statusType={optionsLoading ? 'loading' : 'finished'}
          loadingText={pick === 'group' ? 'Loading groups' : 'Loading users'}
          empty={pick === 'group' ? 'No other groups' : 'No other users'}
          onChange={({ detail }) => setSelected(detail.selectedOption)}
        />
      </FormField>
    </Modal>
  );
}
