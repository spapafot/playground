import { hashKey } from '@tanstack/react-query';

import {
  isRawJsonNumber,
  parseExactJson,
  toRawJsonNumber,
  type RawJsonNumber,
} from '../../../utils/json';
import type { AttributeValue, Item, KeyType } from '../dynamodb-types';
import { validateAttributeValue } from './attribute-values';

export type PlainJsonValue =
  | null
  | boolean
  | number
  | RawJsonNumber
  | string
  | PlainJsonValue[]
  | { [name: string]: PlainJsonValue };

export type PlainJsonObject = Record<string, PlainJsonValue>;

/** The key attribute types of the table, so plain JSON keys keep their declared type. */
export type KeyTypeHints = Readonly<Record<string, KeyType>>;

export type ConversionResult<Value> = { ok: true; value: Value } | { ok: false; error: string };

const JSON_INDENT = 2;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value) && !isRawJsonNumber(value)
  );
}

/** A DynamoDB number has up to 38 digits, more than a double. Only an old browser shows text. */
function numberToPlain(text: string): number | RawJsonNumber | string {
  const parsed = Number(text);
  if (Number.isFinite(parsed) && String(parsed) === text) return parsed;
  return toRawJsonNumber(text) ?? text;
}

export function attributeToPlain(value: AttributeValue): PlainJsonValue {
  if ('S' in value) return value.S;
  if ('N' in value) return numberToPlain(value.N);
  if ('B' in value) return value.B;
  if ('BOOL' in value) return value.BOOL;
  if ('NULL' in value) return null;
  if ('SS' in value) return [...value.SS];
  if ('NS' in value) return value.NS.map(numberToPlain);
  if ('BS' in value) return [...value.BS];
  if ('L' in value) return value.L.map(attributeToPlain);
  return Object.fromEntries(
    Object.entries(value.M).map(([name, element]) => [name, attributeToPlain(element)]),
  );
}

export function itemToPlain(item: Item): PlainJsonObject {
  return Object.fromEntries(
    Object.entries(item).map(([name, value]) => [name, attributeToPlain(value)]),
  );
}

function plainToAttribute(value: unknown): AttributeValue {
  if (value === null || value === undefined) return { NULL: true };
  if (typeof value === 'boolean') return { BOOL: value };
  if (typeof value === 'number') return { N: String(value) };
  if (isRawJsonNumber(value)) return { N: value.rawJSON };
  if (typeof value === 'string') return { S: value };
  if (Array.isArray(value)) return { L: value.map(plainToAttribute) };
  const entries = Object.entries(value as Record<string, unknown>);
  return {
    M: Object.fromEntries(entries.map(([name, element]) => [name, plainToAttribute(element)])),
  };
}

/** Key attributes are always scalars of the key type, whatever JSON type they were typed as. */
function plainToKeyAttribute(value: unknown, keyType: KeyType): AttributeValue {
  const scalar = isRawJsonNumber(value) ? value.rawJSON : value;
  if (typeof scalar !== 'string' && typeof scalar !== 'number') {
    return plainToAttribute(scalar);
  }
  const text = String(scalar);
  if (keyType === 'N') return { N: text };
  if (keyType === 'B') return { B: text };
  return { S: text };
}

/**
 * Plain JSON to DynamoDB JSON: numbers become N, strings S, arrays L, objects M, booleans BOOL
 * and null NULL. Sets cannot be told from lists in plain JSON, so an edited one comes back as a
 * list. An attribute that still reads as in `shownItem`, the item that the text was made from,
 * keeps its type.
 */
export function plainToItem(
  plain: Record<string, unknown>,
  keyTypes: KeyTypeHints,
  shownItem: Item = {},
): Item {
  return Object.fromEntries(
    Object.entries(plain).map(([name, value]) => {
      const shownValue = Object.hasOwn(shownItem, name) ? shownItem[name] : undefined;
      if (shownValue && hashKey([attributeToPlain(shownValue)]) === hashKey([value])) {
        return [name, shownValue];
      }
      const keyType = keyTypes[name];
      return [name, keyType ? plainToKeyAttribute(value, keyType) : plainToAttribute(value)];
    }),
  );
}

export function formatJson(value: unknown): string {
  return JSON.stringify(value, null, JSON_INDENT);
}

function parseJsonObject(
  text: string,
  parse: (text: string) => unknown,
): ConversionResult<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `Invalid JSON: ${reason}` };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'The item must be a JSON object with one entry per attribute.' };
  }
  return { ok: true, value: parsed };
}

/** Parses the editor text in DynamoDB JSON and checks every attribute value. */
export function parseDynamoDbJson(text: string): ConversionResult<Item> {
  const parsed = parseJsonObject(text, JSON.parse);
  if (!parsed.ok) {
    return parsed;
  }
  for (const [name, value] of Object.entries(parsed.value)) {
    const problem = validateAttributeValue(value, name);
    if (problem) {
      return { ok: false, error: problem };
    }
  }
  return { ok: true, value: parsed.value as Item };
}

/** Parses the editor text in plain JSON and types it as DynamoDB JSON. */
export function parsePlainJson(
  text: string,
  keyTypes: KeyTypeHints,
  shownItem?: Item,
): ConversionResult<Item> {
  const parsed = parseJsonObject(text, parseExactJson);
  if (!parsed.ok) {
    return parsed;
  }
  return { ok: true, value: plainToItem(parsed.value, keyTypes, shownItem) };
}

/** Parses the editor text in whichever form the "View DynamoDB JSON" toggle shows. */
export function parseItemJson(
  text: string,
  isDynamoDbJson: boolean,
  keyTypes: KeyTypeHints,
  shownItem?: Item,
): ConversionResult<Item> {
  return isDynamoDbJson ? parseDynamoDbJson(text) : parsePlainJson(text, keyTypes, shownItem);
}

/** The editor text for an item in either form. */
export function formatItemJson(item: Item, isDynamoDbJson: boolean): string {
  return formatJson(isDynamoDbJson ? item : itemToPlain(item));
}
