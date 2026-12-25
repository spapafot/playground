import type { TagMap } from '../s3-types';
import type { EncryptionChoice } from '../shared/EncryptionFields';
import type { StoredEncryption } from '../shared/EncryptionSection';

export interface TableBucketSummary {
  name: string;
  arn: string;
  region: string;
  creationDate: string | null;
  /** A bucket AWS makes for its own use, such as aws-s3 for S3 Metadata. */
  isAwsManaged: boolean;
}

export interface FileRemovalSettings {
  isEnabled: boolean;
  unreferencedDays: number | null;
  nonCurrentDays: number | null;
}

export interface TableBucketDetail extends TableBucketSummary {
  encryption: StoredEncryption;
  storageClass: string;
  fileRemoval: FileRemovalSettings;
  policy: string | null;
  tags: TagMap;
}

export type TableStorageClass = 'STANDARD' | 'INTELLIGENT_TIERING';

export interface CreateTableBucketInput {
  name: string;
  encryption: EncryptionChoice;
  storageClass: TableStorageClass;
  tags?: TagMap;
}

export interface FileRemovalInput {
  isEnabled: boolean;
  unreferencedDays: number;
  nonCurrentDays: number;
}

export interface NamespaceSummary {
  name: string;
  creationDate: string | null;
}

export interface TableSummary {
  name: string;
  namespace: string;
  arn: string;
  creationDate: string | null;
  lastModified: string | null;
}

export interface TableColumn {
  name: string;
  type: string;
  isRequired: boolean;
}

export interface MaintenanceJob {
  status: string;
  lastRun: string | null;
  failureMessage: string | null;
}

export interface CompactionSettings {
  isEnabled: boolean;
  targetFileSizeMB: number | null;
  strategy: string | null;
}

export interface SnapshotSettings {
  isEnabled: boolean;
  minSnapshotsToKeep: number | null;
  maxSnapshotAgeHours: number | null;
}

export interface TableDetail extends TableSummary {
  bucketName: string;
  format: string;
  metadataLocation: string | null;
  warehouseLocation: string | null;
  /** Null for a table that has no schema yet. */
  columns: TableColumn[] | null;
  encryption: StoredEncryption;
  storageClass: string | null;
  compaction: CompactionSettings;
  snapshots: SnapshotSettings;
  jobs: {
    compaction: MaintenanceJob | null;
    snapshots: MaintenanceJob | null;
    fileRemoval: MaintenanceJob | null;
  };
  policy: string | null;
  tags: TagMap;
}

export interface TableId {
  bucketName: string;
  namespace: string;
  name: string;
}

export interface CreateTableInput {
  name: string;
  namespace: string;
  columns: TableColumn[];
  /** Left out to take the table bucket's encryption. */
  encryption?: EncryptionChoice;
  tags?: TagMap;
}

export interface CompactionInput {
  isEnabled: boolean;
  targetFileSizeMB: number;
  strategy: string;
}

export interface SnapshotInput {
  isEnabled: boolean;
  minSnapshotsToKeep: number;
  maxSnapshotAgeHours: number;
}

export interface ReplicationDestination {
  bucketArn: string;
  publishMetrics: boolean;
}

export interface ReplicationInput {
  roleArn: string;
  destinations: ReplicationDestination[];
}

export interface ReplicationConfiguration extends ReplicationInput {
  versionToken: string;
}

/** Loaded is the configuration as the page last read it, null when the page adds one. */
export interface ReplicationChange extends ReplicationInput {
  loaded: ReplicationConfiguration | null;
}

export interface ReplicationDestinationStatus {
  bucketArn: string;
  tableArn: string | null;
  /** pending, completed or failed. */
  status: string;
  lastReplicated: string | null;
  failureMessage: string | null;
}

export interface TableReplication {
  /** The table's own configuration; the bucket's one also applies when this is null. */
  configuration: ReplicationConfiguration | null;
  destinations: ReplicationDestinationStatus[];
}
