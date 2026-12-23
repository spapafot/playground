import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';

import { DeleteAutoScalingGroupModal, EditGroupSizeModal } from './AutoScalingGroupModals';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { AttachInstancesModal } from './InstanceActionModals';
import { StartInstanceRefreshModal } from './StartInstanceRefreshModal';

const DIALOGS = {
  edit: EditGroupSizeModal,
  attach: AttachInstancesModal,
  refresh: StartInstanceRefreshModal,
  delete: DeleteAutoScalingGroupModal,
};

/** The list's Actions menu for the selected group. */
export function AutoScalingGroupActions({ group }: { group: AutoScalingGroupSummary | undefined }) {
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [dialog, setDialog] = useState<{
    type: keyof typeof DIALOGS;
    group: AutoScalingGroupSummary;
  } | null>(null);
  const Dialog = dialog && DIALOGS[dialog.type];

  return (
    <>
      <ButtonDropdown
        items={[
          { id: 'edit', text: 'Edit', disabled: !group },
          { id: 'attach', text: 'Attach instances', disabled: !group },
          { id: 'refresh', text: 'Start instance refresh', disabled: !group },
          { id: 'delete', text: 'Delete', disabled: !group },
        ]}
        onItemClick={({ detail }) => {
          if (group) setDialog({ type: detail.id as keyof typeof DIALOGS, group });
        }}
      >
        Actions
      </ButtonDropdown>
      {Dialog && <Dialog group={dialog.group} onDismiss={() => setDialog(null)} />}
    </>
  );
}
