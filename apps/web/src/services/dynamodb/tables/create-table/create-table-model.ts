import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import type { CreateTableInput, KeyType, TableClass } from '../../dynamodb-types';
import {
  DEFAULT_CAPACITY_VALUES,
  hasCapacityErrors,
  toCapacityUnits,
  validateCapacity,
  type CapacityErrors,
  type CapacityValues,
} from '../capacity/capacity-form';

const TABLE_NAME_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const MAX_KEY_NAME_LENGTH = 255;

export const TABLE_NAME_CONSTRAINT =
  'Between 3 and 255 characters, containing only letters, numbers, underscores (_), ' +
  'hyphens (-), and periods (.).';
export const KEY_NAME_CONSTRAINT = '1 to 255 characters and case-sensitive.';

export type SettingsMode = 'default' | 'customize';

export interface CreateTableValues {
  name: string;
  partitionKeyName: string;
  partitionKeyType: KeyType;
  sortKeyName: string;
  sortKeyType: KeyType;
  settingsMode: SettingsMode;
  tableClass: TableClass;
  capacity: CapacityValues;
  deletionProtection: boolean;
  tags: TagDraft[];
}

export interface CreateTableErrors {
  name?: string;
  partitionKeyName?: string;
  sortKeyName?: string;
  capacity: CapacityErrors;
  tagKeys: Array<string | null>;
}

export const NO_CREATE_TABLE_ERRORS: CreateTableErrors = { capacity: {}, tagKeys: [] };

export function createDefaultValues(): CreateTableValues {
  return {
    name: '',
    partitionKeyName: '',
    partitionKeyType: 'S',
    sortKeyName: '',
    sortKeyType: 'S',
    settingsMode: 'default',
    tableClass: 'STANDARD',
    capacity: DEFAULT_CAPACITY_VALUES,
    deletionProtection: false,
    tags: [],
  };
}

function validateTableName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Enter a table name.';
  }
  return TABLE_NAME_PATTERN.test(trimmed) ? undefined : TABLE_NAME_CONSTRAINT;
}

function validatePartitionKeyName(keyName: string): string | undefined {
  if (!keyName.trim()) {
    return 'Enter a partition key name.';
  }
  return keyName.length > MAX_KEY_NAME_LENGTH ? KEY_NAME_CONSTRAINT : undefined;
}

function validateSortKeyName(values: CreateTableValues): string | undefined {
  const sortKeyName = values.sortKeyName.trim();
  if (!sortKeyName) {
    return undefined;
  }
  if (values.sortKeyName.length > MAX_KEY_NAME_LENGTH) {
    return KEY_NAME_CONSTRAINT;
  }
  return sortKeyName === values.partitionKeyName.trim()
    ? 'The sort key must have a different name than the partition key.'
    : undefined;
}

export function validateCreateTable(values: CreateTableValues): CreateTableErrors {
  return {
    name: validateTableName(values.name),
    partitionKeyName: validatePartitionKeyName(values.partitionKeyName),
    sortKeyName: validateSortKeyName(values),
    capacity: values.settingsMode === 'customize' ? validateCapacity(values.capacity) : {},
    tagKeys: validateTags(values.tags),
  };
}

export function hasCreateTableErrors(errors: CreateTableErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.partitionKeyName !== undefined ||
    errors.sortKeyName !== undefined ||
    hasCapacityErrors(errors.capacity) ||
    errors.tagKeys.some((error) => error !== null)
  );
}

/** The POST body for valid values. Default settings ignore every customized field. */
export function buildCreateTableInput(values: CreateTableValues): CreateTableInput {
  const sortKeyName = values.sortKeyName.trim();
  const isCustomized = values.settingsMode === 'customize';
  const billingMode = isCustomized ? values.capacity.billingMode : 'PAY_PER_REQUEST';

  return {
    name: values.name.trim(),
    partitionKey: { name: values.partitionKeyName.trim(), type: values.partitionKeyType },
    ...(sortKeyName ? { sortKey: { name: sortKeyName, type: values.sortKeyType } } : {}),
    billingMode,
    ...(billingMode === 'PROVISIONED' ? toCapacityUnits(values.capacity) : {}),
    tableClass: isCustomized ? values.tableClass : 'STANDARD',
    deletionProtection: isCustomized && values.deletionProtection,
    tags: toTagMap(values.tags),
  };
}
