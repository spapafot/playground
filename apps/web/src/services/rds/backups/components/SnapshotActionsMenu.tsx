import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { rdsPaths } from '../../rds-paths';
import { isSystemSnapshot } from '../backups-format';
import type { Snapshot } from '../backups-types';
import { auroraEngineOf } from '../migration-targets';
import { DeleteSnapshotsModal } from './DeleteSnapshotsModal';

type SnapshotActionId = 'restore' | 'copy' | 'migrate' | 'upgrade' | 'export' | 'delete';

const ONE_AVAILABLE = 'Choose one available snapshot.';
const ALL_AVAILABLE = 'Choose available snapshots only.';
const INSTANCES_ONLY = 'Only DB instance snapshots can be upgraded.';
const NO_MIGRATION =
  'Only DB instance snapshots of MySQL and PostgreSQL can be migrated to Aurora.';
const NO_SYSTEM_UPGRADE = "A system snapshot can't be upgraded. Copy it and upgrade the copy.";
const NO_SYSTEM_DELETE =
  'RDS deletes a system snapshot itself, when its retention period ends or its database is deleted.';

function isAvailable(snapshot: Snapshot): boolean {
  return snapshot.status === 'available';
}

function upgradeRefusal(snapshot: Snapshot | undefined): string | undefined {
  if (snapshot?.kind === 'cluster') return INSTANCES_ONLY;
  return snapshot && isSystemSnapshot(snapshot) ? NO_SYSTEM_UPGRADE : undefined;
}

function migrateRefusal(snapshot: Snapshot | undefined): string | undefined {
  return snapshot && auroraEngineOf(snapshot) === null ? NO_MIGRATION : undefined;
}

function deleteRefusal(selected: readonly Snapshot[]): string | undefined {
  if (selected.some(isSystemSnapshot)) return NO_SYSTEM_DELETE;
  return selected.length > 0 && selected.every(isAvailable) ? undefined : ALL_AVAILABLE;
}

/** The console's items that Playground builds; Share is left out. */
function snapshotActions(selected: readonly Snapshot[]): ButtonDropdownProps.Item[] {
  const single = selected.length === 1 && selected[0] && isAvailable(selected[0]);
  const deleteReason = deleteRefusal(selected);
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
    oneItem('migrate', 'Migrate snapshot', migrateRefusal(selected[0])),
    oneItem('upgrade', 'Upgrade snapshot', upgradeRefusal(selected[0])),
    oneItem('export', 'Export to Amazon S3'),
    {
      id: 'delete',
      text: 'Delete snapshot',
      disabled: deleteReason !== undefined,
      disabledReason: deleteReason,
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
    if (actionId === 'migrate') navigate(rdsPaths.migrateSnapshot(snapshot.id));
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
