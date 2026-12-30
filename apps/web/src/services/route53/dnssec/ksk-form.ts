import type { KeySummary } from '../../kms/kms-types';
import type { KeySigningKey, NewKeySigningKey } from '../route53-types';

const NAME_PATTERN = /^[a-zA-Z0-9_]{3,128}$/;
const ALIAS_PATTERN = /^[a-zA-Z0-9/_-]{1,250}$/;

export interface KskFormValues {
  name: string;
  kmsKeySource: 'existing' | 'new';
  kmsKeyArn: string | null;
  newAlias: string;
}

export interface KskFormErrors {
  name?: string;
  kmsKeyArn?: string;
  newAlias?: string;
}

export const EMPTY_KSK_FORM: KskFormValues = {
  name: '',
  kmsKeySource: 'new',
  kmsKeyArn: null,
  newAlias: '',
};

/** The keys that can sign a zone and that none of its key-signing keys uses. */
export function kmsKeysFor(
  keys: readonly KeySummary[],
  keySigningKeys: readonly Pick<KeySigningKey, 'kmsKeyArn'>[],
): KeySummary[] {
  const usedArns = new Set(keySigningKeys.map(({ kmsKeyArn }) => kmsKeyArn));
  return keys.filter(
    (key) =>
      key.keyState === 'Enabled' &&
      key.keySpec === 'ECC_NIST_P256' &&
      key.keyUsage === 'SIGN_VERIFY' &&
      !usedArns.has(key.arn),
  );
}

export function validateKskForm(
  values: KskFormValues,
  keySigningKeys: readonly Pick<KeySigningKey, 'name'>[],
): KskFormErrors {
  const errors: KskFormErrors = {};
  if (!NAME_PATTERN.test(values.name)) {
    errors.name = 'Enter 3 to 128 letters, numbers and underscores.';
  } else if (keySigningKeys.some(({ name }) => name === values.name)) {
    errors.name = 'The hosted zone already has a KSK with this name.';
  }
  if (values.kmsKeySource === 'existing' && !values.kmsKeyArn) {
    errors.kmsKeyArn = 'Choose a customer managed key.';
  }
  if (values.kmsKeySource === 'new') {
    if (values.newAlias.startsWith('alias/') || values.newAlias.startsWith('aws/')) {
      errors.newAlias = 'The alias can\'t start with "alias/" or "aws/".';
    } else if (!ALIAS_PATTERN.test(values.newAlias)) {
      errors.newAlias =
        'Enter 1 to 250 letters, numbers, slashes, underscores and hyphens as the alias.';
    }
  }
  return errors;
}

export function toNewKey({
  name,
  kmsKeySource,
  kmsKeyArn,
  newAlias,
}: KskFormValues): NewKeySigningKey {
  return {
    name,
    kmsKey: kmsKeySource === 'existing' ? { arn: kmsKeyArn ?? '' } : { newAlias },
  };
}
