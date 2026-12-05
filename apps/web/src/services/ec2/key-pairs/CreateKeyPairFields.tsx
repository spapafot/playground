import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import type { KeyFormat, KeyPairType } from './key-pair-types';

const MAX_NAME_LENGTH = 255;
/** The console shows the two key types as tiles side by side. */
const KEY_TYPE_COLUMNS = 2;
const ASCII_PATTERN = /^[\x20-\x7e]*$/;

export const KEY_PAIR_NAME_CONSTRAINT =
  'The name can include up to 255 ASCII characters. It can’t include leading or trailing spaces.';

/** What the create forms collect; tags are the page's own business. */
export interface KeyPairDraft {
  keyName: string;
  keyType: KeyPairType;
  keyFormat: KeyFormat;
}

/** The console's defaults: RSA and .pem. */
export const DEFAULT_KEY_PAIR_DRAFT: KeyPairDraft = {
  keyName: '',
  keyType: 'rsa',
  keyFormat: 'pem',
};

/** The console's naming rule, for the create and import forms. */
export function validateKeyPairName(keyName: string): string | undefined {
  if (!keyName) return 'Enter a key pair name.';
  if (keyName.trim() !== keyName) return "The name can't have leading or trailing spaces.";
  if (!ASCII_PATTERN.test(keyName)) return 'The name can include only ASCII characters.';
  if (keyName.length > MAX_NAME_LENGTH) return 'The name can have up to 255 characters.';
  return undefined;
}

interface KeyPairNameFieldProps {
  value: string;
  onChange: (keyName: string) => void;
  showErrors: boolean;
  controlId?: string;
}

export function KeyPairNameField({
  value,
  onChange,
  showErrors,
  controlId,
}: KeyPairNameFieldProps) {
  return (
    <FormField
      label="Name"
      controlId={controlId}
      constraintText={KEY_PAIR_NAME_CONSTRAINT}
      errorText={showErrors ? validateKeyPairName(value) : undefined}
    >
      <Input
        controlId={controlId}
        value={value}
        placeholder="Enter key pair name"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface CreateKeyPairFieldsProps {
  value: KeyPairDraft;
  onChange: (value: KeyPairDraft) => void;
  /** Show the name's error, typically after the first submit. */
  showErrors: boolean;
  /** Keeps the field IDs unique when the fields sit on a page that has other forms. */
  idPrefix?: string;
}

/**
 * Name, "Key pair type" and "Private key file format" of Create key pair. The launch form's
 * "Create new key pair" modal reuses it with useCreateKeyPair.
 */
export function CreateKeyPairFields({
  value,
  onChange,
  showErrors,
  idPrefix = 'create-key-pair',
}: CreateKeyPairFieldsProps) {
  return (
    <SpaceBetween size="l">
      <KeyPairNameField
        controlId={`${idPrefix}-name`}
        value={value.keyName}
        showErrors={showErrors}
        onChange={(keyName) => onChange({ ...value, keyName })}
      />
      <FormField label="Key pair type" info={<InfoLink topic="Key pair type" />}>
        <Tiles
          value={value.keyType}
          ariaLabel="Key pair type"
          columns={KEY_TYPE_COLUMNS}
          items={[
            { value: 'rsa', label: 'RSA' },
            { value: 'ed25519', label: 'ED25519' },
          ]}
          onChange={({ detail }) => onChange({ ...value, keyType: detail.value as KeyPairType })}
        />
      </FormField>
      <FormField label="Private key file format">
        <RadioGroup
          value={value.keyFormat}
          ariaLabel="Private key file format"
          items={[
            { value: 'pem', label: '.pem', description: 'For use with OpenSSH' },
            { value: 'ppk', label: '.ppk', description: 'For use with PuTTY' },
          ]}
          onChange={({ detail }) => onChange({ ...value, keyFormat: detail.value as KeyFormat })}
        />
      </FormField>
    </SpaceBetween>
  );
}
