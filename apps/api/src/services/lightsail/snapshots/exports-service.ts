import {
  type ExportSnapshotRecord,
  ExportSnapshotCommand,
  GetExportSnapshotRecordsCommand,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import { type LightsailLocation, toIso, toLocation } from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

/**
 * A snapshot exported to Amazon EC2: the record of the task and what it made (an AMI for an
 * instance snapshot, a volume for a disk snapshot). The emulator keeps these records for good:
 * Lightsail has no API that deletes one.
 */
export interface ExportRecordSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** Started, Succeeded, Failed. */
  state: string;
  /** InstanceSnapshot or DiskSnapshot. */
  sourceType: string | null;
  sourceName: string | null;
  sourceArn: string | null;
  sourceCreatedAt: string | null;
  /** The instance or disk the snapshot was taken of. */
  fromResourceName: string | null;
  /** The snapshot's disk size (disk snapshots), or the instance's system disk size. */
  sizeInGb: number | null;
  fromBundleId: string | null;
  fromBlueprintId: string | null;
  /** The EC2 resource the export made: ami-... or vol-... */
  destinationId: string | null;
  destinationService: string | null;
}

function sourceSizeInGb(record: ExportSnapshotRecord): number | null {
  const source = record.sourceInfo;
  if (source?.diskSnapshotInfo?.sizeInGb !== undefined) return source.diskSnapshotInfo.sizeInGb;
  const disks = source?.instanceSnapshotInfo?.fromDiskInfo ?? [];
  const systemDisk = disks.find((disk) => disk.isSystemDisk) ?? disks[0];
  return systemDisk?.sizeInGb ?? null;
}

export function toExportRecordSummary(
  record: ExportSnapshotRecord,
  region: string,
): ExportRecordSummary {
  const source = record.sourceInfo;
  return {
    name: record.name ?? '',
    arn: record.arn ?? null,
    createdAt: toIso(record.createdAt),
    location: toLocation(record.location, region),
    state: record.state ?? 'unknown',
    sourceType: source?.resourceType ?? null,
    sourceName: source?.name ?? null,
    sourceArn: source?.arn ?? null,
    sourceCreatedAt: toIso(source?.createdAt),
    fromResourceName: source?.fromResourceName ?? null,
    sizeInGb: sourceSizeInGb(record),
    fromBundleId: source?.instanceSnapshotInfo?.fromBundleId ?? null,
    fromBlueprintId: source?.instanceSnapshotInfo?.fromBlueprintId ?? null,
    destinationId: record.destinationInfo?.id ?? null,
    destinationService: record.destinationInfo?.service ?? null,
  };
}

/** Newest first, as a task list reads. */
export async function listExportRecords(context: LightsailContext): Promise<ExportRecordSummary[]> {
  const records = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetExportSnapshotRecordsCommand({ pageToken }));
    return { items: output.exportSnapshotRecords, nextPageToken: output.nextPageToken };
  });
  return records
    .map((record) => toExportRecordSummary(record, context.region))
    .sort((first, second) => (second.createdAt ?? '').localeCompare(first.createdAt ?? ''));
}

/**
 * Starts the export of an instance or disk snapshot. ExportSnapshot answers only its operation,
 * so the record is read back: the newest one of this snapshot (it starts Started and is
 * Succeeded about half a second later), or null when none is listed yet.
 */
export async function exportSnapshot(
  context: LightsailContext,
  snapshotName: string,
): Promise<ExportRecordSummary | null> {
  await context.lightsail().send(new ExportSnapshotCommand({ sourceSnapshotName: snapshotName }));
  const records = await listExportRecords(context);
  return records.find((record) => record.sourceName === snapshotName) ?? null;
}
