import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatKmsDateTime } from '../kms-format';
import { type KeyStateAction, useKeyStateChange } from '../kms-queries';
import type { KeySummary } from '../kms-types';
import {
  isKeyActionAvailable,
  KEY_ACTION_FAILURE_HEADERS,
  keyActionSuccessMessage,
} from './key-actions';
import { DisableKeysModal, ScheduleKeyDeletionModal } from './KeyStateModals';

type OpenModal = 'disable' | 'scheduleDeletion' | null;

const ACTION_LABELS: Record<KeyStateAction, string> = {
  enable: 'Enable',
  disable: 'Disable',
  scheduleDeletion: 'Schedule key deletion',
  cancelDeletion: 'Cancel key deletion',
};
const ACTIONS: readonly KeyStateAction[] = [
  'enable',
  'disable',
  'scheduleDeletion',
  'cancelDeletion',
];

interface KeyActionsProps {
  /** The selected customer managed keys; none disables every item. */
  keys: readonly KeySummary[];
}

/**
 * "Key actions" on the customer managed key list and key page. The items were not captured; each
 * is enabled when the emulator allows it for every selected key.
 */
export function KeyActions({ keys }: KeyActionsProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stateChange = useKeyStateChange();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // The keys the open modal acts on, so a refetch that changes the selection keeps the dialog
  const [modalKeyIds, setModalKeyIds] = useState<readonly string[]>([]);

  const items: ButtonDropdownProps.Item[] = ACTIONS.map((action) => ({
    id: action,
    text: ACTION_LABELS[action],
    disabled: !isKeyActionAvailable(action, keys),
  }));

  function run(action: KeyStateAction, keyIds: readonly string[], pendingWindowInDays?: number) {
    stateChange.mutate(
      { action, keyIds, pendingWindowInDays },
      {
        onSuccess: ({ deletionDate }) => {
          notify({
            type: 'success',
            content: keyActionSuccessMessage(action, keyIds, formatKmsDateTime(deletionDate)),
          });
          setOpenModal(null);
        },
        // Close the dialog: its keys may have changed state part way, and the flash would sit
        // behind it
        onError: (error) => {
          setOpenModal(null);
          reportError(error, KEY_ACTION_FAILURE_HEADERS[action]);
        },
      },
    );
  }

  function choose(action: KeyStateAction): void {
    const keyIds = keys.map((key) => key.keyId);
    if (action === 'disable' || action === 'scheduleDeletion') {
      setModalKeyIds(keyIds);
      setOpenModal(action);
      return;
    }
    run(action, keyIds);
  }

  return (
    <>
      <ButtonDropdown
        items={items}
        loading={stateChange.isPending && openModal === null}
        onItemClick={({ detail }) => choose(detail.id as KeyStateAction)}
      >
        Key actions
      </ButtonDropdown>
      {openModal === 'disable' && (
        <DisableKeysModal
          keyIds={modalKeyIds}
          isSubmitting={stateChange.isPending}
          onDismiss={() => setOpenModal(null)}
          onConfirm={() => run('disable', modalKeyIds)}
        />
      )}
      {openModal === 'scheduleDeletion' && (
        <ScheduleKeyDeletionModal
          keyIds={modalKeyIds}
          isSubmitting={stateChange.isPending}
          onDismiss={() => setOpenModal(null)}
          onConfirm={(days) => run('scheduleDeletion', modalKeyIds, days)}
        />
      )}
    </>
  );
}
