import {
  CreateTableCommand,
  DeleteTableCommand,
  DeleteTablePolicyCommand,
  GetTableCommand,
  GetTableEncryptionCommand,
  GetTableMaintenanceConfigurationCommand,
  GetTableMaintenanceJobStatusCommand,
  GetTablePolicyCommand,
  GetTableStorageClassCommand,
  ListTablesCommand,
  PutTableMaintenanceConfigurationCommand,
  PutTablePolicyCommand,
  RenameTableCommand,
  type GetTableMaintenanceConfigurationResponse,
  type GetTableMaintenanceJobStatusResponse,
  type IcebergCompactionStrategy,
} from '@aws-sdk/client-s3tables';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { toEncryption, type Encryption, type EncryptionInput } from '../shared/encryption.js';
import {
  assertPolicyUnchanged,
  collectPages,
  nullWhenMissing,
  toIso,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';
import { toNamespaceName } from './namespaces-service.js';
import {
  getTableTags,
  isNotFoundException,
  setTableTags,
  tableBucketArn,
  toSdkEncryption,
} from './table-buckets-service.js';
import { readTableColumns, type TableColumn } from './table-schema.js';

export interface TableSummary {
  name: string;
  namespace: string;
  arn: string;
  creationDate: string | null;
  lastModified: string | null;
}

/** The last run of one maintenance job, for example "Not_Yet_Run". */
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
  columns: TableColumn[] | null;
  encryption: Encryption;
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
  columns?: TableColumn[];
  encryption?: EncryptionInput;
  tags?: TagMap;
}

export interface CompactionInput {
  isEnabled: boolean;
  targetFileSizeMB: number;
  strategy: IcebergCompactionStrategy;
}

export interface SnapshotInput {
  isEnabled: boolean;
  minSnapshotsToKeep: number;
  maxSnapshotAgeHours: number;
}

async function toSdkId(context: S3AreaContext, { bucketName, namespace, name }: TableId) {
  return { tableBucketARN: await tableBucketArn(context, bucketName), namespace, name };
}

export async function listTables(
  context: S3AreaContext,
  bucketName: string,
): Promise<TableSummary[]> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  const tables = await collectPages(async (continuationToken) => {
    const page = await context
      .s3Tables()
      .send(new ListTablesCommand({ tableBucketARN, continuationToken }));
    return { items: page.tables, nextToken: page.continuationToken };
  });
  return tables.map((table) => ({
    name: table.name ?? '',
    namespace: toNamespaceName(table.namespace),
    arn: table.tableARN ?? '',
    creationDate: toIso(table.createdAt),
    lastModified: toIso(table.modifiedAt),
  }));
}

function toMaintenance({
  configuration,
}: GetTableMaintenanceConfigurationResponse): Pick<TableDetail, 'compaction' | 'snapshots'> {
  const compaction = configuration?.icebergCompaction;
  const compactionSettings = compaction?.settings?.icebergCompaction;
  const snapshots = configuration?.icebergSnapshotManagement;
  const snapshotSettings = snapshots?.settings?.icebergSnapshotManagement;
  return {
    compaction: {
      isEnabled: compaction?.status === 'enabled',
      targetFileSizeMB: compactionSettings?.targetFileSizeMB ?? null,
      strategy: compactionSettings?.strategy ?? null,
    },
    snapshots: {
      isEnabled: snapshots?.status === 'enabled',
      minSnapshotsToKeep: snapshotSettings?.minSnapshotsToKeep ?? null,
      maxSnapshotAgeHours: snapshotSettings?.maxSnapshotAgeHours ?? null,
    },
  };
}

type SdkJobs = NonNullable<GetTableMaintenanceJobStatusResponse['status']>;

function toJob(job: SdkJobs[keyof SdkJobs]): MaintenanceJob | null {
  if (!job?.status) return null;
  return {
    status: job.status,
    lastRun: toIso(job.lastRunTimestamp),
    failureMessage: job.failureMessage ?? null,
  };
}

type SdkTableId = Awaited<ReturnType<typeof toSdkId>>;

function getPolicy(context: S3AreaContext, sdkId: SdkTableId): Promise<string | null> {
  return nullWhenMissing(async () => {
    const response = await context.s3Tables().send(new GetTablePolicyCommand(sdkId));
    return response.resourcePolicy ?? null;
  }, isNotFoundException);
}

export async function getTable(context: S3AreaContext, id: TableId): Promise<TableDetail> {
  const client = context.s3Tables();
  const sdkId = await toSdkId(context, id);
  const table = await client.send(new GetTableCommand(sdkId));
  const arn = table.tableARN ?? '';
  const [encryption, storage, maintenance, jobs, policy, tags, columns] = await Promise.all([
    client.send(new GetTableEncryptionCommand(sdkId)),
    client.send(new GetTableStorageClassCommand(sdkId)),
    client.send(new GetTableMaintenanceConfigurationCommand(sdkId)),
    client.send(new GetTableMaintenanceJobStatusCommand(sdkId)),
    getPolicy(context, sdkId),
    getTableTags(context, arn),
    readTableColumns(context, table.metadataLocation),
  ]);
  return {
    name: table.name ?? id.name,
    namespace: toNamespaceName(table.namespace),
    bucketName: id.bucketName,
    arn,
    creationDate: toIso(table.createdAt),
    lastModified: toIso(table.modifiedAt),
    format: table.format ?? '',
    metadataLocation: table.metadataLocation ?? null,
    warehouseLocation: table.warehouseLocation ?? null,
    columns,
    encryption: toEncryption(
      encryption.encryptionConfiguration?.sseAlgorithm,
      encryption.encryptionConfiguration?.kmsKeyArn,
    ),
    storageClass: storage.storageClassConfiguration?.storageClass ?? null,
    ...toMaintenance(maintenance),
    jobs: {
      compaction: toJob(jobs.status?.icebergCompaction),
      snapshots: toJob(jobs.status?.icebergSnapshotManagement),
      fileRemoval: toJob(jobs.status?.icebergUnreferencedFileRemoval),
    },
    policy,
    tags,
  };
}

export async function createTable(
  context: S3AreaContext,
  bucketName: string,
  { name, namespace, columns = [], encryption, tags }: CreateTableInput,
): Promise<TableDetail> {
  const id = { bucketName, namespace, name };
  const fields = columns.map((column) => ({
    name: column.name,
    type: column.type,
    required: column.isRequired,
  }));
  await context.s3Tables().send(
    new CreateTableCommand({
      ...(await toSdkId(context, id)),
      format: 'ICEBERG',
      metadata: fields.length > 0 ? { iceberg: { schema: { fields } } } : undefined,
      encryptionConfiguration: toSdkEncryption(encryption),
      tags,
    }),
  );
  return getTable(context, id);
}

export async function deleteTable(context: S3AreaContext, id: TableId): Promise<void> {
  await context.s3Tables().send(new DeleteTableCommand(await toSdkId(context, id)));
}

export async function renameTable(
  context: S3AreaContext,
  id: TableId,
  newName: string,
): Promise<void> {
  await context
    .s3Tables()
    .send(new RenameTableCommand({ ...(await toSdkId(context, id)), newName }));
}

/** Refuses a save of one maintenance setting that was changed since the page read it. */
async function assertMaintenanceUnchanged<Setting extends 'compaction' | 'snapshots'>(
  context: S3AreaContext,
  sdkId: SdkTableId,
  setting: Setting,
  loaded: TableDetail[Setting] | undefined,
): Promise<void> {
  if (!loaded) return;
  const response = await context
    .s3Tables()
    .send(new GetTableMaintenanceConfigurationCommand(sdkId));
  const label = setting === 'compaction' ? 'compaction' : 'snapshot management';
  assertLoadedState(
    `The ${label} of the table "${sdkId.name}"`,
    loaded,
    toMaintenance(response)[setting],
  );
}

export async function setTableCompaction(
  context: S3AreaContext,
  id: TableId,
  { isEnabled, targetFileSizeMB, strategy }: CompactionInput,
  loaded?: CompactionSettings,
): Promise<void> {
  const sdkId = await toSdkId(context, id);
  await assertMaintenanceUnchanged(context, sdkId, 'compaction', loaded);
  await context.s3Tables().send(
    new PutTableMaintenanceConfigurationCommand({
      ...sdkId,
      type: 'icebergCompaction',
      value: {
        status: isEnabled ? 'enabled' : 'disabled',
        settings: { icebergCompaction: { targetFileSizeMB, strategy } },
      },
    }),
  );
}

export async function setTableSnapshots(
  context: S3AreaContext,
  id: TableId,
  { isEnabled, minSnapshotsToKeep, maxSnapshotAgeHours }: SnapshotInput,
  loaded?: SnapshotSettings,
): Promise<void> {
  const sdkId = await toSdkId(context, id);
  await assertMaintenanceUnchanged(context, sdkId, 'snapshots', loaded);
  await context.s3Tables().send(
    new PutTableMaintenanceConfigurationCommand({
      ...sdkId,
      type: 'icebergSnapshotManagement',
      value: {
        status: isEnabled ? 'enabled' : 'disabled',
        settings: { icebergSnapshotManagement: { minSnapshotsToKeep, maxSnapshotAgeHours } },
      },
    }),
  );
}

export async function putTablePolicy(
  context: S3AreaContext,
  id: TableId,
  resourcePolicy: string,
  loaded?: string | null,
): Promise<void> {
  const sdkId = await toSdkId(context, id);
  await assertPolicyUnchanged(`The policy of the table "${id.name}"`, loaded, () =>
    getPolicy(context, sdkId),
  );
  await context.s3Tables().send(new PutTablePolicyCommand({ ...sdkId, resourcePolicy }));
}

export async function deleteTablePolicy(context: S3AreaContext, id: TableId): Promise<void> {
  await context.s3Tables().send(new DeleteTablePolicyCommand(await toSdkId(context, id)));
}

/** Tables are tagged by their ARN, which holds an ID instead of the name. */
export async function setTagsOfTable(
  context: S3AreaContext,
  id: TableId,
  change: TagsChange,
): Promise<void> {
  const { tableARN = '' } = await context
    .s3Tables()
    .send(new GetTableCommand(await toSdkId(context, id)));
  await setTableTags(context, tableARN, change);
}
