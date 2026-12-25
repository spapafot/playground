import { changedFields } from '../../../utils/changed-fields';
import type { AttributeType, AttributeValue, Item, KeyAttribute } from '../dynamodb-types';
import type { KeySchema } from '../explore/item-keys';
import { getAttributeType, isBase64, isNumeric, validateAttributeValue } from './attribute-values';

export type KeyRole = 'partition' | 'sort';

/**
 * One row of the Form view. The value is text: scalars as typed, BOOL as "true" / "false",
 * sets one element per line, and lists and maps as compact DynamoDB JSON (edited in JSON view).
 */
export interface AttributeRow {
  id: string;
  name: string;
  type: AttributeType;
  value: string;
  keyRole: KeyRole | null;
}

export interface RowErrors {
  name?: string;
  value?: string;
}

export type ItemFormErrors = Record<string, RowErrors>;

const SET_TYPES = new Set<AttributeType>(['SS', 'NS', 'BS']);
const NESTED_TYPES = new Set<AttributeType>(['L', 'M']);
const LINE_BREAK = /\r?\n/;

let nextRowNumber = 0;

function createRowId(): string {
  nextRowNumber += 1;
  return `attribute-${nextRowNumber}`;
}

export function isSetType(type: AttributeType): boolean {
  return SET_TYPES.has(type);
}

export function isNestedType(type: AttributeType): boolean {
  return NESTED_TYPES.has(type);
}

const EMPTY_VALUES: Record<AttributeType, string> = {
  S: '',
  N: '',
  B: '',
  BOOL: 'false',
  NULL: '',
  SS: '',
  NS: '',
  BS: '',
  L: '{"L":[]}',
  M: '{"M":{}}',
};

/** A new, unnamed attribute row as "Add new attribute" adds it. */
export function createAttributeRow(type: AttributeType): AttributeRow {
  return { id: createRowId(), name: '', type, value: EMPTY_VALUES[type], keyRole: null };
}

function createKeyRow(keyAttribute: KeyAttribute, keyRole: KeyRole, value = ''): AttributeRow {
  return { id: createRowId(), name: keyAttribute.name, type: keyAttribute.type, value, keyRole };
}

function attributeToText(value: AttributeValue): string {
  if ('S' in value) return value.S;
  if ('N' in value) return value.N;
  if ('B' in value) return value.B;
  if ('BOOL' in value) return String(value.BOOL);
  if ('NULL' in value) return '';
  if ('SS' in value) return value.SS.join('\n');
  if ('NS' in value) return value.NS.join('\n');
  if ('BS' in value) return value.BS.join('\n');
  return JSON.stringify(value);
}

function splitSetText(text: string, type: AttributeType): string[] {
  return text
    .split(LINE_BREAK)
    .map((line) => (type === 'SS' ? line : line.trim()))
    .filter((line) => line !== '');
}

/** The key rows only, with empty values, as Create item starts. */
export function createKeyRows(keySchema: KeySchema): AttributeRow[] {
  const rows = [createKeyRow(keySchema.partitionKey, 'partition')];
  if (keySchema.sortKey) {
    rows.push(createKeyRow(keySchema.sortKey, 'sort'));
  }
  return rows;
}

/** The key rows first and fixed, then the other attributes in the item's order. */
export function itemToRows(item: Item, keySchema: KeySchema): AttributeRow[] {
  const keyRows = createKeyRows(keySchema).map((row) => {
    const value = item[row.name];
    return value ? { ...row, value: attributeToText(value) } : row;
  });
  const keyNames = new Set(keyRows.map((row) => row.name));
  const otherRows = Object.entries(item)
    .filter(([name]) => !keyNames.has(name))
    .map(([name, value]) => ({
      id: createRowId(),
      name,
      type: getAttributeType(value),
      value: attributeToText(value),
      keyRole: null,
    }));
  return [...keyRows, ...otherRows];
}

function rowToAttribute(row: AttributeRow): AttributeValue {
  switch (row.type) {
    case 'S':
      return { S: row.value };
    case 'N':
      return { N: row.value.trim() };
    case 'B':
      return { B: row.value.trim() };
    case 'BOOL':
      return { BOOL: row.value === 'true' };
    case 'NULL':
      return { NULL: true };
    case 'SS':
      return { SS: splitSetText(row.value, 'SS') };
    case 'NS':
      return { NS: splitSetText(row.value, 'NS') };
    case 'BS':
      return { BS: splitSetText(row.value, 'BS') };
    case 'L':
    case 'M':
      return JSON.parse(row.value) as AttributeValue;
  }
}

/**
 * Builds the item from the rows. Rows without a name are left out, so the result can go to
 * the JSON view before the form is complete; validate the rows before saving.
 */
export function rowsToItem(rows: readonly AttributeRow[]): Item {
  const item: Item = {};
  for (const row of rows) {
    const name = row.keyRole ? row.name : row.name.trim();
    if (name === '') continue;
    item[name] = rowToAttribute(row);
  }
  return item;
}

export function isSameItem(first: Item, second: Item): boolean {
  return (
    Object.keys(first).length === Object.keys(second).length &&
    Object.keys(changedFields(first, second)).length === 0
  );
}

/** The stored item with only the changes that the user made between `opened` and `edited`. */
export function applyItemChanges(stored: Item, opened: Item, edited: Item): Item {
  const changed = changedFields(opened, edited);
  return Object.fromEntries([
    ...Object.entries(stored).filter(
      ([name]) => !Object.hasOwn(opened, name) || Object.hasOwn(edited, name),
    ),
    ...Object.entries(edited).filter(([name]) => Object.hasOwn(changed, name)),
  ]);
}

function validateSetValue(row: AttributeRow): string | undefined {
  const elements = splitSetText(row.value, row.type);
  if (elements.length === 0) {
    return 'Enter at least one value, one per line.';
  }
  if (new Set(elements).size !== elements.length) {
    return 'Set values must be unique.';
  }
  if (row.type === 'NS' && !elements.every(isNumeric)) {
    return 'Every value must be a number.';
  }
  if (row.type === 'BS' && !elements.every(isBase64)) {
    return 'Every value must be base64-encoded.';
  }
  return undefined;
}

function validateRowValue(row: AttributeRow): string | undefined {
  if (row.keyRole && row.value.trim() === '') {
    return 'Enter a value for this key attribute.';
  }
  if (row.type === 'N' && !isNumeric(row.value)) {
    return 'Enter a number.';
  }
  if (row.type === 'B' && !isBase64(row.value.trim())) {
    return 'Enter a base64-encoded value.';
  }
  if (isSetType(row.type)) {
    return validateSetValue(row);
  }
  if (isNestedType(row.type)) {
    try {
      return validateAttributeValue(JSON.parse(row.value), row.name || 'value') ?? undefined;
    } catch {
      return 'Edit this value in the JSON view.';
    }
  }
  return undefined;
}

/** Errors by row id; an empty object means the rows can be saved. */
export function validateRows(rows: readonly AttributeRow[]): ItemFormErrors {
  const errors: ItemFormErrors = {};
  const seenNames = new Set<string>();
  for (const row of rows) {
    const rowErrors: RowErrors = {};
    const name = row.name.trim();
    if (name === '') {
      rowErrors.name = 'Enter an attribute name.';
    } else if (seenNames.has(name)) {
      rowErrors.name = 'Attribute names must be unique.';
    }
    seenNames.add(name);
    rowErrors.value = validateRowValue(row);
    if (rowErrors.name || rowErrors.value) {
      errors[row.id] = rowErrors;
    }
  }
  return errors;
}

export function hasRowErrors(errors: ItemFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Checks the key attributes of an item built in the JSON view: present, of the key type and
 * not empty. Returns the problem, or null.
 */
export function validateItemKeys(item: Item, keySchema: KeySchema): string | null {
  const keyAttributes = keySchema.sortKey
    ? [keySchema.partitionKey, keySchema.sortKey]
    : [keySchema.partitionKey];
  for (const keyAttribute of keyAttributes) {
    const value = item[keyAttribute.name];
    if (!value) {
      return `The item needs the key attribute "${keyAttribute.name}".`;
    }
    if (getAttributeType(value) !== keyAttribute.type) {
      return `The key attribute "${keyAttribute.name}" must be of type ${keyAttribute.type}.`;
    }
    const text = attributeToText(value);
    if (text === '') {
      return `The key attribute "${keyAttribute.name}" can't be empty.`;
    }
  }
  return null;
}
