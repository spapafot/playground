import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type DatabaseActionId, databaseActions } from '../database-actions';
import { useStartCluster, useStartInstance } from '../databases-queries';
import { type DatabaseTarget, targetId } from '../databases-types';
import { DeleteDatabaseModal } from './DeleteDatabaseModal';
import { FailoverClusterModal } from './FailoverClusterModal';
import { PromoteReplicaModal } from './PromoteReplicaModal';
import { RebootInstanceModal } from './RebootInstanceModal';
import { StopDatabaseModal } from './StopDatabaseModal';

type DialogActionId = Extract<
  DatabaseActionId,
  'stop' | 'reboot' | 'delete' | 'promote' | 'failover'
>;

interface OpenDialog {
  id: DialogActionId;
  target: DatabaseTarget;
}

interface DatabaseActionsMenuProps {
  /** Null while nothing is selected: the menu is disabled. */
  target: DatabaseTarget | null;
  /** Called after RDS accepted a delete, for example to leave the deleted database's page. */
  onDeleted?: () => void;
}

/** The "Actions" dropdown of the list and the detail pages, with the dialogs it opens. */
export function DatabaseActionsMenu({ target, onDeleted }: DatabaseActionsMenuProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const startInstance = useStartInstance();
  const startCluster = useStartCluster();
  // The dialog keeps its own target: the refreshed list can drop the selection before it is done
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const actions = target ? databaseActions(target) : [];

  function start(database: DatabaseTarget): void {
    const id = targetId(database);
    const callbacks = {
      onSuccess: () => notify({ type: 'success', content: `Starting ${id}.` }),
      onError: (error: ApiError) => reportError(error, `Failed to start ${id}`),
    };
    if (database.kind === 'cluster') startCluster.mutate(id, callbacks);
    else startInstance.mutate(id, callbacks);
  }

  function runAction(actionId: string): void {
    const action = actions.find((candidate) => candidate.id === actionId);
    if (!target || !action || action.disabled) return;
    if (action.href) {
      navigate(action.href);
    } else if (action.id === 'start') {
      start(target);
    } else {
      setOpenDialog({ id: action.id as DialogActionId, target });
    }
  }

  function closeDialog(): void {
    setOpenDialog(null);
  }

  return (
    <>
      <ButtonDropdown
        disabled={!target}
        items={actions.map(({ id, text, disabled }) => ({ id, text, disabled }))}
        onItemClick={({ detail }) => runAction(detail.id)}
      >
        Actions
      </ButtonDropdown>
      {openDialog?.id === 'stop' && (
        <StopDatabaseModal target={openDialog.target} onDismiss={closeDialog} />
      )}
      {openDialog?.id === 'reboot' && openDialog.target.kind === 'instance' && (
        <RebootInstanceModal instance={openDialog.target.instance} onDismiss={closeDialog} />
      )}
      {openDialog?.id === 'promote' && openDialog.target.kind === 'instance' && (
        <PromoteReplicaModal instance={openDialog.target.instance} onDismiss={closeDialog} />
      )}
      {openDialog?.id === 'failover' && openDialog.target.kind === 'cluster' && (
        <FailoverClusterModal cluster={openDialog.target.cluster} onDismiss={closeDialog} />
      )}
      {openDialog?.id === 'delete' && (
        <DeleteDatabaseModal
          target={openDialog.target}
          onDismiss={closeDialog}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}
