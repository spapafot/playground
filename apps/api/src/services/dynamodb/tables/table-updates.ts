import type {
  BillingMode,
  SSESpecification,
  StreamViewType,
  TableDescription,
  Tag,
  UpdateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import { billingModeOf } from '../dynamodb-common.js';
import { invalidInput } from '../dynamodb-errors.js';
import type { EncryptionType, TableClass } from './table-mappers.js';

export interface EncryptionInput {
  type: EncryptionType;
  /** Required for CUSTOMER_MANAGED: a key ID, key ARN or alias. */
  kmsKeyId?: string;
}

export interface WarmThroughputInput {
  readUnitsPerSecond: number;
  writeUnitsPerSecond: number;
}

export interface IndexWarmThroughputInput extends WarmThroughputInput {
  indexName: string;
}

export interface UpdateTableInput {
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
  deletionProtection?: boolean;
  tableClass?: TableClass;
  encryption?: EncryptionInput;
  warmThroughput?: WarmThroughputInput;
  /** Warm throughput of global indexes, sent in the same UpdateTable as the table's. */
  indexWarmThroughput?: IndexWarmThroughputInput[];
  stream?: { enabled: boolean; viewType?: StreamViewType };
}

type TableUpdate = Omit<UpdateTableCommandInput, 'TableName'>;

/** The tags to add or change and the keys to remove to get from current to desired. */
export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): { tagsToSet: Tag[]; keysToRemove: string[] } {
  return {
    tagsToSet: Object.entries(desired)
      .filter(([key, value]) => current[key] !== value)
      .map(([key, value]) => ({ Key: key, Value: value })),
    keysToRemove: Object.keys(current).filter((key) => !(key in desired)),
  };
}

export function haveSameTags(
  first: Record<string, string>,
  second: Record<string, string>,
): boolean {
  const firstKeys = Object.keys(first);
  return (
    firstKeys.length === Object.keys(second).length &&
    firstKeys.every((key) => second[key] === first[key])
  );
}

function addCapacityUpdate(
  update: TableUpdate,
  description: TableDescription,
  input: UpdateTableInput,
): void {
  const currentMode = billingModeOf(description);
  const targetMode = input.billingMode ?? currentMode;
  if (targetMode === 'PAY_PER_REQUEST' && currentMode !== 'PAY_PER_REQUEST') {
    update.BillingMode = 'PAY_PER_REQUEST';
  }
  if (targetMode !== 'PROVISIONED') return;

  const current = description.ProvisionedThroughput;
  const readCapacity = input.readCapacity ?? current?.ReadCapacityUnits ?? 0;
  const writeCapacity = input.writeCapacity ?? current?.WriteCapacityUnits ?? 0;
  const isModeChange = currentMode !== 'PROVISIONED';
  const isCapacityChange =
    readCapacity !== current?.ReadCapacityUnits || writeCapacity !== current?.WriteCapacityUnits;
  if (!isModeChange && !isCapacityChange) return;
  if (readCapacity < 1 || writeCapacity < 1) {
    throw invalidInput('Provisioned capacity needs read and write capacity units of at least 1.');
  }
  const throughput = { ReadCapacityUnits: readCapacity, WriteCapacityUnits: writeCapacity };
  update.ProvisionedThroughput = throughput;
  if (!isModeChange) return;
  update.BillingMode = 'PROVISIONED';
  // Global indexes need capacity of their own once the table leaves on-demand
  const indexes = description.GlobalSecondaryIndexes ?? [];
  if (indexes.length > 0) {
    update.GlobalSecondaryIndexUpdates = indexes.map((index) => ({
      Update: { IndexName: index.IndexName, ProvisionedThroughput: throughput },
    }));
  }
}

/** The SSESpecification that moves the table to the wanted key, or null when it already uses it. */
export function buildSseUpdate(
  description: TableDescription,
  currentType: EncryptionType,
  wanted: EncryptionInput,
): SSESpecification | null {
  if (wanted.type === 'AWS_OWNED') {
    return currentType === 'AWS_OWNED' ? null : { Enabled: false };
  }
  if (wanted.type === 'AWS_MANAGED') {
    return currentType === 'AWS_MANAGED' ? null : { Enabled: true, SSEType: 'KMS' };
  }
  if (!wanted.kmsKeyId) throw invalidInput('Choose an AWS KMS key.');
  const isSameKey =
    currentType === 'CUSTOMER_MANAGED' &&
    description.SSEDescription?.KMSMasterKeyArn === wanted.kmsKeyId;
  return isSameKey ? null : { Enabled: true, SSEType: 'KMS', KMSMasterKeyId: wanted.kmsKeyId };
}

function addStreamUpdate(
  update: TableUpdate,
  description: TableDescription,
  wanted: NonNullable<UpdateTableInput['stream']>,
): void {
  const current = description.StreamSpecification;
  const isEnabled = current?.StreamEnabled ?? false;
  if (!wanted.enabled) {
    if (isEnabled) update.StreamSpecification = { StreamEnabled: false };
    return;
  }
  if (!wanted.viewType) throw invalidInput('Choose a view type for the stream.');
  if (isEnabled && current?.StreamViewType === wanted.viewType) return;
  // DynamoDB refuses a second stream; the view type of an enabled one cannot change
  if (isEnabled) throw invalidInput('Turn off the stream before you choose another view type.');
  update.StreamSpecification = { StreamEnabled: true, StreamViewType: wanted.viewType };
}

function differsFrom(
  wanted: WarmThroughputInput,
  current: { ReadUnitsPerSecond?: number; WriteUnitsPerSecond?: number } | undefined,
): boolean {
  return (
    wanted.readUnitsPerSecond !== current?.ReadUnitsPerSecond ||
    wanted.writeUnitsPerSecond !== current.WriteUnitsPerSecond
  );
}

function addIndexWarmThroughputUpdates(
  update: TableUpdate,
  description: TableDescription,
  input: UpdateTableInput,
): void {
  const indexes = description.GlobalSecondaryIndexes ?? [];
  const changed = (input.indexWarmThroughput ?? []).filter((wanted) => {
    const index = indexes.find((candidate) => candidate.IndexName === wanted.indexName);
    if (!index) throw invalidInput(`The table has no global index named ${wanted.indexName}.`);
    return differsFrom(wanted, index.WarmThroughput);
  });
  if (changed.length === 0) return;
  update.GlobalSecondaryIndexUpdates = changed.map((wanted) => ({
    Update: {
      IndexName: wanted.indexName,
      WarmThroughput: {
        ReadUnitsPerSecond: wanted.readUnitsPerSecond,
        WriteUnitsPerSecond: wanted.writeUnitsPerSecond,
      },
    },
  }));
}

/**
 * The UpdateTable parameters that change something, or null; DynamoDB rejects no-op throughput
 * updates. currentEncryption is the table's key type, which only KMS can tell.
 */
export function buildTableUpdate(
  description: TableDescription,
  input: UpdateTableInput,
  currentEncryption: EncryptionType = 'AWS_OWNED',
): TableUpdate | null {
  const update: TableUpdate = {};
  if (
    input.deletionProtection !== undefined &&
    input.deletionProtection !== (description.DeletionProtectionEnabled ?? false)
  ) {
    update.DeletionProtectionEnabled = input.deletionProtection;
  }
  addCapacityUpdate(update, description, input);

  const currentClass = description.TableClassSummary?.TableClass ?? 'STANDARD';
  if (input.tableClass && input.tableClass !== currentClass) {
    update.TableClass = input.tableClass;
  }
  if (input.encryption) {
    const sse = buildSseUpdate(description, currentEncryption, input.encryption);
    if (sse) update.SSESpecification = sse;
  }
  const warm = input.warmThroughput;
  if (warm && differsFrom(warm, description.WarmThroughput)) {
    update.WarmThroughput = {
      ReadUnitsPerSecond: warm.readUnitsPerSecond,
      WriteUnitsPerSecond: warm.writeUnitsPerSecond,
    };
  }
  if (input.indexWarmThroughput) addIndexWarmThroughputUpdates(update, description, input);
  if (input.stream) addStreamUpdate(update, description, input.stream);
  return Object.keys(update).length > 0 ? update : null;
}
