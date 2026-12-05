import { isAuroraEngine } from '../rds-format';
import { STORAGE_TYPES } from './create-format';
import { useStorageOptions, useValidModifications } from './create-queries';
import type { ValidStorage, ValueRange } from './create-types';
import { type DatabaseForm, type StorageLimits, storageLimitsFromOption } from './database-form';

export interface StorageChoices {
  storageTypes: string[];
  limits: StorageLimits | null;
}

/** The storage types and limits the chosen engine version and class offer (Create). */
export function useCreateStorageLimits(form: DatabaseForm): StorageChoices {
  const instanceClass = isAuroraEngine(form.engine) ? '' : form.instanceClass;
  const options = useStorageOptions(form.engine, form.engineVersion, instanceClass);
  const known = (options.data ?? []).filter((option) => option.storageType in STORAGE_TYPES);
  return {
    storageTypes: known.map((option) => option.storageType),
    limits: storageLimitsFromOption(
      known.find((option) => option.storageType === form.storageType),
    ),
  };
}

function bounds(ranges: ValueRange[]): { from: number; to: number } | null {
  const froms = ranges.flatMap((range) => (range.from === null ? [] : [range.from]));
  const tos = ranges.flatMap((range) => (range.to === null ? [] : [range.to]));
  if (froms.length === 0 || tos.length === 0) return null;
  return { from: Math.min(...froms), to: Math.max(...tos) };
}

function limitsFromValid(storage: ValidStorage | undefined): StorageLimits | null {
  if (!storage) return null;
  const ratio = storage.iopsToStorageRatio;
  return {
    sizeRanges: storage.sizeRanges.flatMap((range) =>
      range.from === null || range.to === null ? [] : [{ from: range.from, to: range.to }],
    ),
    supportsIops: storage.iopsRanges.length > 0,
    iops: bounds(storage.iopsRanges),
    iopsPerGib:
      ratio && ratio.from !== null && ratio.to !== null ? { from: ratio.from, to: ratio.to } : null,
    supportsThroughput: storage.throughputRanges.length > 0,
    throughput: bounds(storage.throughputRanges),
    supportsStorageAutoscaling: storage.supportsStorageAutoscaling,
  };
}

/** What Modify may change the storage to (DescribeValidDBInstanceModifications). */
export function useModifyStorageLimits(id: string, form: DatabaseForm): StorageChoices {
  const valid = useValidModifications(id);
  const known = (valid.data ?? []).filter((storage) => storage.storageType in STORAGE_TYPES);
  return {
    storageTypes: known.map((storage) => storage.storageType),
    limits: limitsFromValid(known.find((storage) => storage.storageType === form.storageType)),
  };
}
