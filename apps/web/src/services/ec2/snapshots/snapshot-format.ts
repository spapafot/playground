import { bytesToGiB, formatGiB, formatStateLabel, MISSING_VALUE } from '../ec2-format';
import type { SnapshotLock, SnapshotSummary } from './snapshots-types';

/** The console's limit for snapshot descriptions. */
export const MAX_SNAPSHOT_DESCRIPTION_LENGTH = 255;

/** The console's Progress column: "Available (100%)" once completed, else "Pending (40%)". */
export function snapshotProgress(snapshot: SnapshotSummary): string {
  const progress = snapshot.progress ?? MISSING_VALUE;
  if (snapshot.state === 'completed') return `Available (${progress})`;
  if (!snapshot.state) return progress;
  return `${formatStateLabel(snapshot.state)} (${progress})`;
}

export function fullSnapshotSize(snapshot: SnapshotSummary): string {
  return snapshot.fullSnapshotSizeBytes === null
    ? MISSING_VALUE
    : formatGiB(bytesToGiB(snapshot.fullSnapshotSizeBytes));
}

export function storageTierLabel(storageTier: string | null): string {
  return storageTier ? formatStateLabel(storageTier) : MISSING_VALUE;
}

/** "archival-in-progress" as "Archival in progress". */
export function tieringStatusLabel(status: string | null | undefined): string {
  return status ? formatStateLabel(status.replaceAll('-', ' ')) : MISSING_VALUE;
}

const LOCK_STATE_LABELS: Readonly<Record<string, string>> = {
  governance: 'Locked in governance mode',
  compliance: 'Locked in compliance mode',
  'compliance-cooloff': 'Locked in compliance mode, in the cooling-off period',
  expired: 'Expired',
};

export function lockStateLabel(lock: SnapshotLock | null | undefined): string {
  if (!lock?.state) return 'Not locked';
  return LOCK_STATE_LABELS[lock.state] ?? formatStateLabel(lock.state);
}

/** A compliance lock is final once its cooling-off period ends; a governance lock never is. */
export function canUnlock(lock: SnapshotLock | null | undefined): boolean {
  return lock?.state === 'governance' || lock?.state === 'compliance-cooloff';
}
