// DTOs of apps/api/src/services/lightsail/databases (databases-service, database-snapshots-service).
import type { LightsailLocation, LightsailTag, LightsailTagInput } from '../lightsail-types';

export interface DatabaseEndpoint {
  /** Where a client on this machine connects: 127.0.0.1 when the emulator answers 0.0.0.0. */
  address: string;
  port: number;
  /** The address exactly as the emulator answered it. */
  emulatorAddress: string;
  /** Nothing answers on the port: the emulator listens on another one and doesn't report it. */
  hasUnknownPort: boolean;
}

export interface DatabaseSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** mysql or postgres. */
  engine: string | null;
  engineVersion: string | null;
  blueprintId: string | null;
  bundleId: string | null;
  cpuCount: number | null;
  ramSizeInGb: number | null;
  diskSizeInGb: number | null;
  /** creating, available, stopping, stopped, starting, rebooting ... */
  state: string;
  secondaryAvailabilityZone: string | null;
  masterUsername: string | null;
  masterDatabaseName: string | null;
  /** Null while the database is being created. */
  endpoint: DatabaseEndpoint | null;
  publiclyAccessible: boolean;
  backupRetentionEnabled: boolean;
  preferredBackupWindow: string | null;
  preferredMaintenanceWindow: string | null;
  latestRestorableTime: string | null;
  caCertificateIdentifier: string | null;
  tags: LightsailTag[];
}

export interface DatabaseSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  engine: string | null;
  engineVersion: string | null;
  sizeInGb: number | null;
  state: string;
  fromDatabaseName: string | null;
  fromDatabaseArn: string | null;
  fromBundleId: string | null;
  fromBlueprintId: string | null;
  tags: LightsailTag[];
}

export interface DatabaseEvent {
  createdAt: string | null;
  message: string;
  categories: string[];
}

export interface DatabaseLogEvent {
  createdAt: string | null;
  message: string;
}

export interface DatabaseLogPage {
  events: DatabaseLogEvent[];
  nextForwardToken: string | null;
  nextBackwardToken: string | null;
}

export interface MasterPassword {
  value: string;
  createdAt: string | null;
}

export type PasswordVersion = 'CURRENT' | 'PREVIOUS';

interface CreateDatabaseShared {
  name: string;
  bundleId: string;
  availabilityZone?: string;
  tags: LightsailTagInput[];
}

/** A new database from a blueprint; without masterUserPassword the emulator generates one. */
export interface CreateDatabaseFromBlueprintInput extends CreateDatabaseShared {
  blueprintId: string;
  masterUsername: string;
  masterUserPassword?: string;
  masterDatabaseName: string;
}

/** A copy of a database snapshot, which keeps its engine and credentials. */
export interface CreateDatabaseFromSnapshotInput extends CreateDatabaseShared {
  snapshotName: string;
}

export type CreateDatabaseInput =
  CreateDatabaseFromBlueprintInput | CreateDatabaseFromSnapshotInput;

export interface UpdateDatabaseInput {
  publiclyAccessible?: boolean;
  backupRetentionEnabled?: boolean;
  preferredBackupWindow?: string;
  preferredMaintenanceWindow?: string;
  rotateMasterUserPassword?: true;
  masterUserPassword?: string;
}

/** Either skips the final snapshot or names it. */
export type DeleteDatabaseOptions = { skipFinalSnapshot: true } | { finalSnapshotName: string };
