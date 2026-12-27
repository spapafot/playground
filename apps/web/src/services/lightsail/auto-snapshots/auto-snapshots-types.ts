// DTOs of apps/api/src/services/lightsail/auto-snapshots.

/** The API collections whose resources can have automatic snapshots. */
export type AutoSnapshotCollection = 'instances' | 'disks';

/** AWS offers them for Linux and Unix instances only. */
export const NO_WINDOWS_AUTO_SNAPSHOTS =
  'Automatic snapshots are not available for Windows instances.';

export interface LightsailAddOn {
  name: string;
  /** Enabled or Disabled. A disabled add-on keeps its time. */
  status: string | null;
  snapshotTimeOfDay: string | null;
  nextSnapshotTimeOfDay: string | null;
}

export interface AutoSnapshot {
  /** YYYY-MM-DD, which also names the snapshot. */
  date: string;
  createdAt: string | null;
  status: string | null;
  fromAttachedDisks: { path: string | null; sizeInGb: number | null }[];
}

/** An instance or a disk, by the collection that its API path begins with. */
export interface AutoSnapshotSource {
  collection: AutoSnapshotCollection;
  name: string;
}

export interface AutoSnapshotSetting {
  enabled: boolean;
  snapshotTimeOfDay?: string;
  /** What the page showed, so that a change made elsewhere is not undone. */
  loaded: { enabled: boolean; snapshotTimeOfDay: string | null };
}
