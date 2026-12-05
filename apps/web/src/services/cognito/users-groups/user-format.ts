import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { CognitoUser, ImportJobStatus, UserStatus } from './users-groups-types';

/** The email or phone number says more than the UUID user name of an email or phone pool. */
export function userDisplayName(user: CognitoUser): string {
  if (user.userName !== user.sub) return user.userName;
  return user.email ?? user.phoneNumber ?? user.userName;
}

/** The users table's "Confirmation status" values; only "Confirmed" was captured. */
const CONFIRMATION_STATUS_LABELS: Record<UserStatus, string> = {
  CONFIRMED: 'Confirmed',
  UNCONFIRMED: 'Unconfirmed',
  FORCE_CHANGE_PASSWORD: 'Force change password',
  RESET_REQUIRED: 'Reset required',
  UNKNOWN: 'Unknown',
  EXTERNAL_PROVIDER: 'External provider',
  ARCHIVED: 'Archived',
  COMPROMISED: 'Compromised',
};

export function formatConfirmationStatus(status: UserStatus): string {
  return CONFIRMATION_STATUS_LABELS[status] ?? status;
}

/** "Yes" / "No" for a verified flag; "-" when the user has neither the value nor the flag. */
export function formatVerified(value: string | null, verified: boolean | null): string {
  if (value === null && verified === null) return EMPTY_VALUE;
  return verified ? 'Yes' : 'No';
}

export function formatValue(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' ? EMPTY_VALUE : String(value);
}

interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const IMPORT_JOB_STATUSES: Record<ImportJobStatus, StatusDisplay> = {
  Created: { type: 'pending', label: 'Created' },
  Pending: { type: 'pending', label: 'Pending' },
  InProgress: { type: 'in-progress', label: 'In progress' },
  Stopping: { type: 'in-progress', label: 'Stopping' },
  Stopped: { type: 'stopped', label: 'Stopped' },
  Expired: { type: 'stopped', label: 'Expired' },
  Failed: { type: 'error', label: 'Failed' },
  Succeeded: { type: 'success', label: 'Succeeded' },
};

export function importJobStatusDisplay(status: ImportJobStatus): StatusDisplay {
  return IMPORT_JOB_STATUSES[status] ?? { type: 'info', label: status };
}
