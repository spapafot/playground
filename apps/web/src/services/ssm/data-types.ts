import type { ParameterTier, ParameterType } from './ssm-types';

export const TEXT_DATA_TYPE = 'text';
/** The value is an AMI ID, which AWS looks up after it has answered. */
export const IMAGE_DATA_TYPE = 'aws:ec2:image';
/** The settings of an Automation integration, which another part of Systems Manager makes. */
const INTEGRATION_DATA_TYPE = 'aws:ssm:integration';
/** No parameter can change to or from these. */
const FIXED_DATA_TYPES: readonly string[] = [IMAGE_DATA_TYPE, INTEGRATION_DATA_TYPE];

const EVERY_TYPE: readonly ParameterType[] = ['String', 'StringList', 'SecureString'];
const SINGLE_VALUES: readonly ParameterType[] = ['String', 'SecureString'];

interface DataType {
  name: string;
  parameterTypes: readonly ParameterType[];
  isAdvanced?: boolean;
}

/** The data types of AWS and the parameter types that they go with. */
const DATA_TYPES: readonly DataType[] = [
  { name: TEXT_DATA_TYPE, parameterTypes: EVERY_TYPE },
  { name: 'aws:region', parameterTypes: SINGLE_VALUES },
  { name: 'aws:account:id', parameterTypes: EVERY_TYPE },
  { name: IMAGE_DATA_TYPE, parameterTypes: ['String'] },
  { name: 'boolean', parameterTypes: SINGLE_VALUES },
  { name: 'integer', parameterTypes: SINGLE_VALUES },
  { name: 'float', parameterTypes: SINGLE_VALUES },
  { name: 'binary', parameterTypes: SINGLE_VALUES },
  { name: 'hostname', parameterTypes: SINGLE_VALUES },
  { name: 'email', parameterTypes: EVERY_TYPE },
  { name: 'ipv4-address', parameterTypes: EVERY_TYPE },
  { name: 'ipv6-address', parameterTypes: EVERY_TYPE },
  { name: 'url', parameterTypes: SINGLE_VALUES, isAdvanced: true },
  { name: 'json', parameterTypes: SINGLE_VALUES, isAdvanced: true },
  { name: 'jsonc', parameterTypes: SINGLE_VALUES, isAdvanced: true },
];

export const FILTERABLE_DATA_TYPES: readonly string[] = [
  ...DATA_TYPES.map((dataType) => dataType.name),
  INTEGRATION_DATA_TYPE,
];

/** The data types that a new parameter of this type can have. */
export function dataTypesFor(type: ParameterType): string[] {
  return DATA_TYPES.filter(({ parameterTypes }) => parameterTypes.includes(type)).map(
    ({ name }) => name,
  );
}

export function isFixedDataType(dataType: string): boolean {
  return FIXED_DATA_TYPES.includes(dataType);
}

/** The data types that a stored parameter can change to, with the one that it has. */
export function dataTypesForEdit(type: ParameterType, stored: string): string[] {
  if (isFixedDataType(stored)) return [stored];
  const offered = dataTypesFor(type).filter((dataType) => !isFixedDataType(dataType));
  return offered.includes(stored) ? offered : [...offered, stored];
}

/** Why the tier does not take the data type. */
export function tierErrorOf(dataType: string, tier: ParameterTier): string | undefined {
  const isAdvanced = DATA_TYPES.some(({ name, isAdvanced }) => name === dataType && isAdvanced);
  return isAdvanced && tier === 'Standard'
    ? `The ${dataType} data type is only supported for advanced parameters.`
    : undefined;
}

function isObjectOrArray(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null;
  } catch {
    return false;
  }
}

/** A string, which stays as it is, or a comment. */
const STRING_OR_COMMENT_PATTERN = /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
/** A string, which stays as it is, or the comma before a closing bracket. */
const STRING_OR_LAST_COMMA_PATTERN = /("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g;

function withoutComments(text: string): string {
  const keepString = (_match: string, quoted: string | undefined) => quoted ?? '';
  return text
    .replace(STRING_OR_COMMENT_PATTERN, keepString)
    .replace(STRING_OR_LAST_COMMA_PATTERN, keepString);
}

function isUrl(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const { host, password } = new URL(text);
  return host !== '' && password === '';
}

/**
 * Checks the values that the emulator stores without a look: the form is the only one to find
 * their mistakes. The answer of the emulator says what is wrong with every other data type.
 */
export function valueErrorOf(dataType: string, value: string): string | undefined {
  if (dataType === 'url' && !isUrl(value)) {
    return 'Enter a URL with a scheme and a host, and without a password.';
  }
  if (dataType === 'json' && !isObjectOrArray(value)) {
    return 'Enter a JSON object or array.';
  }
  if (dataType === 'jsonc' && !isObjectOrArray(withoutComments(value))) {
    return 'Enter a JSON object or array. It can have comments.';
  }
  return undefined;
}
