import { EMPTY_VALUE } from '../../../config';
import type { DatabaseSnapshotSummary } from '../databases/databases-types';
import type { InstanceSnapshotSummary } from '../instances/instances-types';
import { lightsailPaths } from '../lightsail-paths';
import type { LightsailLocation, LightsailTag } from '../lightsail-types';
import type { DiskSnapshotSummary } from '../storage/storage-types';

export type SnapshotKind = 'instance' | 'disk' | 'database';

/** One snapshot of any kind, as the Snapshots page lists it. */
export interface SnapshotRow {
  kind: SnapshotKind;
  name: string;
  state: string;
  sizeInGb: number | null;
  createdAt: string | null;
  /** The instance, disk or database it was taken of. */
  sourceName: string;
  /** Where the source's page is, when it still exists under that name. */
  sourceHref: string | null;
  location: LightsailLocation;
  tags: LightsailTag[];
}

interface SnapshotKindInfo {
  title: string;
  /** "instance snapshot", for the filter and the texts. */
  typeText: string;
  createText: string;
  createHref: (snapshotName: string) => string;
  /** The state a snapshot has once it can be used. */
  readyState: string;
  /** Lightsail exports instance and disk snapshots to Amazon EC2, not database snapshots. */
  canExport: boolean;
}

export const SNAPSHOT_KINDS: Record<SnapshotKind, SnapshotKindInfo> = {
  instance: {
    title: 'Instance snapshots',
    typeText: 'instance snapshot',
    createText: 'Create new instance',
    createHref: lightsailPaths.createInstanceFrom,
    readyState: 'available',
    canExport: true,
  },
  disk: {
    title: 'Disk snapshots',
    typeText: 'disk snapshot',
    createText: 'Create new disk',
    createHref: lightsailPaths.createDiskFrom,
    readyState: 'completed',
    canExport: true,
  },
  database: {
    title: 'Database snapshots',
    typeText: 'database snapshot',
    createText: 'Create new database',
    createHref: lightsailPaths.createDatabaseFrom,
    readyState: 'available',
    canExport: false,
  },
};

export const SNAPSHOT_KIND_ORDER: readonly SnapshotKind[] = ['instance', 'disk', 'database'];

export function isSnapshotReady(row: SnapshotRow): boolean {
  return row.state === SNAPSHOT_KINDS[row.kind].readyState;
}

export function fromInstanceSnapshot(snapshot: InstanceSnapshotSummary): SnapshotRow {
  const source = snapshot.fromInstanceName;
  return {
    kind: 'instance',
    name: snapshot.name,
    state: snapshot.state,
    sizeInGb: snapshot.sizeInGb,
    createdAt: snapshot.createdAt,
    sourceName: source ?? EMPTY_VALUE,
    sourceHref: source ? lightsailPaths.instance(source) : null,
    location: snapshot.location,
    tags: snapshot.tags,
  };
}

/** A disk snapshot of an instance's system disk has no source disk, only the instance. */
export function fromDiskSnapshot(snapshot: DiskSnapshotSummary): SnapshotRow {
  const sourceHref = snapshot.fromDiskName
    ? lightsailPaths.disk(snapshot.fromDiskName)
    : snapshot.fromInstanceName
      ? lightsailPaths.instance(snapshot.fromInstanceName)
      : null;
  return {
    kind: 'disk',
    name: snapshot.name,
    state: snapshot.state,
    sizeInGb: snapshot.sizeInGb,
    createdAt: snapshot.createdAt,
    sourceName: snapshot.fromDiskName ?? snapshot.fromInstanceName ?? EMPTY_VALUE,
    sourceHref,
    location: snapshot.location,
    tags: snapshot.tags,
  };
}

export function fromDatabaseSnapshot(snapshot: DatabaseSnapshotSummary): SnapshotRow {
  const source = snapshot.fromDatabaseName;
  return {
    kind: 'database',
    name: snapshot.name,
    state: snapshot.state,
    sizeInGb: snapshot.sizeInGb,
    createdAt: snapshot.createdAt,
    sourceName: source ?? EMPTY_VALUE,
    sourceHref: source ? lightsailPaths.database(source) : null,
    location: snapshot.location,
    tags: snapshot.tags,
  };
}

export interface SnapshotGroup {
  sourceName: string;
  sourceHref: string | null;
  snapshots: SnapshotRow[];
}

/** Snapshots grouped by the resource they were taken of; groups and snapshots newest first. */
export function groupBySource(rows: readonly SnapshotRow[]): SnapshotGroup[] {
  const groups = new Map<string, SnapshotGroup>();
  const newestFirst = [...rows].sort((first, second) =>
    (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
  );
  for (const row of newestFirst) {
    const group = groups.get(row.sourceName);
    if (group) {
      group.snapshots.push(row);
    } else {
      groups.set(row.sourceName, {
        sourceName: row.sourceName,
        sourceHref: row.sourceHref,
        snapshots: [row],
      });
    }
  }
  return [...groups.values()];
}

/** "40 GB", or "-" when the emulator gives no size. */
export function formatSnapshotSize(sizeInGb: number | null): string {
  return sizeInGb === null ? EMPTY_VALUE : `${sizeInGb.toLocaleString('en-US')} GB`;
}

/** "Instance snapshot", "Disk snapshot" for an export record's source type. */
export function formatSourceType(sourceType: string | null): string {
  if (sourceType === 'InstanceSnapshot') return 'Instance snapshot';
  if (sourceType === 'DiskSnapshot') return 'Disk snapshot';
  return sourceType ?? EMPTY_VALUE;
}

/** The filter's count text: "1 match", "2 matches". */
export function matchCountText(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}
