import { EMPTY_VALUE } from '../../../config';
import type { DbCluster, DbInstance } from '../rds-types';
import type { PendingMaintenanceAction, Recommendation } from './databases-types';

/** The console's "Role" values. */
export const ROLES = {
  regionalCluster: 'Regional cluster',
  writer: 'Writer instance',
  reader: 'Reader instance',
  primary: 'Primary',
  replica: 'Replica',
  instance: 'Instance',
} as const;

const SERVERLESS_INSTANCE_CLASS = 'db.serverless';
const BYTES_PER_UNIT = 1024;
const BYTE_UNITS = ['B', 'kB', 'MB', 'GB'] as const;

/** The console's severity names, most severe first. */
const SEVERITY_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
  ['informational', 'Informational'],
];
const ACTIVE_RECOMMENDATION_STATUS = 'active';

/** The member names of PendingModifiedValues as the console labels them. */
const PENDING_MODIFICATION_LABELS: Record<string, string> = {
  DBInstanceClass: 'Instance class',
  AllocatedStorage: 'Allocated storage',
  MasterUserPassword: 'Master password',
  Port: 'Port',
  BackupRetentionPeriod: 'Backup retention period',
  MultiAZ: 'Multi-AZ',
  EngineVersion: 'Engine version',
  LicenseModel: 'License model',
  Iops: 'Provisioned IOPS',
  StorageThroughput: 'Storage throughput',
  DBInstanceIdentifier: 'DB instance identifier',
  StorageType: 'Storage type',
  CACertificateIdentifier: 'Certificate authority',
  DBSubnetGroupName: 'Subnet group',
  AutomationMode: 'Automation mode',
  IAMDatabaseAuthenticationEnabled: 'IAM DB authentication',
  Engine: 'Engine',
  DedicatedLogVolume: 'Dedicated log volume',
  MultiTenant: 'Multi-tenant',
};

export function instanceRole(instance: DbInstance, cluster: DbCluster | null): string {
  if (instance.clusterId) {
    const member = cluster?.members.find((candidate) => candidate.instanceId === instance.id);
    return member?.isWriter ? ROLES.writer : ROLES.reader;
  }
  if (instance.readReplicaSourceId) return ROLES.replica;
  if (instance.readReplicaIds.length > 0) return ROLES.primary;
  return ROLES.instance;
}

export function isReadReplica(instance: DbInstance): boolean {
  return instance.readReplicaSourceId !== null;
}

export function isClusterMember(instance: DbInstance): boolean {
  return instance.clusterId !== null;
}

/** "0.5 - 2 ACUs"; "-" for a cluster without a Serverless v2 range. */
export function formatCapacityRange(cluster: DbCluster | null): string {
  const scaling = cluster?.serverlessV2Scaling;
  if (!scaling || scaling.minCapacity === null || scaling.maxCapacity === null) return EMPTY_VALUE;
  return `${scaling.minCapacity} - ${scaling.maxCapacity} ACUs`;
}

/** The "Size" column: the class, or the capacity range of a Serverless v2 member. */
export function formatInstanceSize(instance: DbInstance, cluster: DbCluster | null): string {
  if (instance.instanceClass !== SERVERLESS_INSTANCE_CLASS) {
    return instance.instanceClass || EMPTY_VALUE;
  }
  const range = formatCapacityRange(cluster);
  return range === EMPTY_VALUE ? 'Serverless v2' : `Serverless v2 (${range})`;
}

export function formatClusterSize(cluster: DbCluster): string {
  const count = cluster.members.length;
  return `${count} instance${count === 1 ? '' : 's'}`;
}

export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function formatEnabled(value: boolean): string {
  return value ? 'Enabled' : 'Disabled';
}

/** A cluster spans "2 Zones" when its members sit in more than one Availability Zone. */
export function formatClusterMultiAz(members: readonly DbInstance[]): string {
  const zones = new Set(members.flatMap((member) => member.availabilityZone ?? []));
  return zones.size > 1 ? `${zones.size} Zones` : 'No';
}

/** "mon:08:00-mon:08:30 UTC (GMT)", as the console writes maintenance and backup windows. */
export function formatWindow(window: string | null): string {
  return window ? `${window} UTC (GMT)` : EMPTY_VALUE;
}

export function formatBackupRetention(days: number): string {
  if (days <= 0) return 'Disabled';
  return `Enabled (${days} Day${days === 1 ? '' : 's'})`;
}

export function activeRecommendations(
  recommendations: readonly Recommendation[],
): Recommendation[] {
  return recommendations.filter((item) => item.status === ACTIVE_RECOMMENDATION_STATUS);
}

/** "2 High, 1 Medium, 2 Low, 1 Informational"; "-" with no active recommendation. */
export function formatRecommendationSummary(
  recommendations: readonly Recommendation[] | undefined,
): string {
  const active = activeRecommendations(recommendations ?? []);
  const parts = SEVERITY_LABELS.flatMap(([severity, label]) => {
    const count = active.filter((item) => item.severity === severity).length;
    return count > 0 ? [`${count} ${label}`] : [];
  });
  return parts.length > 0 ? parts.join(', ') : EMPTY_VALUE;
}

/** The "Maintenance" column: "none", "required", "next window" or "available". */
export function formatMaintenanceStatus(
  actions: readonly PendingMaintenanceAction[] | undefined,
): string {
  if (actions === undefined) return EMPTY_VALUE;
  if (actions.length === 0) return 'none';
  if (actions.some((action) => action.forcedApplyDate !== null)) return 'required';
  if (actions.some((action) => action.optInStatus === 'next-maintenance')) return 'next window';
  return 'available';
}

/** "175 B", "1.7 kB". */
export function formatBytes(bytes: number | null): string {
  if (bytes === null) return EMPTY_VALUE;
  let value = bytes;
  let unitIndex = 0;
  while (value >= BYTES_PER_UNIT && unitIndex < BYTE_UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unitIndex += 1;
  }
  const text = unitIndex === 0 ? String(value) : value.toFixed(1);
  return `${text} ${BYTE_UNITS[unitIndex]}`;
}

export function pendingModificationLabel(memberName: string): string {
  return PENDING_MODIFICATION_LABELS[memberName] ?? memberName;
}

export function formatPendingValue(value: string | number | boolean): string {
  if (typeof value === 'boolean') return formatYesNo(value);
  return String(value);
}

/** "Writer", "Reader", "Custom" for the cluster's endpoint types. */
export function formatEndpointType(type: string): string {
  if (!type) return EMPTY_VALUE;
  return type.charAt(0) + type.slice(1).toLowerCase();
}

/** The file name a log is saved under: "error/postgresql.log" → "postgresql.log". */
export function logDownloadName(logFileName: string): string {
  return logFileName.split('/').pop() || logFileName;
}
