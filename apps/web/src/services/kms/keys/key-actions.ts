import type { KeyStateAction } from '../kms-queries';
import type { KeySummary } from '../kms-types';

// The states each action starts from, as the emulator allows them (see docs/screens/kms.md)
const ALLOWED_STATES: Record<KeyStateAction, readonly string[]> = {
  enable: ['Disabled'],
  disable: ['Enabled'],
  scheduleDeletion: ['Enabled', 'Disabled', 'PendingImport'],
  cancelDeletion: ['PendingDeletion'],
};

/** An action is available when every selected key is in a state it starts from. */
export function isKeyActionAvailable(
  action: KeyStateAction,
  keys: readonly Pick<KeySummary, 'keyState'>[],
): boolean {
  return keys.length > 0 && keys.every((key) => ALLOWED_STATES[action].includes(key.keyState));
}

function keysLabel(keyIds: readonly string[]): string {
  return keyIds.length === 1 ? (keyIds[0] ?? '') : `${keyIds.length} keys`;
}

/** The flash message after a key action succeeded. */
export function keyActionSuccessMessage(
  action: KeyStateAction,
  keyIds: readonly string[],
  formattedDeletionDate: string,
): string {
  const single = keyIds.length === 1;
  const label = keysLabel(keyIds);
  switch (action) {
    case 'enable':
      return `Enabled ${label}.`;
    case 'disable':
      return `Disabled ${label}.`;
    case 'scheduleDeletion':
      return single
        ? `Key ${label} is scheduled for deletion on ${formattedDeletionDate}.`
        : `${label} are scheduled for deletion on ${formattedDeletionDate}.`;
    case 'cancelDeletion':
      return single
        ? `Canceled the deletion of ${label}. The key is disabled: enable it to use it again.`
        : `Canceled the deletion of ${label}. The keys are disabled: enable them to use them again.`;
  }
}

export const KEY_ACTION_FAILURE_HEADERS: Record<KeyStateAction, string> = {
  enable: 'Failed to enable key',
  disable: 'Failed to disable key',
  scheduleDeletion: 'Failed to schedule key deletion',
  cancelDeletion: 'Failed to cancel key deletion',
};
