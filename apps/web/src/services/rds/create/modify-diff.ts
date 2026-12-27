import { EMPTY_VALUE } from '../../../config';
import { formatStorage } from '../rds-format';
import {
  AURORA_STORAGE_LABELS,
  logExportLabel,
  retentionLabel,
  storageTypeLabel,
  yesNo,
} from './create-format';
import { toBackupWindow, toMaintenanceWindow } from './create-rules';
import type {
  LogExportsChange,
  ModifyClusterRequest,
  ModifyInstanceRequest,
  MonitoringRequest,
} from './create-types';
import {
  type DatabaseForm,
  monitoringRequest,
  showsIops,
  showsThroughput,
  type StorageLimits,
} from './database-form';

/** One row of "Summary of modifications". */
export interface ModificationRow {
  attribute: string;
  current: string;
  next: string;
}

export interface Modifications<Request> {
  request: Omit<Request, 'applyImmediately' | 'loaded'>;
  rows: ModificationRow[];
}

const HIDDEN_PASSWORD = '*****';

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item));
}

function listText(items: readonly string[], format: (item: string) => string = String): string {
  return items.length === 0 ? EMPTY_VALUE : items.map(format).join(', ');
}

function windowText(value: string | undefined): string {
  return value ?? 'No preference';
}

/** Collects the changed attributes as summary rows and request members. */
class DiffBuilder<Request extends object> {
  readonly rows: ModificationRow[] = [];
  readonly request: Partial<Request> = {};

  add<Key extends keyof Request>(
    attribute: string,
    current: string,
    next: string,
    key: Key,
    value: Request[Key],
  ): void {
    this.rows.push({ attribute, current, next });
    this.request[key] = value;
  }
}

function credentialsChanges<Request extends ModifyInstanceRequest | ModifyClusterRequest>(
  initial: DatabaseForm,
  form: DatabaseForm,
  diff: DiffBuilder<Request>,
): void {
  const toManaged =
    initial.credentials === 'self-managed' && form.credentials === 'secrets-manager';
  if (toManaged) {
    diff.add(
      'Master credentials',
      'Self managed',
      'Managed in AWS Secrets Manager',
      'manageMasterPassword',
      true as Request['manageMasterPassword'],
    );
    if (form.secretKmsKeyId) {
      diff.request.masterUserSecretKmsKeyId =
        form.secretKmsKeyId as Request['masterUserSecretKmsKeyId'];
    }
    return;
  }
  if (form.credentials === 'self-managed' && form.changePassword && form.password) {
    diff.add(
      'Master password',
      HIDDEN_PASSWORD,
      HIDDEN_PASSWORD,
      'masterPassword',
      form.password as Request['masterPassword'],
    );
  }
}

function monitoringText(form: DatabaseForm): string {
  if (form.monitoringMode === 'advanced') return 'Database Insights - Advanced';
  if (!form.performanceInsights) return 'Database Insights - Standard';
  return `Database Insights - Standard, detailed metrics for ${retentionLabel(form.piRetention)}`;
}

function monitoringChanged(initial: DatabaseForm, form: DatabaseForm): boolean {
  return (
    initial.monitoringMode !== form.monitoringMode ||
    initial.performanceInsights !== form.performanceInsights ||
    (form.performanceInsights && initial.piRetention !== form.piRetention)
  );
}

/** Only the changed settings, except that another mode decides the others as well. */
function monitoringChange(initial: DatabaseForm, form: DatabaseForm): MonitoringRequest {
  const request = monitoringRequest(form);
  if (form.monitoringMode !== initial.monitoringMode) return request;
  if (form.performanceInsights === initial.performanceInsights) {
    return {
      performanceInsightsRetentionPeriod: request.performanceInsightsRetentionPeriod,
    };
  }
  return { ...request, databaseInsightsMode: undefined };
}

function logExportsChange(initial: DatabaseForm, form: DatabaseForm): LogExportsChange | null {
  const enable = form.logExports.filter((logType) => !initial.logExports.includes(logType));
  const disable = initial.logExports.filter((logType) => !form.logExports.includes(logType));
  return enable.length === 0 && disable.length === 0 ? null : { enable, disable };
}

/** The changes both kinds share: settings, connectivity, monitoring, backups, maintenance. */
function commonChanges<Request extends ModifyInstanceRequest | ModifyClusterRequest>(
  initial: DatabaseForm,
  form: DatabaseForm,
  diff: DiffBuilder<Request>,
  noun: string,
): void {
  if (form.engineVersion && form.engineVersion !== initial.engineVersion) {
    diff.add(
      'DB engine version',
      initial.engineVersion,
      form.engineVersion,
      'engineVersion',
      form.engineVersion as Request['engineVersion'],
    );
  }
  const identifier = form.identifier.trim().toLowerCase();
  if (identifier !== initial.identifier) {
    diff.add(
      `${noun} identifier`,
      initial.identifier,
      identifier,
      'newId',
      identifier as Request['newId'],
    );
  }
  credentialsChanges(initial, form, diff);
  if (
    !sameSet(initial.securityGroupIds, form.securityGroupIds) &&
    form.securityGroupIds.length > 0
  ) {
    diff.add(
      'Security groups',
      listText(initial.securityGroupIds),
      listText(form.securityGroupIds),
      'vpcSecurityGroupIds',
      form.securityGroupIds as Request['vpcSecurityGroupIds'],
    );
  }
  if (form.port !== initial.port) {
    diff.add(
      'Database port',
      initial.port,
      form.port,
      'port',
      Number(form.port) as Request['port'],
    );
  }
  if (form.iamAuthentication !== initial.iamAuthentication) {
    diff.add(
      'IAM DB authentication',
      initial.iamAuthentication ? 'Enabled' : 'Not enabled',
      form.iamAuthentication ? 'Enabled' : 'Not enabled',
      'iamDatabaseAuthentication',
      form.iamAuthentication as Request['iamDatabaseAuthentication'],
    );
  }
  if (monitoringChanged(initial, form)) {
    diff.add(
      'Monitoring',
      monitoringText(initial),
      monitoringText(form),
      'monitoring',
      monitoringChange(initial, form) as Request['monitoring'],
    );
  }
  const retention = form.backupEnabled ? form.backupRetention : 0;
  const initialRetention = initial.backupEnabled ? initial.backupRetention : 0;
  if (retention !== initialRetention) {
    diff.add(
      'Backup retention period',
      `${initialRetention} days`,
      `${retention} days`,
      'backupRetentionPeriod',
      retention as Request['backupRetentionPeriod'],
    );
  }
  const backupWindow = form.backupEnabled ? toBackupWindow(form.backupWindow) : undefined;
  if (backupWindow && backupWindow !== toBackupWindow(initial.backupWindow)) {
    diff.add(
      'Backup window',
      windowText(toBackupWindow(initial.backupWindow)),
      backupWindow,
      'preferredBackupWindow',
      backupWindow as Request['preferredBackupWindow'],
    );
  }
  if (form.copyTagsToSnapshot !== initial.copyTagsToSnapshot) {
    diff.add(
      'Copy tags to snapshots',
      yesNo(initial.copyTagsToSnapshot),
      yesNo(form.copyTagsToSnapshot),
      'copyTagsToSnapshot',
      form.copyTagsToSnapshot as Request['copyTagsToSnapshot'],
    );
  }
  const logs = logExportsChange(initial, form);
  if (logs) {
    diff.add(
      'Log exports',
      listText(initial.logExports, logExportLabel),
      listText(form.logExports, logExportLabel),
      'logExports',
      logs as Request['logExports'],
    );
  }
  const maintenanceWindow = toMaintenanceWindow(form.maintenanceWindow);
  if (maintenanceWindow && maintenanceWindow !== toMaintenanceWindow(initial.maintenanceWindow)) {
    diff.add(
      'Maintenance window',
      windowText(toMaintenanceWindow(initial.maintenanceWindow)),
      maintenanceWindow,
      'preferredMaintenanceWindow',
      maintenanceWindow as Request['preferredMaintenanceWindow'],
    );
  }
  if (form.deletionProtection !== initial.deletionProtection) {
    diff.add(
      'Deletion protection',
      initial.deletionProtection ? 'Enabled' : 'Not enabled',
      form.deletionProtection ? 'Enabled' : 'Not enabled',
      'deletionProtection',
      form.deletionProtection as Request['deletionProtection'],
    );
  }
}

/**
 * RDS turns storage autoscaling off when the threshold equals the allocated storage: the size that
 * the same save asks for, else the current one. The form can show a size that still waits for the
 * maintenance window, and that one would only become a lower threshold.
 */
function thresholdWithoutAutoscaling(
  initial: DatabaseForm,
  form: DatabaseForm,
  currentStorage: number | null,
): number {
  const isResized = form.allocatedStorage !== initial.allocatedStorage;
  return isResized || currentStorage === null ? Number(form.allocatedStorage) : currentStorage;
}

function storageChanges(
  initial: DatabaseForm,
  form: DatabaseForm,
  limits: StorageLimits | null,
  currentStorage: number | null,
  diff: DiffBuilder<ModifyInstanceRequest>,
): void {
  if (form.storageType !== initial.storageType) {
    diff.add(
      'Storage type',
      storageTypeLabel(initial.storageType),
      storageTypeLabel(form.storageType),
      'storageType',
      form.storageType,
    );
  }
  if (form.allocatedStorage !== initial.allocatedStorage) {
    diff.add(
      'Allocated storage',
      formatStorage(Number(initial.allocatedStorage)),
      formatStorage(Number(form.allocatedStorage)),
      'allocatedStorage',
      Number(form.allocatedStorage),
    );
  }
  if (showsIops(form, limits) && form.iops !== initial.iops) {
    diff.add('Provisioned IOPS', initial.iops || EMPTY_VALUE, form.iops, 'iops', Number(form.iops));
  }
  if (showsThroughput(form, limits) && form.throughput !== initial.throughput) {
    diff.add(
      'Storage throughput',
      initial.throughput || EMPTY_VALUE,
      form.throughput,
      'storageThroughput',
      Number(form.throughput),
    );
  }
  const threshold = (value: DatabaseForm) =>
    value.storageAutoscaling ? `${value.maxAllocatedStorage} GiB` : 'Not enabled';
  if (threshold(form) !== threshold(initial)) {
    diff.add(
      'Maximum storage threshold',
      threshold(initial),
      threshold(form),
      'maxAllocatedStorage',
      form.storageAutoscaling
        ? Number(form.maxAllocatedStorage)
        : thresholdWithoutAutoscaling(initial, form, currentStorage),
    );
  }
}

/** `currentStorage` is the allocated storage now, without a size that waits for maintenance. */
export function diffInstance(
  initial: DatabaseForm,
  form: DatabaseForm,
  limits: StorageLimits | null,
  currentStorage: number | null,
): Modifications<ModifyInstanceRequest> {
  const diff = new DiffBuilder<ModifyInstanceRequest>();
  commonChanges(initial, form, diff, 'DB instance');
  if (form.instanceClass && form.instanceClass !== initial.instanceClass) {
    diff.add(
      'DB instance class',
      initial.instanceClass,
      form.instanceClass,
      'instanceClass',
      form.instanceClass,
    );
  }
  if (form.deployment !== initial.deployment) {
    const multiAZ = form.deployment === 'multi-az-instance';
    diff.add('Multi-AZ deployment', yesNo(!multiAZ), yesNo(multiAZ), 'multiAZ', multiAZ);
  }
  storageChanges(initial, form, limits, currentStorage, diff);
  if (form.publiclyAccessible !== initial.publiclyAccessible) {
    diff.add(
      'Public access',
      yesNo(initial.publiclyAccessible),
      yesNo(form.publiclyAccessible),
      'publiclyAccessible',
      form.publiclyAccessible,
    );
  }
  if (form.caCertificate && form.caCertificate !== initial.caCertificate) {
    diff.add(
      'Certificate authority',
      initial.caCertificate || EMPTY_VALUE,
      form.caCertificate,
      'caCertificateIdentifier',
      form.caCertificate,
    );
  }
  if (form.parameterGroupName && form.parameterGroupName !== initial.parameterGroupName) {
    diff.add(
      'DB parameter group',
      initial.parameterGroupName || EMPTY_VALUE,
      form.parameterGroupName,
      'parameterGroupName',
      form.parameterGroupName,
    );
  }
  if (form.optionGroupName && form.optionGroupName !== initial.optionGroupName) {
    diff.add(
      'Option group',
      initial.optionGroupName || EMPTY_VALUE,
      form.optionGroupName,
      'optionGroupName',
      form.optionGroupName,
    );
  }
  if (form.autoMinorVersionUpgrade !== initial.autoMinorVersionUpgrade) {
    diff.add(
      'Auto minor version upgrade',
      yesNo(initial.autoMinorVersionUpgrade),
      yesNo(form.autoMinorVersionUpgrade),
      'autoMinorVersionUpgrade',
      form.autoMinorVersionUpgrade,
    );
  }
  return { request: diff.request, rows: diff.rows };
}

function capacityText(form: DatabaseForm): string {
  return `${form.minCapacity} - ${form.maxCapacity} ACUs`;
}

export function diffCluster(
  initial: DatabaseForm,
  form: DatabaseForm,
): Modifications<ModifyClusterRequest> {
  const diff = new DiffBuilder<ModifyClusterRequest>();
  commonChanges(initial, form, diff, 'DB cluster');
  if (form.auroraStorageType !== initial.auroraStorageType) {
    diff.add(
      'Cluster storage configuration',
      AURORA_STORAGE_LABELS[initial.auroraStorageType] ?? initial.auroraStorageType,
      AURORA_STORAGE_LABELS[form.auroraStorageType] ?? form.auroraStorageType,
      'storageType',
      form.auroraStorageType,
    );
  }
  if (form.scalability === 'serverless' && capacityText(form) !== capacityText(initial)) {
    diff.add('Capacity range', capacityText(initial), capacityText(form), 'serverlessV2Scaling', {
      ...(form.minCapacity === initial.minCapacity
        ? {}
        : { minCapacity: Number(form.minCapacity) }),
      ...(form.maxCapacity === initial.maxCapacity
        ? {}
        : { maxCapacity: Number(form.maxCapacity) }),
    });
  }
  if (form.enableDataApi !== initial.enableDataApi) {
    diff.add(
      'RDS Data API',
      initial.enableDataApi ? 'Enabled' : 'Not enabled',
      form.enableDataApi ? 'Enabled' : 'Not enabled',
      'enableHttpEndpoint',
      form.enableDataApi,
    );
  }
  if (
    form.clusterParameterGroupName &&
    form.clusterParameterGroupName !== initial.clusterParameterGroupName
  ) {
    diff.add(
      'DB cluster parameter group',
      initial.clusterParameterGroupName || EMPTY_VALUE,
      form.clusterParameterGroupName,
      'clusterParameterGroupName',
      form.clusterParameterGroupName,
    );
  }
  return { request: diff.request, rows: diff.rows };
}
