import type {
  DistanceFunction,
  GlobalIndexInput,
  IndexProjectionInput,
  KeyAttribute,
  KeyType,
  LocalIndexInput,
  ProjectionType,
  VectorIndexInput,
} from '../dynamodb-types';

const INDEX_NAME_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const MAX_KEY_NAME_LENGTH = 255;
const MAX_PROJECTED_ATTRIBUTES = 100;
const MIN_DIMENSIONS = 1;
export const MAX_DIMENSIONS = 4096;

export const INDEX_NAME_CONSTRAINT =
  'Between 3 and 255 characters, containing only letters, numbers, underscores (_), ' +
  'hyphens (-), and periods (.).';

export type IndexKind = 'GSI' | 'LSI';

/** One index while it is edited: key names and projected attributes stay text. */
export interface IndexDraft {
  kind: IndexKind;
  name: string;
  /** Global indexes only; local indexes share the table's partition key. */
  partitionKeyName: string;
  partitionKeyType: KeyType;
  sortKeyName: string;
  sortKeyType: KeyType;
  projectionType: ProjectionType;
  /** Comma-separated attribute names for an INCLUDE projection. */
  nonKeyAttributes: string;
}

export interface IndexDraftErrors {
  name?: string;
  partitionKeyName?: string;
  sortKeyName?: string;
  nonKeyAttributes?: string;
}

/** The table's keys and the names already taken, which an index is checked against. */
export interface IndexContext {
  partitionKey: KeyAttribute | null;
  sortKey: KeyAttribute | null;
  /** Every attribute already used as a key, with its type. */
  keyAttributes: KeyAttribute[];
  takenIndexNames: string[];
}

export function createIndexDraft(kind: IndexKind): IndexDraft {
  return {
    kind,
    name: '',
    partitionKeyName: '',
    partitionKeyType: 'S',
    sortKeyName: '',
    sortKeyType: 'S',
    projectionType: 'ALL',
    nonKeyAttributes: '',
  };
}

/** "<partition>-<sort>-index", the name the console suggests from the keys. */
export function suggestIndexName(draft: IndexDraft, tablePartitionKey: string): string {
  const partitionKeyName = draft.kind === 'LSI' ? tablePartitionKey : draft.partitionKeyName;
  const parts = [partitionKeyName.trim(), draft.sortKeyName.trim()].filter(Boolean);
  return parts.length > 0 ? `${parts.join('-')}-index` : '';
}

export function parseAttributeNames(text: string): string[] {
  const names = text
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

function validateKeyType(
  keyName: string,
  keyType: KeyType,
  context: IndexContext,
): string | undefined {
  const existing = context.keyAttributes.find((attribute) => attribute.name === keyName);
  return existing && existing.type !== keyType
    ? `${keyName} is already a key of another type. Use the same type.`
    : undefined;
}

function validateKeyName(
  keyName: string,
  keyType: KeyType,
  context: IndexContext,
  missingText: string,
): string | undefined {
  if (!keyName) {
    return missingText;
  }
  if (keyName.length > MAX_KEY_NAME_LENGTH) {
    return 'Key names have 1 to 255 characters.';
  }
  return validateKeyType(keyName, keyType, context);
}

function validateIndexName(name: string, context: IndexContext): string | undefined {
  if (!name) {
    return 'Enter an index name.';
  }
  if (!INDEX_NAME_PATTERN.test(name)) {
    return INDEX_NAME_CONSTRAINT;
  }
  return context.takenIndexNames.includes(name)
    ? `An index named ${name} already exists. Enter another name.`
    : undefined;
}

function validateProjection(draft: IndexDraft): string | undefined {
  if (draft.projectionType !== 'INCLUDE') {
    return undefined;
  }
  const names = parseAttributeNames(draft.nonKeyAttributes);
  if (names.length === 0) {
    return 'Enter at least one attribute to project.';
  }
  return names.length > MAX_PROJECTED_ATTRIBUTES
    ? `You can project up to ${MAX_PROJECTED_ATTRIBUTES} attributes.`
    : undefined;
}

function validateSortKey(draft: IndexDraft, context: IndexContext): string | undefined {
  const sortKeyName = draft.sortKeyName.trim();
  if (draft.kind === 'LSI') {
    const error = validateKeyName(sortKeyName, draft.sortKeyType, context, 'Enter a sort key.');
    if (error) {
      return error;
    }
    return sortKeyName === context.partitionKey?.name
      ? "The sort key must differ from the table's partition key."
      : undefined;
  }
  if (!sortKeyName) {
    return undefined;
  }
  if (sortKeyName === draft.partitionKeyName.trim()) {
    return 'The sort key must differ from the partition key.';
  }
  return validateKeyName(sortKeyName, draft.sortKeyType, context, '');
}

export function validateIndexDraft(draft: IndexDraft, context: IndexContext): IndexDraftErrors {
  const isGlobal = draft.kind === 'GSI';
  return {
    name: validateIndexName(draft.name.trim(), context),
    partitionKeyName: isGlobal
      ? validateKeyName(
          draft.partitionKeyName.trim(),
          draft.partitionKeyType,
          context,
          'Enter a partition key.',
        )
      : undefined,
    sortKeyName:
      !isGlobal && !context.sortKey
        ? 'Local indexes need a table with a sort key.'
        : validateSortKey(draft, context),
    nonKeyAttributes: validateProjection(draft),
  };
}

export function hasIndexDraftErrors(errors: IndexDraftErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toProjection(draft: IndexDraft): IndexProjectionInput {
  return {
    projectionType: draft.projectionType,
    nonKeyAttributes:
      draft.projectionType === 'INCLUDE' ? parseAttributeNames(draft.nonKeyAttributes) : [],
  };
}

function toSortKey(draft: IndexDraft): KeyAttribute | undefined {
  const name = draft.sortKeyName.trim();
  return name ? { name, type: draft.sortKeyType } : undefined;
}

export function toGlobalIndexInput(draft: IndexDraft): GlobalIndexInput {
  const sortKey = toSortKey(draft);
  return {
    name: draft.name.trim(),
    partitionKey: { name: draft.partitionKeyName.trim(), type: draft.partitionKeyType },
    ...(sortKey ? { sortKey } : {}),
    ...toProjection(draft),
  };
}

export function toLocalIndexInput(draft: IndexDraft): LocalIndexInput {
  return {
    name: draft.name.trim(),
    sortKey: toSortKey(draft) ?? { name: '', type: draft.sortKeyType },
    ...toProjection(draft),
  };
}

/** The key attributes of the drafted indexes, so a later index can be checked against them. */
export function draftKeyAttributes(drafts: IndexDraft[]): KeyAttribute[] {
  return drafts.flatMap((draft) => [
    ...(draft.kind === 'GSI'
      ? [{ name: draft.partitionKeyName.trim(), type: draft.partitionKeyType }]
      : []),
    ...(draft.sortKeyName.trim()
      ? [{ name: draft.sortKeyName.trim(), type: draft.sortKeyType }]
      : []),
  ]);
}

export interface VectorIndexDraft {
  name: string;
  vectorAttribute: string;
  dimensions: string;
  distanceFunction: DistanceFunction;
  projectionType: ProjectionType;
  nonKeyAttributes: string;
}

export interface VectorIndexDraftErrors {
  name?: string;
  vectorAttribute?: string;
  dimensions?: string;
  nonKeyAttributes?: string;
}

export function createVectorIndexDraft(): VectorIndexDraft {
  return {
    name: '',
    vectorAttribute: '',
    dimensions: '',
    distanceFunction: 'COSINE',
    projectionType: 'ALL',
    nonKeyAttributes: '',
  };
}

function validateDimensions(text: string): string | undefined {
  const trimmed = text.trim();
  const value = Number(trimmed);
  if (!/^\d+$/.test(trimmed) || value < MIN_DIMENSIONS || value > MAX_DIMENSIONS) {
    return `Enter a whole number from ${MIN_DIMENSIONS} to ${MAX_DIMENSIONS}.`;
  }
  return undefined;
}

export function validateVectorIndexDraft(
  draft: VectorIndexDraft,
  context: IndexContext,
): VectorIndexDraftErrors {
  const vectorAttribute = draft.vectorAttribute.trim();
  return {
    name: validateIndexName(draft.name.trim(), context),
    vectorAttribute: !vectorAttribute
      ? 'Enter the attribute that holds the vectors.'
      : vectorAttribute.length > MAX_KEY_NAME_LENGTH
        ? 'Attribute names have 1 to 255 characters.'
        : undefined,
    dimensions: validateDimensions(draft.dimensions),
    nonKeyAttributes: validateProjection({
      ...createIndexDraft('GSI'),
      projectionType: draft.projectionType,
      nonKeyAttributes: draft.nonKeyAttributes,
    }),
  };
}

export function toVectorIndexInput(draft: VectorIndexDraft): VectorIndexInput {
  return {
    name: draft.name.trim(),
    vectorAttribute: draft.vectorAttribute.trim(),
    dimensions: Number(draft.dimensions.trim()),
    distanceFunction: draft.distanceFunction,
    projectionType: draft.projectionType,
    nonKeyAttributes:
      draft.projectionType === 'INCLUDE' ? parseAttributeNames(draft.nonKeyAttributes) : [],
  };
}
