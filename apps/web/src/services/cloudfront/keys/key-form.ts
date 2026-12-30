import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type { KeyGroupSettings, NewPublicKey } from '../cloudfront-types';
import { reapplyNames } from '../forms/reapply-names';
import { keyTypeOf, UNKNOWN_KEY_TYPE } from './key-type';

const MAX_LENGTH = 128;
export const MAX_KEYS_IN_GROUP = 5;
const NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export interface KeyErrors {
  name?: string;
  description?: string;
  encodedKey?: string;
  publicKeyIds?: string;
}

export const NEW_PUBLIC_KEY: NewPublicKey = { name: '', description: '', encodedKey: '' };
const NEW_KEY_GROUP: KeyGroupSettings = { name: '', description: '', publicKeyIds: [] };

export function descriptionError(description: string): string | undefined {
  return description.length > MAX_LENGTH
    ? `The description can have up to ${MAX_LENGTH} characters.`
    : undefined;
}

function commonErrors(name: string, description: string, resource: string): KeyErrors {
  const tooLong = descriptionError(description);
  const isValid = name.length <= MAX_LENGTH && NAME_PATTERN.test(name);
  const nameError = name
    ? `Enter up to ${MAX_LENGTH} letters, numbers, hyphens and underscores.`
    : `Enter a name for the ${resource}.`;
  return { ...(!isValid && { name: nameError }), ...(tooLong && { description: tooLong }) };
}

export function validatePublicKey({ name, description, encodedKey }: NewPublicKey): KeyErrors {
  return {
    ...commonErrors(name, description, 'public key'),
    ...(keyTypeOf(encodedKey) === UNKNOWN_KEY_TYPE && {
      encodedKey: 'Enter an RSA 2048 or ECDSA P-256 public key in PEM format.',
    }),
  };
}

export function toKeyGroupValues(settings: KeyGroupSettings | undefined): KeyGroupSettings {
  return settings ?? NEW_KEY_GROUP;
}

export function validateKeyGroup(
  values: KeyGroupSettings,
  opened: KeyGroupSettings | undefined,
): KeyErrors {
  const { name, description, publicKeyIds } = values;
  const isValid = publicKeyIds.length > 0 && publicKeyIds.length <= MAX_KEYS_IN_GROUP;
  const errors: KeyErrors = {
    ...commonErrors(name, description, 'key group'),
    ...(!isValid && { publicKeyIds: `Choose from 1 to ${MAX_KEYS_IN_GROUP} public keys.` }),
  };
  return errorsOfChanges(errors, values, opened);
}

/** Keys that were added or removed elsewhere stay so, as the API does it too. */
export function reapplyKeyGroup(
  opened: KeyGroupSettings,
  current: KeyGroupSettings,
  reopened: KeyGroupSettings,
): KeyGroupSettings {
  return {
    ...reapplyFields(opened, current, reopened),
    publicKeyIds: reapplyNames(opened.publicKeyIds, current.publicKeyIds, reopened.publicKeyIds),
  };
}

export function describeKeyGroup(
  { name, description, publicKeyIds }: KeyGroupSettings,
  keyName: (id: string) => string,
): FieldTexts {
  return {
    Name: name,
    Description: description,
    'Public keys': publicKeyIds.map(keyName).join(', '),
  };
}
