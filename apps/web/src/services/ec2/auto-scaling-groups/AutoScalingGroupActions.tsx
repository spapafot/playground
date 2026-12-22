import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';

import { DeleteAutoScalingGroupModal, EditGroupSizeModal } from './AutoScalingGroupModals';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

/** The list's Actions menu: Edit (the group size) and Delete, for the selected group. */
export function AutoScalingGroupActions({ group }: { group: AutoScalingGroupSummary | undefined }) {
  const [isEditing, setIsEditing] = useState(false);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deleting, setDeleting] = useState<AutoScalingGroupSummary | null>(null);

  return (
    <>
      <ButtonDropdown
        items={[
          { id: 'edit', text: 'Edit', disabled: !group },
          { id: 'delete', text: 'Delete', disabled: !group },
        ]}
        onItemClick={({ detail }) => {
          if (detail.id === 'edit') setIsEditing(true);
          else setDeleting(group ?? null);
        }}
      >
        Actions
      </ButtonDropdown>
      {isEditing && group && (
        <EditGroupSizeModal group={group} onDismiss={() => setIsEditing(false)} />
      )}
      {deleting && (
        <DeleteAutoScalingGroupModal group={deleting} onDismiss={() => setDeleting(null)} />
      )}
    </>
  );
}
