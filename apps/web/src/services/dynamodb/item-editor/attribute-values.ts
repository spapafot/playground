import type { AttributeType, AttributeValue } from '../dynamodb-types';

// DynamoDB numbers: optional sign, digits with an optional fraction, optional exponent
const NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export const ATTRIBUTE_TYPES: readonly AttributeType[] = [
  'S',
  'N',
  'B',
  'BOOL',
  'NULL',
  'SS',
  'NS',
  'BS',
  'L',
  'M',
];

export const ATTRIBUTE_TYPE_LABELS: Record<AttributeType, string> = {
  S: 'String',
  N: 'Number',
  B: 'Binary',
  BOOL: 'Boolean',
  NULL: 'Null',
  SS: 'String set',
  NS: 'Number set',
  BS: 'Binary set',
  L: 'List',
  M: 'Map',
};

export function isNumeric(text: string): boolean {
  return NUMBER_PATTERN.test(text.trim());
}

export function isBase64(text: string): boolean {
  return BASE64_PATTERN.test(text);
}

export function getAttributeType(value: AttributeValue): AttributeType {
  const [type] = Object.keys(value);
  return type as AttributeType;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSet(
  elements: unknown,
  path: string,
  isValidElement: (element: string) => boolean,
  elementDescription: string,
): string | null {
  if (!Array.isArray(elements) || elements.some((element) => typeof element !== 'string')) {
    return `${path}: a set must be an array of strings.`;
  }
  if (elements.length === 0) {
    return `${path}: a set can't be empty.`;
  }
  if (new Set(elements).size !== elements.length) {
    return `${path}: a set can't contain duplicate values.`;
  }
  const invalidElement = (elements as string[]).find((element) => !isValidElement(element));
  return invalidElement === undefined
    ? null
    : `${path}: "${invalidElement}" is not ${elementDescription}.`;
}

/**
 * Checks one value in DynamoDB JSON, recursing into lists and maps. Returns the first problem
 * with its attribute path, or null when the value is valid.
 */
export function validateAttributeValue(value: unknown, path: string): string | null {
  if (!isPlainObject(value)) {
    return `${path}: expected an object with one type key, such as {"S": "text"}.`;
  }
  const keys = Object.keys(value);
  const [type] = keys;
  if (keys.length !== 1 || type === undefined || !ATTRIBUTE_TYPES.includes(type as AttributeType)) {
    return `${path}: expected exactly one of the type keys ${ATTRIBUTE_TYPES.join(', ')}.`;
  }
  const content = value[type];
  switch (type as AttributeType) {
    case 'S':
      return typeof content === 'string' ? null : `${path}: S must be a string.`;
    case 'N':
      return typeof content === 'string' && isNumeric(content)
        ? null
        : `${path}: N must be a number written as a string, such as "42".`;
    case 'B':
      return typeof content === 'string' && isBase64(content)
        ? null
        : `${path}: B must be a base64 string.`;
    case 'BOOL':
      return typeof content === 'boolean' ? null : `${path}: BOOL must be true or false.`;
    case 'NULL':
      return content === true ? null : `${path}: NULL must be true.`;
    case 'SS':
      return validateSet(content, path, () => true, 'a string');
    case 'NS':
      return validateSet(content, path, isNumeric, 'a number');
    case 'BS':
      return validateSet(content, path, isBase64, 'base64');
    case 'L':
      if (!Array.isArray(content)) {
        return `${path}: L must be an array.`;
      }
      for (const [index, element] of content.entries()) {
        const problem = validateAttributeValue(element, `${path}[${index}]`);
        if (problem) return problem;
      }
      return null;
    case 'M':
      if (!isPlainObject(content)) {
        return `${path}: M must be an object.`;
      }
      for (const [name, element] of Object.entries(content)) {
        const problem = validateAttributeValue(element, `${path}.${name}`);
        if (problem) return problem;
      }
      return null;
  }
}
