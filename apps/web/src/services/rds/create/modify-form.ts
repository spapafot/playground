import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import { isSameValue } from '../../../utils/changed-fields';
import { reapplyFields } from '../../../utils/edited-form';
import type { DbCluster, DbInstance } from '../rds-types';
import { reapplyIds } from '../reapply-ids';
import type { LoadedCluster, LoadedDatabase, LoadedInstance } from './create-types';
import type { DatabaseForm } from './database-form';
import { type DatabaseFormState, useDatabaseForm } from './use-database-form';

const CREDENTIALS_FIELDS = [
  'credentials',
  'secretKmsKeyId',
  'changePassword',
  'password',
  'confirmPassword',
] as const satisfies readonly (keyof DatabaseForm)[];

/** The fields that make sense only together. The API refuses a save when one changed elsewhere. */
const UNITS = [
  [
    'storageType',
    'allocatedStorage',
    'iops',
    'throughput',
    'storageAutoscaling',
    'maxAllocatedStorage',
  ],
  ['minCapacity', 'maxCapacity'],
  ['monitoringMode', 'performanceInsights', 'piRetention'],
  ['backupEnabled', 'backupRetention'],
  CREDENTIALS_FIELDS,
] as const satisfies readonly (readonly (keyof DatabaseForm)[])[];

/** The instance as it is after the modifications that wait for the maintenance window. */
export function withPendingValues(instance: DbInstance): DbInstance {
  const pending = instance.pendingModifiedValues;
  return {
    ...instance,
    instanceClass: String(pending.DBInstanceClass ?? instance.instanceClass),
    multiAZ: Boolean(pending.MultiAZ ?? instance.multiAZ),
    storageType: (pending.StorageType as string | undefined) ?? instance.storageType,
    allocatedStorage: (pending.AllocatedStorage as number | undefined) ?? instance.allocatedStorage,
    iops: (pending.Iops as number | undefined) ?? instance.iops,
    storageThroughput:
      (pending.StorageThroughput as number | undefined) ?? instance.storageThroughput,
  };
}

function loadedDatabase(database: DbInstance | DbCluster): LoadedDatabase {
  return {
    vpcSecurityGroupIds: database.securityGroups.map((group) => group.id),
    monitoring: {
      databaseInsightsMode: database.databaseInsightsMode,
      performanceInsightsEnabled: database.performanceInsightsEnabled,
      performanceInsightsRetentionPeriod: database.performanceInsightsRetentionPeriod,
    },
    hasBackups: database.backupRetentionPeriod > 0,
    hasManagedPassword: database.masterUserSecret !== null,
  };
}

/** `instance` comes from withPendingValues, like the values of the form. */
export function loadedInstance(instance: DbInstance): LoadedInstance {
  return {
    ...loadedDatabase(instance),
    storage: {
      storageType: instance.storageType,
      allocatedStorage: instance.allocatedStorage,
      iops: instance.iops,
      storageThroughput: instance.storageThroughput,
      maxAllocatedStorage: instance.maxAllocatedStorage,
    },
  };
}

export function loadedCluster(cluster: DbCluster): LoadedCluster {
  return { ...loadedDatabase(cluster), capacity: cluster.serverlessV2Scaling };
}

/** The user's changes on top of the new state, for a second save. */
export function reapplyDatabaseForm(
  opened: DatabaseForm,
  current: DatabaseForm,
  reopened: DatabaseForm,
): DatabaseForm {
  const values = reapplyFields(opened, current, reopened, UNITS);
  for (const list of ['securityGroupIds', 'logExports'] as const) {
    values[list] = reapplyIds(opened[list], current[list], reopened[list]);
  }
  // A new window means nothing without backups, so it takes the backups of the form along
  if (!reopened.backupEnabled && !isSameValue(opened.backupWindow, current.backupWindow)) {
    values.backupEnabled = current.backupEnabled;
    values.backupRetention = current.backupRetention;
  }
  // RDS takes no password while Secrets Manager manages it
  if (reopened.credentials === 'secrets-manager') {
    for (const field of CREDENTIALS_FIELDS) Object.assign(values, { [field]: reopened[field] });
  }
  return values;
}

interface ModifyForm<Database> extends DatabaseFormState {
  /** The database that the form was opened with, or the new one after a refused save. */
  database: Database;
  /** The values of the fields before the user changed them. A save sends the difference. */
  opened: DatabaseForm;
  hasChanged: boolean;
  /** True when the typed password was dropped, because Secrets Manager manages it now. */
  hasLostPassword: boolean;
  /** For the onError of the save: answers whether the database was changed elsewhere. */
  reloadAfter: (error: ApiError) => boolean;
}

/** The form of a Modify page, which goes on from the new state after a refused save. */
export function useModifyForm<Database>(
  queryKey: QueryKey,
  openedWith: Database,
  toForm: (database: Database) => DatabaseForm,
): ModifyForm<Database> {
  const { state: database, hasChanged, reloadAfter } = useLoadedState(queryKey, openedWith);
  const [opened, setOpened] = useState(() => toForm(openedWith));
  const [hasLostPassword, setHasLostPassword] = useState(false);
  const state = useDatabaseForm(() => opened);

  function takeOver(newDatabase: Database): void {
    const reopened = toForm(newDatabase);
    const values = reapplyDatabaseForm(opened, state.form, reopened);
    setHasLostPassword((hasLost) => hasLost || (state.form.changePassword && !values.password));
    setOpened(reopened);
    state.replace(values);
  }

  return {
    ...state,
    database,
    opened,
    hasChanged,
    hasLostPassword,
    reloadAfter: (error) => reloadAfter(error, takeOver),
  };
}
