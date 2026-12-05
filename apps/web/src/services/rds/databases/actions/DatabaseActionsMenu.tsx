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
  const [openDialog, setOpenDialog] = useState<DialogActionId | null>(null);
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
      setOpenDialog(action.id as DialogActionId);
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
      {target && openDialog === 'stop' && (
        <StopDatabaseModal target={target} onDismiss={closeDialog} />
      )}
      {target?.kind === 'instance' && openDialog === 'reboot' && (
        <RebootInstanceModal instance={target.instance} onDismiss={closeDialog} />
      )}
      {target?.kind === 'instance' && openDialog === 'promote' && (
        <PromoteReplicaModal instance={target.instance} onDismiss={closeDialog} />
      )}
      {target?.kind === 'cluster' && openDialog === 'failover' && (
        <FailoverClusterModal cluster={target.cluster} onDismiss={closeDialog} />
      )}
      {target && openDialog === 'delete' && (
        <DeleteDatabaseModal target={target} onDismiss={closeDialog} onDeleted={onDeleted} />
      )}
    </>
  );
}
