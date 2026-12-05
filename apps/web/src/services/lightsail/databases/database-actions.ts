import { useCallback } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { defaultSnapshotName, resourceNameError } from './databases-format';
import { useDatabaseStateAction, type DatabaseStateAction } from './databases-queries';
import type { DeleteDatabaseOptions } from './databases-types';

const STATE_ACTION_TEXT: Record<
  DatabaseStateAction,
  { label: string; progress: string; failure: string }
> = {
  start: { label: 'Start', progress: 'is starting', failure: 'Failed to start' },
  stop: { label: 'Stop', progress: 'is stopping', failure: 'Failed to stop' },
  reboot: { label: 'Reboot', progress: 'is rebooting', failure: 'Failed to reboot' },
};

export function stateActionLabel(action: DatabaseStateAction): string {
  return STATE_ACTION_TEXT[action].label;
}

/** Stop and Reboot need a running database, Start a stopped one, as the emulator enforces. */
export function isStateActionAllowed(action: DatabaseStateAction, state: string): boolean {
  return action === 'start' ? state === 'stopped' : state === 'available';
}

/** The header and card menus show Start for a stopped database and Stop otherwise. */
export function startOrStop(state: string): DatabaseStateAction {
  return state === 'stopped' ? 'start' : 'stop';
}

/** Runs Start, Stop or Reboot with the result as a flash message. */
export function useDatabaseStateActions() {
  const mutation = useDatabaseStateAction();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { mutate } = mutation;

  const run = useCallback(
    (name: string, action: DatabaseStateAction) => {
      const text = STATE_ACTION_TEXT[action];
      mutate(
        { name, action },
        {
          onSuccess: () =>
            notify({ type: 'success', content: `Database ${name} ${text.progress}.` }),
          onError: (error) => reportError(error, `${text.failure} ${name}`),
        },
      );
    },
    [mutate, notify, reportError],
  );

  return { run, isPending: mutation.isPending, pending: mutation.variables };
}

/** The "Create a final snapshot" choice of the delete confirmations. */
export interface FinalSnapshotChoice {
  isEnabled: boolean;
  snapshotName: string;
}

export function initialFinalSnapshot(databaseName: string): FinalSnapshotChoice {
  return { isEnabled: true, snapshotName: defaultSnapshotName(databaseName) };
}

export function finalSnapshotError(choice: FinalSnapshotChoice): string | null {
  return choice.isEnabled ? resourceNameError(choice.snapshotName.trim(), 'snapshot') : null;
}

export function toDeleteOptions(choice: FinalSnapshotChoice): DeleteDatabaseOptions {
  return choice.isEnabled
    ? { finalSnapshotName: choice.snapshotName.trim() }
    : { skipFinalSnapshot: true };
}

export function deletedMessage(databaseName: string, choice: FinalSnapshotChoice): string {
  return choice.isEnabled
    ? `Successfully deleted database ${databaseName}. Its final snapshot is ${choice.snapshotName.trim()}.`
    : `Successfully deleted database ${databaseName}.`;
}
