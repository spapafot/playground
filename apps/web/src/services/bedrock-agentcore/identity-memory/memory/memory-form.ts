import { another, named, type Rebased, rebaseForm } from '../../components/rebase-form';
import {
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
} from '../../components/service-role';
import { STRATEGY_TYPE_LABELS } from '../identity-memory-format';
import {
  type CreateMemoryInput,
  type Memory,
  MEMORY_STRATEGY_TYPES,
  type MemoryStrategyInput,
  type MemoryStrategyType,
  type UpdateMemoryInput,
} from '../identity-memory-types';

export const MIN_EVENT_EXPIRY_DAYS = 7;
export const MAX_EVENT_EXPIRY_DAYS = 365;
export const DEFAULT_EVENT_EXPIRY_DAYS = '90';
const MAX_DESCRIPTION_LENGTH = 4096;
// The emulator's patterns for memory and strategy names and for namespaces
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const NAMESPACE_PATTERN = /^[a-zA-Z0-9\-_/]*(\{[a-zA-Z][a-zA-Z0-9]*\}[a-zA-Z0-9\-_/]*)*$/;

export const NAME_CONSTRAINT =
  'Start with a letter. Up to 48 letters, numbers and underscores (_).';
export const EXPIRY_CONSTRAINT = `Between ${MIN_EVENT_EXPIRY_DAYS} and ${MAX_EVENT_EXPIRY_DAYS} days.`;
export const NAMESPACE_CONSTRAINT =
  'Letters, numbers, - _ / and the variables {actorId}, {sessionId} and {memoryStrategyId}.';
export const KEEP_NAMESPACE_ERROR = 'A namespace can be changed but not removed.';
export const KEEP_DESCRIPTION_ERROR = 'A description can be changed but not removed.';
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreMemoryExecutionRole';

const ACTOR_NAMESPACE = '/strategies/{memoryStrategyId}/actors/{actorId}';

export const DEFAULT_NAMESPACES: Readonly<Record<MemoryStrategyType, string>> = {
  SEMANTIC: ACTOR_NAMESPACE,
  SUMMARIZATION: `${ACTOR_NAMESPACE}/sessions/{sessionId}`,
  USER_PREFERENCE: ACTOR_NAMESPACE,
};

const DEFAULT_STRATEGY_NAMES: Readonly<Record<MemoryStrategyType, string>> = {
  SEMANTIC: 'SemanticMemory',
  SUMMARIZATION: 'SummaryMemory',
  USER_PREFERENCE: 'UserPreferenceMemory',
};

export const STRATEGY_TYPE_OPTIONS = MEMORY_STRATEGY_TYPES.map((type) => ({
  value: type,
  label: STRATEGY_TYPE_LABELS[type],
}));

/** One row of the strategy editor; existing rows keep their id, type and name. */
export interface StrategyRow {
  key: string;
  existingId: string | null;
  type: MemoryStrategyType;
  name: string;
  namespace: string;
  description: string;
}

export interface MemoryFormValues {
  name: string;
  description: string;
  eventExpiryDays: string;
  strategies: StrategyRow[];
  useExecutionRole: boolean;
  serviceRole: ServiceRoleChoice;
}

export interface StrategyRowErrors {
  name?: string;
  namespace?: string;
  description?: string;
}

export interface MemoryFormErrors {
  name?: string;
  description?: string;
  eventExpiryDays?: string;
  serviceRole?: string;
  strategies: Record<string, StrategyRowErrors>;
}

let nextRowKey = 0;

function rowKey(): string {
  nextRowKey += 1;
  return `strategy-${nextRowKey}`;
}

function isStrategyType(type: string | null): type is MemoryStrategyType {
  return MEMORY_STRATEGY_TYPES.some((candidate) => candidate === type);
}

/** A new row of the type with its default name (numbered when taken) and namespace. */
export function newStrategyRow(
  type: MemoryStrategyType,
  rows: readonly StrategyRow[],
): StrategyRow {
  const baseName = DEFAULT_STRATEGY_NAMES[type];
  const taken = new Set(rows.map((row) => row.name));
  let name = baseName;
  for (let index = 2; taken.has(name); index += 1) name = `${baseName}${index}`;
  return {
    key: rowKey(),
    existingId: null,
    type,
    name,
    namespace: DEFAULT_NAMESPACES[type],
    description: '',
  };
}

/** A different type gives a still untouched new row the new type's name and namespace. */
export function changeRowType(
  row: StrategyRow,
  type: MemoryStrategyType,
  rows: readonly StrategyRow[],
): StrategyRow {
  const fresh = newStrategyRow(
    type,
    rows.filter((other) => other.key !== row.key),
  );
  // "SemanticMemory" and "SemanticMemory2" are defaults the user has not changed
  const hasDefaultName = new RegExp(`^${DEFAULT_STRATEGY_NAMES[row.type]}\\d*$`).test(row.name);
  return {
    ...row,
    type,
    name: hasDefaultName ? fresh.name : row.name,
    namespace: row.namespace === DEFAULT_NAMESPACES[row.type] ? fresh.namespace : row.namespace,
  };
}

export function initialCreateValues(roleName: string): MemoryFormValues {
  return {
    name: '',
    description: '',
    eventExpiryDays: DEFAULT_EVENT_EXPIRY_DAYS,
    strategies: [],
    useExecutionRole: false,
    serviceRole: { mode: 'new', roleName },
  };
}

type MemoryStrategy = Memory['strategies'][number];

function isEditable(strategy: MemoryStrategy): boolean {
  return isStrategyType(strategy.type) && strategy.status !== 'DELETING';
}

function storedStrategyRow(strategy: MemoryStrategy): StrategyRow {
  return {
    key: strategy.id,
    existingId: strategy.id,
    type: strategy.type as MemoryStrategyType,
    name: strategy.name,
    namespace: strategy.namespaces[0] ?? '',
    description: strategy.description ?? '',
  };
}

/** The edit form starts from the memory; custom and episodic strategies cannot be edited. */
export function valuesFromMemory(memory: Memory): MemoryFormValues {
  return {
    name: memory.name,
    description: memory.description ?? '',
    eventExpiryDays: memory.eventExpiryDays === null ? '' : String(memory.eventExpiryDays),
    strategies: memory.strategies.filter(isEditable).map(storedStrategyRow),
    useExecutionRole: false,
    serviceRole: { mode: 'existing', roleArn: memory.executionRoleArn },
  };
}

/** The strategies of the memory that have no row, because the form cannot change them. */
export function uneditableStrategyNames(memory: Memory): string[] {
  return memory.strategies
    .filter((strategy) => !isStrategyType(strategy.type) && strategy.status !== 'DELETING')
    .map((strategy) => strategy.name);
}

/** One strategy with the user's changes; null when nothing is left of it. */
function rebaseStrategyRow(
  opened: StrategyRow | undefined,
  edited: StrategyRow | undefined,
  stored: StrategyRow | undefined,
): Rebased<StrategyRow> | null {
  if (!opened) return stored ? { values: stored, replaced: [] } : null;
  if (!edited) return null;
  if (stored) {
    return rebaseForm(opened, edited, stored, {
      namespace: (namespace) => `${named('Namespace')(namespace)} of strategy ${stored.name}`,
      description: (text) => `${another('description')(text)} of strategy ${stored.name}`,
    });
  }
  const isUnchanged =
    opened.namespace === edited.namespace && opened.description === edited.description;
  if (isUnchanged) return null;
  // Deleted elsewhere: the user's strategy stays in the form as one to add
  return { values: { ...edited, existingId: null }, replaced: [`no strategy ${edited.name}`] };
}

/** The user's changes on top of a memory that was changed elsewhere while the form was open. */
export function rebaseMemoryValues(
  opened: Memory,
  edited: MemoryFormValues,
  stored: Memory,
): Rebased<MemoryFormValues> {
  const openedValues = valuesFromMemory(opened);
  const storedValues = valuesFromMemory(stored);
  const memory = rebaseForm(openedValues, edited, storedValues, {
    description: another('description'),
    eventExpiryDays: (days) => `Short-term memory (raw event) expiration ${days}`,
  });
  const rowOf = (rows: readonly StrategyRow[], id: string) => rows.find(({ key }) => key === id);
  const ids = new Set(
    [...storedValues.strategies, ...openedValues.strategies].map((row) => row.key),
  );
  const rows = [...ids].flatMap((id) => {
    const row = rebaseStrategyRow(
      rowOf(openedValues.strategies, id),
      rowOf(edited.strategies, id),
      rowOf(storedValues.strategies, id),
    );
    return row ?? [];
  });
  const added = edited.strategies.filter((row) => !ids.has(row.key));
  return {
    values: { ...memory.values, strategies: [...rows.map(({ values }) => values), ...added] },
    replaced: [...memory.replaced, ...rows.flatMap(({ replaced }) => replaced)],
  };
}

function namespaceError(row: StrategyRow, original?: MemoryStrategy): string | undefined {
  const namespace = row.namespace.trim();
  const stored = original?.namespaces[0] ?? '';
  if (namespace === stored) return undefined;
  if (!namespace && original) return KEEP_NAMESPACE_ERROR;
  return NAMESPACE_PATTERN.test(namespace) ? undefined : NAMESPACE_CONSTRAINT;
}

function validateRow(row: StrategyRow, original: MemoryStrategy | undefined): StrategyRowErrors {
  const errors: StrategyRowErrors = {};
  if (!row.existingId) {
    if (!row.name) errors.name = 'Enter a strategy name.';
    else if (!NAME_PATTERN.test(row.name)) errors.name = NAME_CONSTRAINT;
  }
  errors.namespace = namespaceError(row, original);
  if (row.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Use at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  } else if (original?.description && !row.description) {
    errors.description = KEEP_DESCRIPTION_ERROR;
  }
  return errors;
}

function expiryError(text: string): string | undefined {
  const days = Number(text);
  if (!text.trim() || !Number.isInteger(days)) return 'Enter a whole number of days.';
  if (days < MIN_EVENT_EXPIRY_DAYS || days > MAX_EVENT_EXPIRY_DAYS) return EXPIRY_CONSTRAINT;
  return undefined;
}

/** `memory` is the memory being edited; without it the form creates one. */
export function validateMemoryForm(values: MemoryFormValues, memory?: Memory): MemoryFormErrors {
  const errors: MemoryFormErrors = { strategies: {} };
  if (!memory) {
    if (!values.name) errors.name = 'Enter a name.';
    else if (!NAME_PATTERN.test(values.name)) errors.name = NAME_CONSTRAINT;
    if (values.useExecutionRole) {
      errors.serviceRole = serviceRoleError(values.serviceRole) ?? undefined;
    }
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Use at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  } else if (memory?.description && !values.description) {
    errors.description = KEEP_DESCRIPTION_ERROR;
  }
  if (!memory || values.eventExpiryDays !== valuesFromMemory(memory).eventExpiryDays) {
    errors.eventExpiryDays = expiryError(values.eventExpiryDays);
  }
  for (const row of values.strategies) {
    const original = memory?.strategies.find((strategy) => strategy.id === row.existingId);
    const rowErrors = validateRow(row, original);
    if (Object.values(rowErrors).some(Boolean)) errors.strategies[row.key] = rowErrors;
  }
  return errors;
}

export function hasMemoryFormErrors(errors: MemoryFormErrors): boolean {
  return (
    Boolean(errors.name || errors.description || errors.eventExpiryDays || errors.serviceRole) ||
    Object.keys(errors.strategies).length > 0
  );
}

function toStrategyInput(row: StrategyRow): MemoryStrategyInput {
  const namespace = row.namespace.trim();
  return {
    type: row.type,
    name: row.name,
    ...(row.description ? { description: row.description } : {}),
    ...(namespace ? { namespaces: [namespace] } : {}),
  };
}

export function toCreateMemoryInput(
  values: MemoryFormValues,
): WithOptionalRole<CreateMemoryInput, 'executionRoleArn'> {
  return {
    name: values.name,
    ...(values.description ? { description: values.description } : {}),
    eventExpiryDays: Number(values.eventExpiryDays),
    ...(values.useExecutionRole ? { role: values.serviceRole } : {}),
    strategies: values.strategies.map(toStrategyInput),
  };
}

/** The changes against the memory: new rows are added, removed rows deleted, edited rows modified. */
export function toUpdateMemoryInput(values: MemoryFormValues, memory: Memory): UpdateMemoryInput {
  const input: UpdateMemoryInput = {};
  if (values.description && values.description !== (memory.description ?? '')) {
    input.description = values.description;
  }
  if (values.eventExpiryDays !== valuesFromMemory(memory).eventExpiryDays) {
    input.eventExpiryDays = Number(values.eventExpiryDays);
  }
  const added = values.strategies.filter((row) => !row.existingId).map(toStrategyInput);
  const modified = values.strategies.flatMap((row) => {
    const original = memory.strategies.find((strategy) => strategy.id === row.existingId);
    if (!original) return [];
    const namespace = row.namespace.trim();
    const descriptionChanged = row.description !== (original.description ?? '');
    const namespaceChanged = namespace !== (original.namespaces[0] ?? '');
    if (!descriptionChanged && !namespaceChanged) return [];
    return [
      {
        id: original.id,
        ...(descriptionChanged ? { description: row.description } : {}),
        ...(namespaceChanged ? { namespaces: [namespace] } : {}),
        loaded: { description: original.description, namespaces: original.namespaces },
      },
    ];
  });
  const keptIds = new Set(values.strategies.map((row) => row.existingId));
  const deleted = memory.strategies
    .filter((strategy) => isEditable(strategy) && !keptIds.has(strategy.id))
    .map((strategy) => strategy.id);
  if (added.length > 0) input.addStrategies = added;
  if (modified.length > 0) input.modifyStrategies = modified;
  if (deleted.length > 0) input.deleteStrategyIds = deleted;
  return input;
}
