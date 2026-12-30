import type { FieldTexts } from '../../../utils/edited-form';
import { enabledLabel } from '../firehose-format';
import type { EncryptionInput, FirehoseStream } from '../firehose-types';
import { findKeyArnError } from './kms-key-arn';

const ENCRYPTED_STATES: ReadonlySet<string> = new Set(['ENABLED', 'ENABLING']);

export interface EncryptionValues {
  isEnabled: boolean;
  usesOwnKey: boolean;
  keyArn: string;
}

export const NEW_ENCRYPTION: Readonly<EncryptionValues> = {
  isEnabled: false,
  usesOwnKey: false,
  keyArn: '',
};

/** The same as the API reads: after a failed change the stream is not encrypted. */
export function readEncryption({ encryption }: Pick<FirehoseStream, 'encryption'>) {
  const isEnabled = ENCRYPTED_STATES.has(encryption.status);
  return { isEnabled, keyArn: isEnabled ? encryption.keyArn : null } satisfies EncryptionInput;
}

export function toEncryptionValues({ isEnabled, keyArn }: EncryptionInput): EncryptionValues {
  return { isEnabled, usesOwnKey: keyArn !== null, keyArn: keyArn ?? '' };
}

export function toEncryption({ isEnabled, usesOwnKey, keyArn }: EncryptionValues): EncryptionInput {
  return { isEnabled, keyArn: isEnabled && usesOwnKey ? keyArn.trim() : null };
}

export function findEncryptionError(values: EncryptionValues): string | undefined {
  return values.isEnabled && values.usesOwnKey ? findKeyArnError(values.keyArn) : undefined;
}

export function describeEncryption(values: EncryptionValues): FieldTexts {
  return {
    'Server-side encryption': enabledLabel(values.isEnabled),
    ...(values.isEnabled && { 'AWS KMS key': values.usesOwnKey ? values.keyArn : 'AWS owned key' }),
  };
}
