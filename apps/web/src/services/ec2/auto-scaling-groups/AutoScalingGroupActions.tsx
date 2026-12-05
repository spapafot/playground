import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';

import { DeleteAutoScalingGroupModal, EditGroupSizeModal } from './AutoScalingGroupModals';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

type OpenModal = 'edit' | 'delete' | null;

/** The list's Actions menu: Edit (the group size) and Delete, for the selected group. */
export function AutoScalingGroupActions({ group }: { group: AutoScalingGroupSummary | undefined }) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  return (
    <>
      <ButtonDropdown
        items={[
          { id: 'edit', text: 'Edit', disabled: !group },
          { id: 'delete', text: 'Delete', disabled: !group },
        ]}
        onItemClick={({ detail }) => setOpenModal(detail.id === 'edit' ? 'edit' : 'delete')}
      >
        Actions
      </ButtonDropdown>
      {openModal === 'edit' && group && (
        <EditGroupSizeModal group={group} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && group && (
        <DeleteAutoScalingGroupModal group={group} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
