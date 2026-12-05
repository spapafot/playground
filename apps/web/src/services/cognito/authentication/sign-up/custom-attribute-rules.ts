import type { CustomAttributeInput, CustomAttributeType } from '../authentication-types';
import { parseWholeNumber } from '../authentication-validation';

export interface CustomAttributeDraft {
  name: string;
  dataType: CustomAttributeType;
  minimum: string;
  maximum: string;
  mutable: boolean;
}

export interface CustomAttributeErrors {
  name?: string;
  minimum?: string;
  maximum?: string;
}

// What the emulator accepts (probed): up to 20 characters without spaces
const MAX_NAME_LENGTH = 20;
const NAME_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const MAX_STRING_LENGTH = 2048;

export const CUSTOM_ATTRIBUTE_TYPES: readonly CustomAttributeType[] = [
  'String',
  'Number',
  'DateTime',
  'Boolean',
];

/** String limits are lengths and Number limits are values; the other types have none. */
export function hasLimits(dataType: CustomAttributeType): boolean {
  return dataType === 'String' || dataType === 'Number';
}

export function emptyCustomAttributeDraft(): CustomAttributeDraft {
  return { name: '', dataType: 'String', minimum: '', maximum: '', mutable: true };
}

function validateName(name: string, takenNames: ReadonlySet<string>): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return 'Enter a name.';
  if (trimmed.length > MAX_NAME_LENGTH) return `Up to ${MAX_NAME_LENGTH} characters.`;
  if (!NAME_PATTERN.test(trimmed)) return 'The name cannot contain spaces.';
  return takenNames.has(trimmed) ? 'Each custom attribute needs its own name.' : undefined;
}

function validateLimit(value: string, dataType: CustomAttributeType): string | undefined {
  if (value.trim() === '') return undefined;
  const number = parseWholeNumber(value);
  if (number === null) return 'Enter a whole number.';
  if (dataType === 'String' && (number < 0 || number > MAX_STRING_LENGTH)) {
    return `Enter a length from 0 to ${MAX_STRING_LENGTH}.`;
  }
  return undefined;
}

/** One entry per draft; `existingNames` are the pool's custom attributes without the prefix. */
export function validateCustomAttributes(
  drafts: readonly CustomAttributeDraft[],
  existingNames: readonly string[],
): CustomAttributeErrors[] {
  return drafts.map((draft, index) => {
    const otherNames = drafts
      .filter((_other, otherIndex) => otherIndex !== index)
      .map((other) => other.name.trim());
    const errors: CustomAttributeErrors = {
      name: validateName(draft.name, new Set([...existingNames, ...otherNames])),
    };
    if (!hasLimits(draft.dataType)) return errors;
    errors.minimum = validateLimit(draft.minimum, draft.dataType);
    errors.maximum = validateLimit(draft.maximum, draft.dataType);
    const minimum = parseWholeNumber(draft.minimum);
    const maximum = parseWholeNumber(draft.maximum);
    if (!errors.maximum && minimum !== null && maximum !== null && minimum > maximum) {
      errors.maximum = 'The max cannot be below the min.';
    }
    return errors;
  });
}

export function hasCustomAttributeErrors(errors: readonly CustomAttributeErrors[]): boolean {
  return errors.some((error) => Object.values(error).some((message) => message !== undefined));
}

export function toCustomAttributeInput(draft: CustomAttributeDraft): CustomAttributeInput {
  const limits = hasLimits(draft.dataType);
  const limit = (value: string) => (limits && value.trim() !== '' ? value.trim() : null);
  return {
    name: draft.name.trim(),
    dataType: draft.dataType,
    mutable: draft.mutable,
    minimum: limit(draft.minimum),
    maximum: limit(draft.maximum),
  };
}
