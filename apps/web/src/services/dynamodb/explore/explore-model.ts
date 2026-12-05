import type { ItemOperation } from '../dynamodb-queries';
import type {
  FilterCondition,
  FilterValueType,
  ItemFilter,
  KeyType,
  ScanInput,
  SortKeyCondition,
} from '../dynamodb-types';
import { isBase64, isNumeric } from '../item-editor/attribute-values';
import type { KeySchema } from './item-keys';

export type OperationKind = 'scan' | 'query';
export type ProjectionMode = 'all' | 'specific';

export interface FilterRow {
  id: string;
  attributeName: string;
  condition: FilterCondition;
  type: FilterValueType;
  value: string;
  value2: string;
}

export interface ExploreFormValues {
  operation: OperationKind;
  /** null scans or queries the table itself. */
  indexName: string | null;
  projection: ProjectionMode;
  /** Comma-separated, used with the "specific" projection. */
  attributeNames: string;
  partitionKeyValue: string;
  sortKeyCondition: SortKeyCondition;
  sortKeyValue: string;
  sortKeyValue2: string;
  sortDescending: boolean;
  filters: FilterRow[];
}

export interface FilterRowErrors {
  attributeName?: string;
  value?: string;
  value2?: string;
}

export interface ExploreFormErrors {
  attributeNames?: string;
  partitionKeyValue?: string;
  sortKeyValue?: string;
  sortKeyValue2?: string;
  filters: Record<string, FilterRowErrors>;
}

export const FILTER_CONDITION_LABELS: Record<FilterCondition, string> = {
  EQ: 'Equal to',
  NE: 'Not equal to',
  LE: 'Less than or equal to',
  LT: 'Less than',
  GE: 'Greater than or equal to',
  GT: 'Greater than',
  BETWEEN: 'Between',
  EXISTS: 'Exists',
  NOT_EXISTS: 'Not exists',
  CONTAINS: 'Contains',
  NOT_CONTAINS: 'Not contains',
  BEGINS_WITH: 'Begins with',
};

export const FILTER_CONDITIONS = Object.keys(FILTER_CONDITION_LABELS) as FilterCondition[];

export const SORT_KEY_CONDITIONS: readonly SortKeyCondition[] = [
  'EQ',
  'LE',
  'LT',
  'GE',
  'GT',
  'BETWEEN',
  'BEGINS_WITH',
];

export const FILTER_TYPE_LABELS: Record<FilterValueType, string> = {
  S: 'String',
  N: 'Number',
  B: 'Binary',
  BOOL: 'Boolean',
  NULL: 'Null',
};

export const FILTER_TYPES = Object.keys(FILTER_TYPE_LABELS) as FilterValueType[];

const ORDERED_CONDITIONS = new Set<FilterCondition>(['LT', 'LE', 'GT', 'GE', 'BETWEEN']);
const ORDERED_TYPES = new Set<FilterValueType>(['S', 'N', 'B']);
const PREFIX_TYPES = new Set<FilterValueType>(['S', 'B']);
const BOOLEAN_TEXTS = new Set(['true', 'false']);

let nextFilterRowNumber = 0;

export function createFilterRow(): FilterRow {
  nextFilterRowNumber += 1;
  return {
    id: `filter-${nextFilterRowNumber}`,
    attributeName: '',
    condition: 'EQ',
    type: 'S',
    value: '',
    value2: '',
  };
}

export function createDefaultFormValues(): ExploreFormValues {
  return {
    operation: 'scan',
    indexName: null,
    projection: 'all',
    attributeNames: '',
    partitionKeyValue: '',
    sortKeyCondition: 'EQ',
    sortKeyValue: '',
    sortKeyValue2: '',
    sortDescending: false,
    filters: [createFilterRow()],
  };
}

/** Exists and Not exists test the attribute only, so the row has no type or value. */
export function conditionNeedsValue(condition: FilterCondition): boolean {
  return condition !== 'EXISTS' && condition !== 'NOT_EXISTS';
}

export function filterRowNeedsValue(row: FilterRow): boolean {
  return conditionNeedsValue(row.condition) && row.type !== 'NULL';
}

/** A row left completely empty, like the one the Filters section starts with, is skipped. */
function isBlankRow(row: FilterRow): boolean {
  return row.attributeName.trim() === '' && row.value === '' && row.value2 === '';
}

export function parseAttributeNames(text: string): string[] {
  return text
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

function validateTypedValue(value: string, type: FilterValueType | KeyType): string | undefined {
  if (type === 'N' && !isNumeric(value)) {
    return 'Enter a number.';
  }
  if (type === 'B' && !isBase64(value)) {
    return 'Enter a base64-encoded value.';
  }
  if (type === 'BOOL' && !BOOLEAN_TEXTS.has(value.trim().toLowerCase())) {
    return 'Enter true or false.';
  }
  return undefined;
}

function validateFilterRow(row: FilterRow): FilterRowErrors {
  const errors: FilterRowErrors = {};
  if (row.attributeName.trim() === '') {
    errors.attributeName = 'Enter an attribute name.';
  }
  if (!filterRowNeedsValue(row)) {
    return errors;
  }
  if (ORDERED_CONDITIONS.has(row.condition) && !ORDERED_TYPES.has(row.type)) {
    errors.value = 'This condition needs a String, Number or Binary value.';
    return errors;
  }
  if (row.condition === 'BEGINS_WITH' && !PREFIX_TYPES.has(row.type)) {
    errors.value = 'Begins with needs a String or Binary value.';
    return errors;
  }
  errors.value = validateTypedValue(row.value, row.type);
  if (row.condition === 'BETWEEN') {
    errors.value2 = validateTypedValue(row.value2, row.type);
  }
  return errors;
}

function validateKeyValue(value: string, keyType: KeyType, keyName: string): string | undefined {
  if (value === '') {
    return `Enter a value for ${keyName}.`;
  }
  return validateTypedValue(value, keyType);
}

function hasRowErrors(errors: FilterRowErrors): boolean {
  return Object.values(errors).some((message) => message !== undefined);
}

export function validateExploreForm(
  values: ExploreFormValues,
  keySchema: KeySchema,
): ExploreFormErrors {
  const errors: ExploreFormErrors = { filters: {} };
  if (values.projection === 'specific' && parseAttributeNames(values.attributeNames).length === 0) {
    errors.attributeNames = 'Enter at least one attribute name.';
  }
  if (values.operation === 'query') {
    const { partitionKey, sortKey } = keySchema;
    errors.partitionKeyValue = validateKeyValue(
      values.partitionKeyValue,
      partitionKey.type,
      partitionKey.name,
    );
    // The sort key condition is optional; it applies once its first value is filled in
    if (sortKey && values.sortKeyValue !== '') {
      errors.sortKeyValue = validateTypedValue(values.sortKeyValue, sortKey.type);
      if (values.sortKeyCondition === 'BETWEEN') {
        errors.sortKeyValue2 = validateKeyValue(values.sortKeyValue2, sortKey.type, sortKey.name);
      }
      if (values.sortKeyCondition === 'BEGINS_WITH' && sortKey.type === 'N') {
        errors.sortKeyValue = 'Begins with needs a String or Binary sort key.';
      }
    }
  }
  for (const row of values.filters) {
    if (isBlankRow(row)) continue;
    const rowErrors = validateFilterRow(row);
    if (hasRowErrors(rowErrors)) {
      errors.filters[row.id] = rowErrors;
    }
  }
  return errors;
}

export function hasExploreErrors(errors: ExploreFormErrors): boolean {
  const { filters, ...fieldErrors } = errors;
  return (
    Object.values(fieldErrors).some((message) => message !== undefined) ||
    Object.keys(filters).length > 0
  );
}

function toItemFilter(row: FilterRow): ItemFilter {
  const filter: ItemFilter = {
    attributeName: row.attributeName.trim(),
    condition: row.condition,
    type: row.type,
  };
  if (!filterRowNeedsValue(row)) {
    return filter;
  }
  filter.value = row.type === 'BOOL' ? row.value.trim().toLowerCase() : row.value;
  if (row.condition === 'BETWEEN') {
    filter.value2 = row.value2;
  }
  return filter;
}

/** Builds the scan or query to run. Call it only with values that passed validation. */
export function buildOperation(values: ExploreFormValues, limit: number): ItemOperation {
  const scanInput: Omit<ScanInput, 'nextToken'> = {
    filters: values.filters.filter((row) => !isBlankRow(row)).map(toItemFilter),
    limit,
  };
  if (values.indexName) {
    scanInput.indexName = values.indexName;
  }
  if (values.projection === 'specific') {
    scanInput.projection = parseAttributeNames(values.attributeNames);
  }
  if (values.operation === 'scan') {
    return { kind: 'scan', input: scanInput };
  }
  return {
    kind: 'query',
    input: {
      ...scanInput,
      partitionKeyValue: values.partitionKeyValue,
      ...(values.sortKeyValue !== ''
        ? {
            sortKey: {
              condition: values.sortKeyCondition,
              value: values.sortKeyValue,
              ...(values.sortKeyCondition === 'BETWEEN' ? { value2: values.sortKeyValue2 } : {}),
            },
          }
        : {}),
      scanIndexForward: !values.sortDescending,
    },
  };
}

/** The scan Autopreview runs when the page opens. */
export function buildDefaultScan(limit: number): ItemOperation {
  return { kind: 'scan', input: { filters: [], limit } };
}

/** The same scan or query with another page size. */
export function withLimit(operation: ItemOperation, limit: number): ItemOperation {
  return operation.kind === 'scan'
    ? { kind: 'scan', input: { ...operation.input, limit } }
    : { kind: 'query', input: { ...operation.input, limit } };
}
