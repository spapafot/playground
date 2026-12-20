import { getJsonErrorText } from '../../../../utils/json';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import type { CreateTableInput, KeyAttribute, KeyType, TableClass } from '../../dynamodb-types';
import {
  draftKeyAttributes,
  toGlobalIndexInput,
  toLocalIndexInput,
  type IndexContext,
  type IndexDraft,
} from '../../indexes/index-form';
import {
  DEFAULT_ENCRYPTION_DRAFT,
  toEncryptionInput,
  validateEncryption,
  type EncryptionDraft,
} from '../encryption/encryption-form';
import {
  DEFAULT_WARM_THROUGHPUT_DRAFT,
  hasWarmThroughputErrors,
  toWarmThroughputInput,
  validateWarmThroughput,
  type WarmThroughputDraft,
  type WarmThroughputErrors,
} from '../warm-throughput/warm-throughput-form';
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
// DynamoDB's limit for one resource-based policy
const MAX_POLICY_BYTES = 20 * 1024;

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
  indexes: IndexDraft[];
  encryption: EncryptionDraft;
  isWarmThroughputIncreased: boolean;
  warmThroughput: WarmThroughputDraft;
  resourcePolicy: string;
}

export interface CreateTableErrors {
  name?: string;
  partitionKeyName?: string;
  sortKeyName?: string;
  capacity: CapacityErrors;
  tagKeys: Array<string | null>;
  indexes?: string;
  kmsKeyId?: string;
  warmThroughput: WarmThroughputErrors;
  resourcePolicy?: string;
}

export const NO_CREATE_TABLE_ERRORS: CreateTableErrors = {
  capacity: {},
  tagKeys: [],
  warmThroughput: {},
};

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
    indexes: [],
    encryption: DEFAULT_ENCRYPTION_DRAFT,
    isWarmThroughputIncreased: false,
    warmThroughput: DEFAULT_WARM_THROUGHPUT_DRAFT,
    resourcePolicy: '',
  };
}

function tableKey(name: string, type: KeyType): KeyAttribute | null {
  const trimmed = name.trim();
  return trimmed ? { name: trimmed, type } : null;
}

/** The table keys and the other drafted indexes, which a new index is checked against. */
export function indexContextFor(values: CreateTableValues, editedIndex?: IndexDraft): IndexContext {
  const partitionKey = tableKey(values.partitionKeyName, values.partitionKeyType);
  const sortKey = tableKey(values.sortKeyName, values.sortKeyType);
  const otherIndexes = values.indexes.filter((index) => index !== editedIndex);
  return {
    partitionKey,
    sortKey,
    keyAttributes: [
      ...(partitionKey ? [partitionKey] : []),
      ...(sortKey ? [sortKey] : []),
      ...draftKeyAttributes(otherIndexes),
    ],
    takenIndexNames: otherIndexes.map((index) => index.name.trim()),
  };
}

/** Indexes drafted before the keys changed can stop fitting the table. */
function validateIndexes(values: CreateTableValues): string | undefined {
  const hasLocalIndexes = values.indexes.some((index) => index.kind === 'LSI');
  if (hasLocalIndexes && !values.sortKeyName.trim()) {
    return 'Local secondary indexes need a table with a sort key. Add a sort key or delete them.';
  }
  return undefined;
}

export function validatePolicyText(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) {
    return undefined;
  }
  // The untrimmed text, so the position matches the one the editor shows
  const jsonError = getJsonErrorText(text);
  if (jsonError) {
    return jsonError;
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return 'The policy must be a JSON object.';
  }
  return new TextEncoder().encode(trimmed).length > MAX_POLICY_BYTES
    ? 'A resource-based policy can be at most 20 KB.'
    : undefined;
}

export function validateTableName(name: string): string | undefined {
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
    ...validateCustomizedSettings(values),
  };
}

function validateCustomizedSettings(
  values: CreateTableValues,
): Pick<CreateTableErrors, 'indexes' | 'kmsKeyId' | 'warmThroughput' | 'resourcePolicy'> {
  if (values.settingsMode !== 'customize') {
    return { warmThroughput: {} };
  }
  return {
    indexes: validateIndexes(values),
    kmsKeyId: validateEncryption(values.encryption),
    warmThroughput: values.isWarmThroughputIncreased
      ? validateWarmThroughput(values.warmThroughput)
      : {},
    resourcePolicy: validatePolicyText(values.resourcePolicy),
  };
}

export function hasCreateTableErrors(errors: CreateTableErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.partitionKeyName !== undefined ||
    errors.sortKeyName !== undefined ||
    hasCapacityErrors(errors.capacity) ||
    errors.tagKeys.some((error) => error !== null) ||
    errors.indexes !== undefined ||
    errors.kmsKeyId !== undefined ||
    hasWarmThroughputErrors(errors.warmThroughput) ||
    errors.resourcePolicy !== undefined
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
    globalIndexes: isCustomized
      ? values.indexes.filter((index) => index.kind === 'GSI').map(toGlobalIndexInput)
      : [],
    localIndexes: isCustomized
      ? values.indexes.filter((index) => index.kind === 'LSI').map(toLocalIndexInput)
      : [],
    encryption: isCustomized ? toEncryptionInput(values.encryption) : { type: 'AWS_OWNED' },
    ...(isCustomized && values.isWarmThroughputIncreased
      ? { warmThroughput: toWarmThroughputInput(values.warmThroughput) }
      : {}),
    ...(isCustomized && values.resourcePolicy.trim()
      ? { resourcePolicy: values.resourcePolicy.trim() }
      : {}),
  };
}
