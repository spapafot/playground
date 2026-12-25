import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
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
    });
  }

  return (
    <FormModal
      header="Add user to group"
      saveLabel="Add"
      saving={addUser.isPending}
      error={dialogFailure(addUser.error, 'Failed to add the user to the group')}
      onSave={add}
      onDismiss={onDismiss}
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
    </FormModal>
  );
}
