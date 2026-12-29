import { ApiError } from '../../api/client';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../config';
import { tierErrorOf, valueErrorOf } from './data-types';
import { type PoliciesDraft, type PoliciesErrors, validatePolicies } from './parameter-policies';
import { countCharacters } from './ssm-format';
import type { ParameterTier, ParameterType } from './ssm-types';

const ARN_PREFIX = `arn:aws:ssm:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:parameter`;
/** Of the whole ARN, which the name is a part of. */
const MAX_ARN_LENGTH = 1011;
const MAX_LEVELS = 15;
const NAME_PATTERN = /^[A-Za-z0-9_.\-/]+$/;
const RESERVED_NAME_PATTERN = /^\/?(aws|ssm)/i;
const MAX_DESCRIPTION_LENGTH = 1024;
export const MAX_PATTERN_LENGTH = 1024;
export const MAX_VALUE_LENGTH: Readonly<Record<ParameterTier, number>> = {
  Standard: 4096,
  Advanced: 8192,
};

/** The fields that the create and the edit form share. */
export interface ParameterSettings {
  description: string;
  tier: ParameterTier;
  dataType: string;
  /** Only of a SecureString. */
  keyId: string;
  value: string;
  allowedPattern: string;
  /** Null when the form has no fields for the stored policies, which then stay as they are. */
  policies: PoliciesDraft | null;
}

export interface ParameterErrors {
  name?: string;
  description?: string;
  tier?: string;
  dataType?: string;
  keyId?: string;
  value?: string;
  allowedPattern?: string;
  policies?: PoliciesErrors;
}

export function validateName(name: string): string | undefined {
  const arnLength = `${ARN_PREFIX}${name.startsWith('/') ? '' : '/'}${name}`.length;
  if (name === '' || arnLength > MAX_ARN_LENGTH) {
    return 'The length for a parameter name, including the full ARN path, must be between 1 and 1,011 characters.';
  }
  if (!NAME_PATTERN.test(name)) {
    return 'Use only letters, numbers, periods, hyphens, underscores and forward slashes.';
  }
  if (RESERVED_NAME_PATTERN.test(name)) return "A name can't begin with aws or ssm.";
  if (name.endsWith('/')) return "A name can't end with a forward slash.";
  if (name.includes('//')) return 'Enter a name between two forward slashes.';
  if (name.includes('/') && !name.startsWith('/')) {
    return 'Begin a name that has levels with a forward slash.';
  }
  return name.split('/').length - 1 > MAX_LEVELS
    ? `A name can have up to ${MAX_LEVELS} levels.`
    : undefined;
}

function validateValue({ value, tier, dataType }: ParameterSettings): string | undefined {
  if (value === '') return 'Enter a value.';
  if (countCharacters(value) > MAX_VALUE_LENGTH[tier]) {
    return `A value of the ${tier.toLowerCase()} tier can have up to ${MAX_VALUE_LENGTH[tier]} characters.`;
  }
  return valueErrorOf(dataType, value);
}

function withoutUndefined(errors: ParameterErrors): ParameterErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error !== undefined));
}

/** An empty object when the settings can be saved. */
export function validateSettings(
  settings: ParameterSettings,
  type: ParameterType,
): ParameterErrors {
  const { description, allowedPattern, dataType, tier, keyId, policies } = settings;
  return withoutUndefined({
    description:
      countCharacters(description) > MAX_DESCRIPTION_LENGTH
        ? `A description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    dataType: tierErrorOf(dataType, tier),
    keyId: type === 'SecureString' && keyId.trim() === '' ? 'Choose a KMS key.' : undefined,
    value: validateValue(settings),
    allowedPattern:
      countCharacters(allowedPattern) > MAX_PATTERN_LENGTH
        ? `A pattern can have up to ${MAX_PATTERN_LENGTH} characters.`
        : undefined,
    policies: tier === 'Advanced' && policies ? validatePolicies(policies) : undefined,
  });
}

type RefusedField = Exclude<keyof ParameterErrors, 'policies'>;

/** Which field a refusal of Parameter Store is about, by its error code or its message. */
const REFUSED_FIELDS: readonly [RefusedField, RegExp][] = [
  [
    'name',
    /^(ParameterAlreadyExists|HierarchyLevelLimitExceededException):|: (Parameter name|Name) /,
  ],
  ['allowedPattern', /^InvalidAllowedPatternException:/],
  ['keyId', /^InvalidKeyId:/],
  [
    'value',
    /^ImageNotAvailable:|: (The parameter value|Parameter value|Value)\b|maximum parameter value/,
  ],
  ['dataType', /data type/],
];
const NAME_TAKEN_TEXT = 'A parameter with this name already exists.';

/** What Parameter Store refused, at its field; empty when the refusal is about none of them. */
export function refusedField(error: ApiError | null): ParameterErrors {
  if (!error) return {};
  const text = `${error.code}: ${error.message}`;
  const field = REFUSED_FIELDS.find(([, pattern]) => pattern.test(text))?.[0];
  if (!field) return {};
  // The message of AWS is about an option of its API
  return { [field]: error.code === 'ParameterAlreadyExists' ? NAME_TAKEN_TEXT : error.message };
}
