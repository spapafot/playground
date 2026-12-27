import { assertLoadedState } from '../../shared/loaded-state.js';
import type { DbClusterDto, DbInstanceDto } from '../shared/rds-dtos.js';
import type { ModifyClusterInput, ModifyInstanceInput } from './create-params.js';

/**
 * Settings that make sense only together, such as the size of the storage with its IOPS. A save
 * that changes one of them is refused when any of them changed since the form was opened.
 */

/** The storage as it is after the modifications that wait for the maintenance window. */
export interface StorageUnit {
  storageType: string | null;
  allocatedStorage: number | null;
  iops: number | null;
  storageThroughput: number | null;
  maxAllocatedStorage: number | null;
}

export interface CapacityUnit {
  minCapacity: number | null;
  maxCapacity: number | null;
}

export interface MonitoringUnit {
  databaseInsightsMode: string | null;
  performanceInsightsEnabled: boolean;
  performanceInsightsRetentionPeriod: number | null;
}

/** What Modify was opened with. Only the parts that the request changes are compared. */
export interface LoadedDatabase {
  vpcSecurityGroupIds?: string[];
  storage?: StorageUnit;
  capacity?: CapacityUnit | null;
  monitoring?: MonitoringUnit;
  /** Whether RDS kept automated backups. A retention period or a window means nothing without. */
  hasBackups?: boolean;
  /** Whether Secrets Manager kept the master password. RDS takes no other password then. */
  hasManagedPassword?: boolean;
}

function storageOf({ pendingModifiedValues: pending, ...instance }: DbInstanceDto): StorageUnit {
  return {
    storageType: (pending.StorageType as string | undefined) ?? instance.storageType,
    allocatedStorage: (pending.AllocatedStorage as number | undefined) ?? instance.allocatedStorage,
    iops: (pending.Iops as number | undefined) ?? instance.iops,
    storageThroughput:
      (pending.StorageThroughput as number | undefined) ?? instance.storageThroughput,
    maxAllocatedStorage: instance.maxAllocatedStorage,
  };
}

function monitoringOf(database: DbInstanceDto | DbClusterDto): MonitoringUnit {
  return {
    databaseInsightsMode: database.databaseInsightsMode,
    performanceInsightsEnabled: database.performanceInsightsEnabled,
    performanceInsightsRetentionPeriod: database.performanceInsightsRetentionPeriod,
  };
}

function isAnySet(...values: unknown[]): boolean {
  return values.some((value) => value !== undefined);
}

function assertCommonUnits(
  id: string,
  input: Omit<ModifyInstanceInput | ModifyClusterInput, 'loaded'>,
  loaded: LoadedDatabase,
  current: DbInstanceDto | DbClusterDto,
): void {
  if (isAnySet(input.monitoring)) {
    assertLoadedState(`The monitoring settings of ${id}`, loaded.monitoring, monitoringOf(current));
  }
  if (isAnySet(input.backupRetentionPeriod, input.preferredBackupWindow)) {
    assertLoadedState(
      `The automated backups of ${id}`,
      loaded.hasBackups,
      current.backupRetentionPeriod > 0,
    );
  }
  if (isAnySet(input.masterPassword, input.manageMasterPassword)) {
    assertLoadedState(
      `The credentials management of ${id}`,
      loaded.hasManagedPassword,
      current.masterUserSecret !== null,
    );
  }
}

export function assertInstanceUnits(
  id: string,
  { loaded = {}, ...input }: ModifyInstanceInput,
  current: DbInstanceDto,
): void {
  const { storageType, allocatedStorage, iops, storageThroughput, maxAllocatedStorage } = input;
  if (isAnySet(storageType, allocatedStorage, iops, storageThroughput, maxAllocatedStorage)) {
    assertLoadedState(`The storage of ${id}`, loaded.storage, storageOf(current));
  }
  assertCommonUnits(id, input, loaded, current);
}

export function assertClusterUnits(
  id: string,
  { loaded = {}, ...input }: ModifyClusterInput,
  current: DbClusterDto,
): void {
  if (isAnySet(input.serverlessV2Scaling)) {
    assertLoadedState(`The capacity range of ${id}`, loaded.capacity, current.serverlessV2Scaling);
  }
  assertCommonUnits(id, input, loaded, current);
}
