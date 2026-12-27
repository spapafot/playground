import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { rdsPaths } from '../../rds-paths';
import type { Snapshot } from '../backups-types';
import { DeleteSnapshotsModal } from './DeleteSnapshotsModal';

type SnapshotActionId = 'restore' | 'copy' | 'upgrade' | 'export' | 'delete';

const ONE_AVAILABLE = 'Choose one available snapshot.';
const ALL_AVAILABLE = 'Choose available snapshots only.';
const INSTANCES_ONLY = 'Only DB instance snapshots can be upgraded.';

function isAvailable(snapshot: Snapshot): boolean {
  return snapshot.status === 'available';
}

/** The console's items that Playground builds; Share and Migrate are left out. */
function snapshotActions(selected: readonly Snapshot[]): ButtonDropdownProps.Item[] {
  const single = selected.length === 1 && selected[0] && isAvailable(selected[0]);
  const deletable = selected.length > 0 && selected.every(isAvailable);
  const oneItem = (
    id: SnapshotActionId,
    text: string,
    refusal?: string,
  ): ButtonDropdownProps.Item => {
    const disabledReason = single ? refusal : ONE_AVAILABLE;
    return { id, text, disabled: disabledReason !== undefined, disabledReason };
  };
  return [
    oneItem('restore', 'Restore snapshot'),
    oneItem('copy', 'Copy snapshot'),
    oneItem(
      'upgrade',
      'Upgrade snapshot',
      selected[0]?.kind === 'cluster' ? INSTANCES_ONLY : undefined,
    ),
    oneItem('export', 'Export to Amazon S3'),
    {
      id: 'delete',
      text: 'Delete snapshot',
      disabled: !deletable,
      disabledReason: deletable ? undefined : ALL_AVAILABLE,
    },
  ];
}

interface SnapshotActionsMenuProps {
  /** The selected snapshots; none disables the menu. */
  selected: readonly Snapshot[];
  /** Called after RDS accepted a delete, for example to leave the deleted snapshot's page. */
  onDeleted?: () => void;
}

/** The "Actions" dropdown of the Snapshots list and the snapshot page. */
export function SnapshotActionsMenu({ selected, onDeleted }: SnapshotActionsMenuProps) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);

  function runAction(actionId: string): void {
    const snapshot = selected[0];
    if (!snapshot) return;
    if (actionId === 'delete') setIsDeleting(true);
    if (actionId === 'restore') navigate(rdsPaths.restoreSnapshot(snapshot.kind, snapshot.id));
    if (actionId === 'copy') navigate(rdsPaths.copySnapshot(snapshot.kind, snapshot.id));
    if (actionId === 'upgrade') navigate(rdsPaths.upgradeSnapshot(snapshot.id));
    if (actionId === 'export') navigate(rdsPaths.exportSnapshot(snapshot.kind, snapshot.id));
  }

  return (
    <>
      <ButtonDropdown
        disabled={selected.length === 0}
        items={snapshotActions(selected)}
        onItemClick={({ detail }) => runAction(detail.id)}
      >
        Actions
      </ButtonDropdown>
      {isDeleting && (
        <DeleteSnapshotsModal
          snapshots={selected}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}
