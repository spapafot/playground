import {
  type DBClusterEndpoint,
  type DBClusterSnapshot,
  type DBRecommendation,
  type DBSnapshot,
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  DescribeDBLogFilesCommand,
  DescribePendingMaintenanceActionsCommand,
  DownloadDBLogFilePortionCommand,
  type Event,
  FailoverDBClusterCommand,
  type PendingMaintenanceAction,
  PromoteReadReplicaCommand,
  RebootDBInstanceCommand,
  type SourceType,
  StartDBClusterCommand,
  StartDBInstanceCommand,
  StopDBClusterCommand,
  StopDBInstanceCommand,
  paginateDescribeDBClusterEndpoints,
  paginateDescribeDBClusterSnapshots,
  paginateDescribeDBRecommendations,
  paginateDescribeDBSnapshots,
  paginateDescribeEvents,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toEndpointDto } from '../shared/endpoint.js';
import { toIsoString } from '../shared/rds-dtos.js';

// The emulator's maximum page size
const MAX_RECORDS = 100;
// AWS keeps events for 14 days; the console's "Recent events" covers that window
const EVENT_WINDOW_MINUTES = 14 * 24 * 60;
// A log file is read portion by portion; this stops a marker that never advances
const MAX_LOG_PORTIONS = 1000;

export interface RdsEventDto {
  date: string | null;
  message: string;
  categories: string[];
  sourceId: string | null;
  sourceType: string | null;
}

export interface LogFileDto {
  name: string;
  lastWritten: string | null;
  /** Bytes. */
  size: number | null;
}

/** An instance or cluster snapshot as the details' Snapshots table lists it. */
export interface DatabaseSnapshotDto {
  id: string;
  arn: string;
  status: string;
  type: string | null;
  createTime: string | null;
  engine: string | null;
}

export interface PendingMaintenanceActionDto {
  action: string;
  description: string | null;
  optInStatus: string | null;
  autoAppliedAfterDate: string | null;
  forcedApplyDate: string | null;
  currentApplyDate: string | null;
}

export interface RecommendationDto {
  id: string;
  typeId: string | null;
  severity: string | null;
  status: string | null;
  category: string | null;
  detection: string | null;
  recommendation: string | null;
}

export interface ClusterEndpointDto {
  /** Null for the cluster's own WRITER and READER endpoints, which have no identifier. */
  id: string | null;
  /** WRITER, READER or CUSTOM. */
  type: string;
  customType: string | null;
  status: string | null;
  address: string;
  port: number | null;
}

export interface DeleteOptions {
  /** A final snapshot is taken under this name; without one the snapshot is skipped. */
  finalSnapshotId?: string;
  deleteAutomatedBackups: boolean;
}

export function toEventDto(event: Event): RdsEventDto {
  return {
    date: toIsoString(event.Date),
    message: event.Message ?? '',
    categories: event.EventCategories ?? [],
    sourceId: event.SourceIdentifier ?? null,
    sourceType: event.SourceType ?? null,
  };
}

export function toInstanceSnapshotDto(snapshot: DBSnapshot): DatabaseSnapshotDto {
  return {
    id: snapshot.DBSnapshotIdentifier ?? '',
    arn: snapshot.DBSnapshotArn ?? '',
    status: snapshot.Status ?? 'unknown',
    type: snapshot.SnapshotType ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
    engine: snapshot.Engine ?? null,
  };
}

export function toClusterSnapshotDto(snapshot: DBClusterSnapshot): DatabaseSnapshotDto {
  return {
    id: snapshot.DBClusterSnapshotIdentifier ?? '',
    arn: snapshot.DBClusterSnapshotArn ?? '',
    status: snapshot.Status ?? 'unknown',
    type: snapshot.SnapshotType ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
    engine: snapshot.Engine ?? null,
  };
}

export function toPendingMaintenanceActionDto(
  action: PendingMaintenanceAction,
): PendingMaintenanceActionDto {
  return {
    action: action.Action ?? '',
    description: action.Description ?? null,
    optInStatus: action.OptInStatus ?? null,
    autoAppliedAfterDate: toIsoString(action.AutoAppliedAfterDate),
    forcedApplyDate: toIsoString(action.ForcedApplyDate),
    currentApplyDate: toIsoString(action.CurrentApplyDate),
  };
}

export function toRecommendationDto(recommendation: DBRecommendation): RecommendationDto {
  return {
    id: recommendation.RecommendationId ?? '',
    typeId: recommendation.TypeId ?? null,
    severity: recommendation.Severity ?? null,
    status: recommendation.Status ?? null,
    category: recommendation.Category ?? null,
    detection: recommendation.Detection ?? null,
    recommendation: recommendation.Recommendation ?? null,
  };
}

export function toClusterEndpointDto(
  endpoint: DBClusterEndpoint,
  clusterPort: number | null,
  emulatorHost: string,
): ClusterEndpointDto {
  // A reader endpoint carries its own port in the address (since release 1.0.1111)
  const dialable = toEndpointDto(endpoint.Endpoint, clusterPort ?? undefined, emulatorHost);
  return {
    id: endpoint.DBClusterEndpointIdentifier ?? null,
    type: endpoint.EndpointType ?? '',
    customType: endpoint.CustomEndpointType ?? null,
    status: endpoint.Status ?? null,
    address: dialable?.address ?? '',
    port: dialable?.port ?? clusterPort,
  };
}

/** An RDS fault the global handler maps like the emulator's own, for checks made up front. */
function rdsFault(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

async function describeInstance(context: RdsContext, id: string) {
  const result = await context
    .rds()
    .send(new DescribeDBInstancesCommand({ DBInstanceIdentifier: id }));
  const instance = result.DBInstances?.[0];
  if (!instance) throw rdsFault('DBInstanceNotFoundFault', 404, `DBInstance ${id} not found.`);
  return instance;
}

async function describeCluster(context: RdsContext, id: string) {
  const result = await context
    .rds()
    .send(new DescribeDBClustersCommand({ DBClusterIdentifier: id }));
  const cluster = result.DBClusters?.[0];
  if (!cluster) throw rdsFault('DBClusterNotFoundFault', 404, `DBCluster ${id} not found.`);
  return cluster;
}

export async function stopDbInstance(
  context: RdsContext,
  id: string,
  snapshotId?: string,
): Promise<void> {
  await context
    .rds()
    .send(
      new StopDBInstanceCommand({ DBInstanceIdentifier: id, DBSnapshotIdentifier: snapshotId }),
    );
}

export async function startDbInstance(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new StartDBInstanceCommand({ DBInstanceIdentifier: id }));
}

export async function rebootDbInstance(
  context: RdsContext,
  id: string,
  forceFailover?: boolean,
): Promise<void> {
  await context
    .rds()
    .send(new RebootDBInstanceCommand({ DBInstanceIdentifier: id, ForceFailover: forceFailover }));
}

export async function promoteReadReplica(
  context: RdsContext,
  id: string,
  backupRetentionPeriod?: number,
): Promise<void> {
  await context.rds().send(
    new PromoteReadReplicaCommand({
      DBInstanceIdentifier: id,
      BackupRetentionPeriod: backupRetentionPeriod,
    }),
  );
}

/** RDS needs either a final snapshot name or SkipFinalSnapshot, never both. */
function finalSnapshotParameters(options: DeleteOptions) {
  return options.finalSnapshotId
    ? { FinalDBSnapshotIdentifier: options.finalSnapshotId }
    : { SkipFinalSnapshot: true };
}

export async function deleteDbInstance(
  context: RdsContext,
  id: string,
  options: DeleteOptions,
): Promise<void> {
  await context.rds().send(
    new DeleteDBInstanceCommand({
      DBInstanceIdentifier: id,
      ...finalSnapshotParameters(options),
      DeleteAutomatedBackups: options.deleteAutomatedBackups,
    }),
  );
}

async function clusterSnapshotExists(context: RdsContext, snapshotId: string): Promise<boolean> {
  const pages = paginateDescribeDBClusterSnapshots(
    { client: context.rds() },
    { SnapshotType: 'manual', MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    if (page.DBClusterSnapshots?.some((s) => s.DBClusterSnapshotIdentifier === snapshotId)) {
      return true;
    }
  }
  return false;
}

/**
 * Deletes the cluster with its DB instances, as the console does. RDS refuses to delete a
 * cluster that still has instances that are not being deleted, so the members go first. Every
 * reason the cluster delete could fail afterwards is checked before a member is touched, so a
 * refused delete never leaves the cluster without its instances.
 */
export async function deleteDbCluster(
  context: RdsContext,
  id: string,
  options: DeleteOptions,
): Promise<void> {
  const cluster = await describeCluster(context, id);
  if (cluster.DeletionProtection) {
    throw rdsFault(
      'InvalidParameterCombination',
      400,
      'Cannot delete protected Cluster, please disable deletion protection and try again.',
    );
  }
  if (options.finalSnapshotId && (await clusterSnapshotExists(context, options.finalSnapshotId))) {
    throw rdsFault(
      'DBClusterSnapshotAlreadyExistsFault',
      400,
      `DB cluster snapshot ${options.finalSnapshotId} already exists.`,
    );
  }
  const members = await context.rds().send(
    new DescribeDBInstancesCommand({
      Filters: [{ Name: 'db-cluster-id', Values: [id] }],
      MaxRecords: MAX_RECORDS,
    }),
  );
  const instances = (members.DBInstances ?? []).filter(
    (instance) => instance.DBClusterIdentifier === id,
  );
  const protectedInstance = instances.find((instance) => instance.DeletionProtection);
  if (protectedInstance) {
    throw rdsFault(
      'InvalidParameterCombination',
      400,
      `Cannot delete protected DB Instance ${protectedInstance.DBInstanceIdentifier ?? ''}, please disable deletion protection and try again.`,
    );
  }
  for (const instance of instances) {
    if (instance.DBInstanceStatus === 'deleting') continue;
    await context
      .rds()
      .send(new DeleteDBInstanceCommand({ DBInstanceIdentifier: instance.DBInstanceIdentifier }));
  }
  await context.rds().send(
    new DeleteDBClusterCommand({
      DBClusterIdentifier: id,
      ...finalSnapshotParameters(options),
      DeleteAutomatedBackups: options.deleteAutomatedBackups,
    }),
  );
}

export async function stopDbCluster(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new StopDBClusterCommand({ DBClusterIdentifier: id }));
}

export async function startDbCluster(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new StartDBClusterCommand({ DBClusterIdentifier: id }));
}

export async function failoverDbCluster(
  context: RdsContext,
  id: string,
  targetInstanceId?: string,
): Promise<void> {
  await context.rds().send(
    new FailoverDBClusterCommand({
      DBClusterIdentifier: id,
      TargetDBInstanceIdentifier: targetInstanceId,
    }),
  );
}

/** The source's events of the last 14 days, newest first. */
export async function listEvents(
  context: RdsContext,
  sourceType: Extract<SourceType, 'db-instance' | 'db-cluster'>,
  sourceId: string,
): Promise<RdsEventDto[]> {
  const events: RdsEventDto[] = [];
  const pages = paginateDescribeEvents(
    { client: context.rds() },
    {
      SourceType: sourceType,
      SourceIdentifier: sourceId,
      Duration: EVENT_WINDOW_MINUTES,
      MaxRecords: MAX_RECORDS,
    },
  );
  for await (const page of pages) {
    for (const event of page.Events ?? []) events.push(toEventDto(event));
  }
  return events.sort((left, right) => (right.date ?? '').localeCompare(left.date ?? ''));
}

export async function listLogFiles(context: RdsContext, id: string): Promise<LogFileDto[]> {
  const result = await context
    .rds()
    .send(new DescribeDBLogFilesCommand({ DBInstanceIdentifier: id }));
  return (result.DescribeDBLogFiles ?? []).map((file) => ({
    name: file.LogFileName ?? '',
    lastWritten: file.LastWritten === undefined ? null : new Date(file.LastWritten).toISOString(),
    size: file.Size ?? null,
  }));
}

/** The whole log file: DownloadDBLogFilePortion answers it portion by portion. */
export async function readLogFile(
  context: RdsContext,
  id: string,
  fileName: string,
): Promise<string> {
  const portions: string[] = [];
  let marker = '0';
  for (let portion = 0; portion < MAX_LOG_PORTIONS; portion += 1) {
    const result = await context.rds().send(
      new DownloadDBLogFilePortionCommand({
        DBInstanceIdentifier: id,
        LogFileName: fileName,
        Marker: marker,
      }),
    );
    portions.push(result.LogFileData ?? '');
    if (!result.AdditionalDataPending || !result.Marker || result.Marker === marker) break;
    marker = result.Marker;
  }
  return portions.join('');
}

export async function listInstanceSnapshots(
  context: RdsContext,
  id: string,
): Promise<DatabaseSnapshotDto[]> {
  const snapshots: DatabaseSnapshotDto[] = [];
  const pages = paginateDescribeDBSnapshots(
    { client: context.rds() },
    { DBInstanceIdentifier: id, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const snapshot of page.DBSnapshots ?? []) snapshots.push(toInstanceSnapshotDto(snapshot));
  }
  return snapshots;
}

export async function listClusterSnapshots(
  context: RdsContext,
  id: string,
): Promise<DatabaseSnapshotDto[]> {
  const snapshots: DatabaseSnapshotDto[] = [];
  const pages = paginateDescribeDBClusterSnapshots(
    { client: context.rds() },
    { DBClusterIdentifier: id, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const snapshot of page.DBClusterSnapshots ?? []) {
      snapshots.push(toClusterSnapshotDto(snapshot));
    }
  }
  return snapshots;
}

async function listPendingMaintenanceActions(
  context: RdsContext,
  resourceArn: string,
): Promise<PendingMaintenanceActionDto[]> {
  const result = await context
    .rds()
    .send(new DescribePendingMaintenanceActionsCommand({ ResourceIdentifier: resourceArn }));
  return (result.PendingMaintenanceActions ?? [])
    .filter((resource) => resource.ResourceIdentifier === resourceArn)
    .flatMap((resource) => resource.PendingMaintenanceActionDetails ?? [])
    .map(toPendingMaintenanceActionDto);
}

export async function listInstancePendingMaintenanceActions(
  context: RdsContext,
  id: string,
): Promise<PendingMaintenanceActionDto[]> {
  const instance = await describeInstance(context, id);
  return listPendingMaintenanceActions(context, instance.DBInstanceArn ?? '');
}

export async function listClusterPendingMaintenanceActions(
  context: RdsContext,
  id: string,
): Promise<PendingMaintenanceActionDto[]> {
  const cluster = await describeCluster(context, id);
  return listPendingMaintenanceActions(context, cluster.DBClusterArn ?? '');
}

async function listRecommendations(
  context: RdsContext,
  resourceArn: string,
): Promise<RecommendationDto[]> {
  const recommendations: RecommendationDto[] = [];
  const pages = paginateDescribeDBRecommendations(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const recommendation of page.DBRecommendations ?? []) {
      if (recommendation.ResourceArn === resourceArn) {
        recommendations.push(toRecommendationDto(recommendation));
      }
    }
  }
  return recommendations;
}

export async function listInstanceRecommendations(
  context: RdsContext,
  id: string,
): Promise<RecommendationDto[]> {
  const instance = await describeInstance(context, id);
  return listRecommendations(context, instance.DBInstanceArn ?? '');
}

export async function listClusterRecommendations(
  context: RdsContext,
  id: string,
): Promise<RecommendationDto[]> {
  const cluster = await describeCluster(context, id);
  return listRecommendations(context, cluster.DBClusterArn ?? '');
}

/** The cluster's endpoints; the emulator publishes them without a port, so the cluster's. */
export async function listClusterEndpoints(
  context: RdsContext,
  id: string,
): Promise<ClusterEndpointDto[]> {
  const cluster = await describeCluster(context, id);
  const endpoints: ClusterEndpointDto[] = [];
  const pages = paginateDescribeDBClusterEndpoints(
    { client: context.rds() },
    { DBClusterIdentifier: id, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const endpoint of page.DBClusterEndpoints ?? []) {
      endpoints.push(toClusterEndpointDto(endpoint, cluster.Port ?? null, context.emulatorHost));
    }
  }
  return endpoints;
}
