import { MISSING_VALUE } from '../ec2-format';
import type { EnabledState, HttpTokensState, SnapshotBlockState } from './settings-types';

export const NO_PREFERENCE = 'No preference';
/** The emulator's only Region, named as the console names Regions. */
export const REGION_NAME = 'US East (N. Virginia)';
/** The console's default key; GetEbsDefaultKmsKeyId is a stub, so it is not read. */
export const DEFAULT_EBS_KEY_ALIAS = 'alias/aws/ebs';

export const ENABLED_LABELS: Readonly<Record<EnabledState, string>> = {
  enabled: 'Enabled',
  disabled: 'Disabled',
};

export const HTTP_TOKENS_LABELS: Readonly<Record<HttpTokensState, string>> = {
  optional: 'V1 and V2 (token optional)',
  required: 'V2 only (token required)',
};

export const SNAPSHOT_BLOCK_LABELS: Readonly<Record<SnapshotBlockState, string>> = {
  unblocked: 'Not blocked',
  'block-new-sharing': 'New public sharing blocked',
  'block-all-sharing': 'All public access blocked',
};

export const SNAPSHOT_BLOCK_DESCRIPTIONS: Readonly<Record<SnapshotBlockState, string>> = {
  unblocked: 'Users can publicly share snapshots in this Region.',
  'block-new-sharing':
    'Snapshots that are already public stay public, but no snapshot can be newly shared publicly in this Region.',
  'block-all-sharing': 'All public sharing of snapshots in this Region is blocked.',
};

export function imageBlockLabel(state: string | null): string {
  return state === 'block-new-sharing' ? 'New public sharing blocked' : 'Not blocked';
}

export function snapshotBlockState(state: string | null): SnapshotBlockState {
  return state === 'block-new-sharing' || state === 'block-all-sharing' ? state : 'unblocked';
}

/** "No preference" for null, else the label of the value. */
export function preferenceLabel<Value extends string>(
  value: Value | null,
  labels: Readonly<Record<Value, string>>,
): string {
  return value === null ? NO_PREFERENCE : (labels[value] ?? value);
}

export function hopLimitLabel(value: number | null): string {
  return value === null ? NO_PREFERENCE : String(value);
}

export function creditLabel(value: string | null): string {
  if (!value) return MISSING_VALUE;
  return value === 'unlimited' ? 'Unlimited' : 'Standard';
}
