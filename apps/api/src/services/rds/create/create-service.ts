import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  CreateDBInstanceReadReplicaCommand,
  type DBInstance,
  DeleteDBClusterCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBClustersCommand,
  DescribeDBSnapshotsCommand,
  ModifyDBClusterCommand,
  ModifyDBInstanceCommand,
  RestoreDBClusterFromSnapshotCommand,
  RestoreDBClusterToPointInTimeCommand,
  RestoreDBInstanceFromDBSnapshotCommand,
  RestoreDBInstanceToPointInTimeCommand,
} from '@aws-sdk/client-rds';
import { afterFinalStep, withReportedRollback } from '../../shared/reported-rollback.js';
import type { RdsContext } from '../rds-context.js';
import {
  type DbClusterDto,
  type DbInstanceDto,
  toDbClusterDto,
  toDbInstanceDto,
} from '../shared/rds-dtos.js';
import { editIdList, getDbCluster, getDbInstance } from '../shared/shared-service.js';
import {
  type ClusterInstanceInput,
  type CreateClusterInput,
  type CreateInstanceInput,
  createInstanceParams,
  instanceSettingsParams,
  masterCredentialsParams,
  type MigrateSnapshotInput,
  modifyClusterParams,
  modifyInstanceParams,
  type ModifyClusterInput,
  type ModifyInstanceInput,
  monitoringParams,
  type ReadReplicaInput,
  type RestoreClusterInput,
  type RestoreInstanceInput,
  scalingParams,
  toRdsTags,
} from './create-params.js';
import { assertClusterUnits, assertInstanceUnits } from './modify-units.js';

/** A cluster create or restore answers the cluster and the instances it added. */
export interface ClusterWithInstancesDto {
  cluster: DbClusterDto;
  instances: DbInstanceDto[];
}

/** The console names an Aurora writer `<cluster>-instance-1`. */
export function writerInstanceId(clusterId: string): string {
  return `${clusterId}-instance-1`;
}

/** The console names the Aurora Replica after the writer and its Availability Zone. */
export function replicaInstanceId(clusterId: string, availabilityZone: string): string {
  return `${writerInstanceId(clusterId)}-${availabilityZone}`;
}

function toInstance(context: RdsContext, instance: DBInstance | undefined): DbInstanceDto {
  if (!instance) throw new Error('The emulator answered no DB instance.');
  return toDbInstanceDto(instance, context.emulatorHost);
}

async function describeCluster(context: RdsContext, id: string): Promise<DbClusterDto> {
  const result = await context
    .rds()
    .send(new DescribeDBClustersCommand({ DBClusterIdentifier: id }));
  const cluster = result.DBClusters?.[0];
  if (!cluster) throw new Error(`The emulator answered no DB cluster ${id}.`);
  return toDbClusterDto(cluster, context.emulatorHost);
}

export async function createDbInstance(
  context: RdsContext,
  input: CreateInstanceInput,
): Promise<DbInstanceDto> {
  const { engineVersion } = input.clusterId
    ? await describeCluster(context, input.clusterId)
    : input;
  const params = createInstanceParams({ ...input, engineVersion });
  const result = await context.rds().send(new CreateDBInstanceCommand(params));
  return toInstance(context, result.DBInstance);
}

/**
 * Every member is created with the version of its cluster. Without one the emulator takes the
 * default version of the engine and refuses the parameter groups of the cluster's version.
 */
async function createClusterInstance(
  context: RdsContext,
  cluster: Pick<DbClusterDto, 'id' | 'engine' | 'engineVersion'>,
  instanceId: string,
  instance: ClusterInstanceInput,
  monitoring: CreateClusterInput['monitoring'],
): Promise<DbInstanceDto> {
  const result = await context.rds().send(
    new CreateDBInstanceCommand({
      DBInstanceIdentifier: instanceId,
      DBClusterIdentifier: cluster.id,
      Engine: cluster.engine,
      EngineVersion: cluster.engineVersion,
      DBInstanceClass: instance.instanceClass,
      AvailabilityZone: instance.availabilityZone,
      PubliclyAccessible: instance.publiclyAccessible,
      DBParameterGroupName: instance.parameterGroupName,
      PromotionTier: instance.promotionTier,
      CACertificateIdentifier: instance.caCertificateIdentifier,
      AutoMinorVersionUpgrade: instance.autoMinorVersionUpgrade,
      EnablePerformanceInsights: monitoring?.performanceInsights,
      PerformanceInsightsRetentionPeriod: monitoring?.performanceInsights
        ? monitoring.performanceInsightsRetentionPeriod
        : undefined,
    }),
  );
  return toInstance(context, result.DBInstance);
}

/** A zone of the cluster other than the writer's, for the Aurora Replica. */
function replicaZone(cluster: DbClusterDto, writer: DbInstanceDto): string | undefined {
  return cluster.availabilityZones.find((zone) => zone !== writer.availabilityZone);
}

/**
 * Adds the writer, and the replica when asked, to a cluster that was just created or restored.
 * A cluster without a writer is of no use, so a failed writer deletes the cluster again. One
 * without its replica works, so then only the error says what is missing.
 */
async function addClusterInstances(
  context: RdsContext,
  cluster: DbClusterDto,
  writer: ClusterInstanceInput,
  options: { createReplica: boolean; monitoring?: CreateClusterInput['monitoring'] },
): Promise<ClusterWithInstancesDto> {
  const writerInstance = await withReportedRollback(
    `The DB cluster ${cluster.id} stays without a DB instance.`,
    (onFailure) => {
      onFailure(() =>
        context.rds().send(
          new DeleteDBClusterCommand({
            DBClusterIdentifier: cluster.id,
            SkipFinalSnapshot: true,
          }),
        ),
      );
      return createClusterInstance(
        context,
        cluster,
        writerInstanceId(cluster.id),
        writer,
        options.monitoring,
      );
    },
  );
  const instances = [writerInstance];
  const zone = options.createReplica ? replicaZone(cluster, writerInstance) : undefined;
  if (zone) {
    const replica = await afterFinalStep(
      `The DB cluster ${cluster.id} was created with its writer, but without the reader.`,
      () =>
        createClusterInstance(
          context,
          cluster,
          replicaInstanceId(cluster.id, zone),
          { ...writer, availabilityZone: zone },
          options.monitoring,
        ),
    );
    instances.push(replica);
  }
  return { cluster: await describeCluster(context, cluster.id), instances };
}

export async function createDbCluster(
  context: RdsContext,
  input: CreateClusterInput,
): Promise<ClusterWithInstancesDto> {
  const result = await context.rds().send(
    new CreateDBClusterCommand({
      DBClusterIdentifier: input.id,
      Engine: input.engine,
      EngineVersion: input.engineVersion,
      ...masterCredentialsParams(input),
      StorageType: input.storageType,
      ServerlessV2ScalingConfiguration: scalingParams(input.serverlessV2Scaling),
      DBSubnetGroupName: input.subnetGroupName,
      VpcSecurityGroupIds: input.vpcSecurityGroupIds?.length
        ? input.vpcSecurityGroupIds
        : undefined,
      Port: input.port,
      EnableHttpEndpoint: input.enableHttpEndpoint,
      EnableIAMDatabaseAuthentication: input.iamDatabaseAuthentication,
      DatabaseName: input.databaseName,
      DBClusterParameterGroupName: input.clusterParameterGroupName,
      BackupRetentionPeriod: input.backupRetentionPeriod,
      PreferredBackupWindow: input.preferredBackupWindow,
      CopyTagsToSnapshot: input.copyTagsToSnapshot,
      StorageEncrypted: input.storageEncrypted,
      KmsKeyId: input.storageEncrypted ? input.kmsKeyId : undefined,
      EnableCloudwatchLogsExports: input.logExports?.length ? input.logExports : undefined,
      PreferredMaintenanceWindow: input.preferredMaintenanceWindow,
      DeletionProtection: input.deletionProtection,
      ...monitoringParams(input.monitoring),
      Tags: toRdsTags(input.tags),
    }),
  );
  if (!result.DBCluster) throw new Error('The emulator answered no DB cluster.');
  return addClusterInstances(
    context,
    toDbClusterDto(result.DBCluster, context.emulatorHost),
    input.writer,
    { createReplica: input.createReplica ?? false, monitoring: input.monitoring },
  );
}

/** The security groups to save: those of the database now, with the user's changes. */
function mergedGroups(
  { loaded, vpcSecurityGroupIds }: ModifyInstanceInput | ModifyClusterInput,
  current: DbInstanceDto | DbClusterDto,
): string[] | undefined {
  if (!vpcSecurityGroupIds) return undefined;
  const currentIds = current.securityGroups
    .filter((group) => group.status !== 'removing')
    .map((group) => group.id);
  return editIdList(currentIds, loaded?.vpcSecurityGroupIds, vpcSecurityGroupIds);
}

export async function modifyDbInstance(
  context: RdsContext,
  id: string,
  input: ModifyInstanceInput,
): Promise<DbInstanceDto> {
  let vpcSecurityGroupIds = input.vpcSecurityGroupIds;
  if (input.loaded) {
    const current = await getDbInstance(context, id);
    assertInstanceUnits(id, input, current);
    vpcSecurityGroupIds = mergedGroups(input, current);
  }
  const result = await context
    .rds()
    .send(new ModifyDBInstanceCommand(modifyInstanceParams(id, { ...input, vpcSecurityGroupIds })));
  return toInstance(context, result.DBInstance);
}

export async function modifyDbCluster(
  context: RdsContext,
  id: string,
  input: ModifyClusterInput,
): Promise<DbClusterDto> {
  let vpcSecurityGroupIds = input.vpcSecurityGroupIds;
  if (input.loaded) {
    const current = await getDbCluster(context, id);
    assertClusterUnits(id, input, current);
    vpcSecurityGroupIds = mergedGroups(input, current);
  }
  const result = await context
    .rds()
    .send(new ModifyDBClusterCommand(modifyClusterParams(id, { ...input, vpcSecurityGroupIds })));
  if (!result.DBCluster) throw new Error('The emulator answered no DB cluster.');
  return toDbClusterDto(result.DBCluster, context.emulatorHost);
}

export async function createReadReplica(
  context: RdsContext,
  sourceId: string,
  input: ReadReplicaInput,
): Promise<DbInstanceDto> {
  const result = await context.rds().send(
    new CreateDBInstanceReadReplicaCommand({
      ...instanceSettingsParams(input),
      ...monitoringParams(input.monitoring),
      DBInstanceIdentifier: input.id,
      SourceDBInstanceIdentifier: sourceId,
    }),
  );
  return toInstance(context, result.DBInstance);
}

function restoreTimeParams(restoreTime: string | undefined) {
  return restoreTime
    ? { RestoreTime: new Date(restoreTime), UseLatestRestorableTime: undefined }
    : { RestoreTime: undefined, UseLatestRestorableTime: true };
}

export async function restoreInstanceToPointInTime(
  context: RdsContext,
  sourceId: string,
  input: RestoreInstanceInput,
): Promise<DbInstanceDto> {
  const result = await context.rds().send(
    new RestoreDBInstanceToPointInTimeCommand({
      ...instanceSettingsParams(input),
      ...restoreTimeParams(input.restoreTime),
      SourceDBInstanceIdentifier: sourceId,
      TargetDBInstanceIdentifier: input.id,
      BackupRetentionPeriod: input.backupRetentionPeriod,
      PreferredBackupWindow: input.preferredBackupWindow,
    }),
  );
  return toInstance(context, result.DBInstance);
}

export async function restoreInstanceFromSnapshot(
  context: RdsContext,
  snapshotId: string,
  input: RestoreInstanceInput,
): Promise<DbInstanceDto> {
  const result = await context.rds().send(
    new RestoreDBInstanceFromDBSnapshotCommand({
      ...instanceSettingsParams(input),
      DBSnapshotIdentifier: snapshotId,
      DBInstanceIdentifier: input.id,
      BackupRetentionPeriod: input.backupRetentionPeriod,
      PreferredBackupWindow: input.preferredBackupWindow,
    }),
  );
  return toInstance(context, result.DBInstance);
}

/** The cluster members shared by both cluster restores. */
function restoreClusterParams(input: RestoreClusterInput) {
  return {
    DBClusterIdentifier: input.id,
    ServerlessV2ScalingConfiguration: scalingParams(input.serverlessV2Scaling),
    StorageType: input.storageType,
    DBSubnetGroupName: input.subnetGroupName,
    VpcSecurityGroupIds: input.vpcSecurityGroupIds?.length ? input.vpcSecurityGroupIds : undefined,
    Port: input.port,
    EnableIAMDatabaseAuthentication: input.iamDatabaseAuthentication,
    DBClusterParameterGroupName: input.clusterParameterGroupName,
    CopyTagsToSnapshot: input.copyTagsToSnapshot,
    EnableCloudwatchLogsExports: input.logExports?.length ? input.logExports : undefined,
    DeletionProtection: input.deletionProtection,
    BackupRetentionPeriod: input.backupRetentionPeriod,
    PreferredBackupWindow: input.preferredBackupWindow,
    Tags: toRdsTags(input.tags),
  };
}

export async function restoreClusterToPointInTime(
  context: RdsContext,
  sourceId: string,
  input: RestoreClusterInput,
): Promise<ClusterWithInstancesDto> {
  const result = await context.rds().send(
    new RestoreDBClusterToPointInTimeCommand({
      ...restoreClusterParams(input),
      SourceDBClusterIdentifier: sourceId,
      RestoreToTime: input.restoreTime ? new Date(input.restoreTime) : undefined,
      UseLatestRestorableTime: input.restoreTime ? undefined : true,
    }),
  );
  if (!result.DBCluster) throw new Error('The emulator answered no DB cluster.');
  return addClusterInstances(
    context,
    toDbClusterDto(result.DBCluster, context.emulatorHost),
    input.writer,
    { createReplica: false },
  );
}

export async function restoreClusterFromSnapshot(
  context: RdsContext,
  snapshotId: string,
  input: RestoreClusterInput,
): Promise<ClusterWithInstancesDto> {
  const snapshots = await context
    .rds()
    .send(new DescribeDBClusterSnapshotsCommand({ DBClusterSnapshotIdentifier: snapshotId }));
  const snapshot = snapshots.DBClusterSnapshots?.[0];
  const result = await context.rds().send(
    new RestoreDBClusterFromSnapshotCommand({
      ...restoreClusterParams(input),
      SnapshotIdentifier: snapshotId,
      // RestoreDBClusterFromSnapshot needs the engine although the snapshot records it
      Engine: snapshot?.Engine,
      EngineVersion: snapshot?.EngineVersion,
    }),
  );
  if (!result.DBCluster) throw new Error('The emulator answered no DB cluster.');
  return addClusterInstances(
    context,
    toDbClusterDto(result.DBCluster, context.emulatorHost),
    input.writer,
    { createReplica: false },
  );
}

/** The Aurora engine that takes a DB snapshot of each engine. */
const AURORA_ENGINES: Record<string, string> = {
  mysql: 'aurora-mysql',
  postgres: 'aurora-postgresql',
};

function rdsError(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

/** Restores a DB snapshot of RDS for MySQL or PostgreSQL, data included, as an Aurora cluster. */
export async function migrateInstanceSnapshot(
  context: RdsContext,
  snapshotId: string,
  input: MigrateSnapshotInput,
): Promise<ClusterWithInstancesDto> {
  const { DBSnapshots } = await context
    .rds()
    .send(new DescribeDBSnapshotsCommand({ DBSnapshotIdentifier: snapshotId }));
  const snapshot = DBSnapshots?.[0];
  if (!snapshot) {
    throw rdsError('DBSnapshotNotFoundFault', 404, `DBSnapshot ${snapshotId} not found.`);
  }
  const engine = AURORA_ENGINES[snapshot.Engine ?? ''];
  if (!engine) {
    throw rdsError(
      'InvalidParameterCombination',
      400,
      'Only a DB snapshot of MySQL or PostgreSQL can be migrated to Aurora.',
    );
  }
  const result = await context.rds().send(
    new RestoreDBClusterFromSnapshotCommand({
      ...restoreClusterParams(input),
      // RDS takes the name of a DB cluster snapshot here, but only the ARN of a DB snapshot
      SnapshotIdentifier: snapshot.DBSnapshotArn,
      Engine: engine,
      EngineVersion: input.engineVersion,
      KmsKeyId: input.kmsKeyId,
    }),
  );
  if (!result.DBCluster) throw new Error('The emulator answered no DB cluster.');
  return addClusterInstances(
    context,
    toDbClusterDto(result.DBCluster, context.emulatorHost),
    input.writer,
    { createReplica: false },
  );
}
