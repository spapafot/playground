import type { AttributeValue as SdkAttributeValue } from '@aws-sdk/client-dynamodb';
import { isBase64Text, isNumberText } from './attribute-codec.js';
import { invalidInput } from './dynamodb-errors.js';

export const FILTER_CONDITIONS = [
  'EQ',
  'NE',
  'LT',
  'LE',
  'GT',
  'GE',
  'BETWEEN',
  'EXISTS',
  'NOT_EXISTS',
  'CONTAINS',
  'NOT_CONTAINS',
  'BEGINS_WITH',
] as const;
export const SORT_KEY_CONDITIONS = [
  'EQ',
  'LT',
  'LE',
  'GT',
  'GE',
  'BETWEEN',
  'BEGINS_WITH',
] as const;
export const FILTER_VALUE_TYPES = ['S', 'N', 'B', 'BOOL', 'NULL'] as const;
export const KEY_TYPES = ['S', 'N', 'B'] as const;

export type FilterCondition = (typeof FILTER_CONDITIONS)[number];
export type SortKeyCondition = (typeof SORT_KEY_CONDITIONS)[number];
export type FilterValueType = (typeof FILTER_VALUE_TYPES)[number];
export type KeyType = (typeof KEY_TYPES)[number];

export interface ItemFilter {
  attributeName: string;
  condition: FilterCondition;
  type: FilterValueType;
  value?: string;
  /** The upper bound of BETWEEN. */
  value2?: string;
}

export interface KeyAttribute {
  name: string;
  type: KeyType;
}

export interface KeyCondition {
  partitionKey: KeyAttribute;
  partitionKeyValue: string;
  sortKey?: KeyAttribute;
  sortKeyCondition?: { condition: SortKeyCondition; value: string; value2?: string };
}

export interface ExpressionInput {
  filters?: ItemFilter[];
  /** Top-level attribute names to return; empty or omitted returns every attribute. */
  projection?: string[];
  keyCondition?: KeyCondition;
}

/** Spreads straight into a Scan or Query command. */
export interface BuiltExpressions {
  KeyConditionExpression?: string;
  FilterExpression?: string;
  ProjectionExpression?: string;
  ExpressionAttributeNames?: Record<string, string>;
  ExpressionAttributeValues?: Record<string, SdkAttributeValue>;
}

const COMPARISON_OPERATORS: Partial<Record<FilterCondition, string>> = {
  EQ: '=',
  NE: '<>',
  LT: '<',
  LE: '<=',
  GT: '>',
  GE: '>=',
};

const BOOLEAN_TEXTS = new Set(['true', 'false']);

/**
 * Hands out #n0 / :v0 placeholders. DynamoDB rejects unused names and values, so each one is
 * created only when an expression uses it; an attribute used twice keeps one name.
 */
class PlaceholderRegistry {
  private readonly names = new Map<string, string>();
  private readonly values: Record<string, SdkAttributeValue> = {};
  private valueCount = 0;

  name(attributeName: string): string {
    const existing = this.names.get(attributeName);
    if (existing) return existing;
    const placeholder = `#n${this.names.size}`;
    this.names.set(attributeName, placeholder);
    return placeholder;
  }

  value(attributeValue: SdkAttributeValue): string {
    const placeholder = `:v${this.valueCount}`;
    this.valueCount += 1;
    this.values[placeholder] = attributeValue;
    return placeholder;
  }

  attributeNames(): Record<string, string> | undefined {
    if (this.names.size === 0) return undefined;
    return Object.fromEntries([...this.names].map(([name, placeholder]) => [placeholder, name]));
  }

  attributeValues(): Record<string, SdkAttributeValue> | undefined {
    return this.valueCount === 0 ? undefined : this.values;
  }
}

/** Turns the text of a filter or key field into a typed attribute value. */
export function toTypedValue(
  type: FilterValueType,
  text: string | undefined,
  label: string,
): SdkAttributeValue {
  if (type === 'NULL') return { NULL: true };
  if (text === undefined) throw invalidInput(`${label}: enter a value.`);
  if (type === 'S') return { S: text };
  if (type === 'N') {
    if (!isNumberText(text.trim())) throw invalidInput(`${label}: "${text}" is not a number.`);
    return { N: text.trim() };
  }
  if (type === 'B') {
    if (!isBase64Text(text.trim())) throw invalidInput(`${label}: "${text}" is not base64.`);
    return { B: new Uint8Array(Buffer.from(text.trim(), 'base64')) };
  }
  const normalized = text.trim().toLowerCase();
  if (!BOOLEAN_TEXTS.has(normalized)) throw invalidInput(`${label}: use true or false.`);
  return { BOOL: normalized === 'true' };
}

function buildCondition(
  registry: PlaceholderRegistry,
  attributeName: string,
  condition: FilterCondition,
  toValue: (text: string | undefined, label: string) => SdkAttributeValue,
  values: { value?: string; value2?: string },
  label: string,
): string {
  const name = registry.name(attributeName);
  const operator = COMPARISON_OPERATORS[condition];
  if (operator) return `${name} ${operator} ${registry.value(toValue(values.value, label))}`;

  switch (condition) {
    case 'BETWEEN': {
      const lower = registry.value(toValue(values.value, label));
      const upper = registry.value(toValue(values.value2, `${label} (upper bound)`));
      return `${name} BETWEEN ${lower} AND ${upper}`;
    }
    case 'EXISTS':
      return `attribute_exists(${name})`;
    case 'NOT_EXISTS':
      return `attribute_not_exists(${name})`;
    case 'CONTAINS':
      return `contains(${name}, ${registry.value(toValue(values.value, label))})`;
    case 'NOT_CONTAINS':
      return `NOT contains(${name}, ${registry.value(toValue(values.value, label))})`;
    default:
      return `begins_with(${name}, ${registry.value(toValue(values.value, label))})`;
  }
}

function buildKeyConditionExpression(
  registry: PlaceholderRegistry,
  keyCondition: KeyCondition,
): string {
  const { partitionKey, sortKey, sortKeyCondition } = keyCondition;
  const partitionLabel = `Partition key ${partitionKey.name}`;
  const partitionValue = toTypedValue(
    partitionKey.type,
    keyCondition.partitionKeyValue,
    partitionLabel,
  );
  const parts = [`${registry.name(partitionKey.name)} = ${registry.value(partitionValue)}`];

  if (sortKeyCondition) {
    if (!sortKey) throw invalidInput('This table or index has no sort key.');
    const sortKeyType = sortKey.type;
    parts.push(
      buildCondition(
        registry,
        sortKey.name,
        sortKeyCondition.condition,
        (text, label) => toTypedValue(sortKeyType, text, label),
        sortKeyCondition,
        `Sort key ${sortKey.name}`,
      ),
    );
  }
  return parts.join(' AND ');
}

/** Builds the key condition, filter and projection expressions of a Scan or Query. */
export function buildExpressions(input: ExpressionInput): BuiltExpressions {
  const registry = new PlaceholderRegistry();
  const expressions: BuiltExpressions = {};

  if (input.keyCondition) {
    expressions.KeyConditionExpression = buildKeyConditionExpression(registry, input.keyCondition);
  }

  const filterParts = (input.filters ?? []).map((filter, index) =>
    buildCondition(
      registry,
      filter.attributeName,
      filter.condition,
      (text, label) => toTypedValue(filter.type, text, label),
      filter,
      `Filter ${index + 1} (${filter.attributeName})`,
    ),
  );
  if (filterParts.length > 0) {
    expressions.FilterExpression = filterParts.join(' AND ');
  }

  const projection = [...new Set(input.projection ?? [])];
  if (projection.length > 0) {
    expressions.ProjectionExpression = projection.map((name) => registry.name(name)).join(', ');
  }

  const attributeNames = registry.attributeNames();
  const attributeValues = registry.attributeValues();
  if (attributeNames) expressions.ExpressionAttributeNames = attributeNames;
  if (attributeValues) expressions.ExpressionAttributeValues = attributeValues;
  return expressions;
}
