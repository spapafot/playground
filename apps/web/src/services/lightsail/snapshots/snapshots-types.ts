// DTOs of apps/api/src/services/lightsail/snapshots. The snapshot lists are the instances,
// storage and databases areas' types.
import type { LightsailLocation } from '../lightsail-types';

/** A snapshot exported to Amazon EC2. The record cannot be deleted (Lightsail has no API). */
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
  sizeInGb: number | null;
  fromBundleId: string | null;
  fromBlueprintId: string | null;
  /** The EC2 resource the export made: ami-... or vol-... */
  destinationId: string | null;
  destinationService: string | null;
}
