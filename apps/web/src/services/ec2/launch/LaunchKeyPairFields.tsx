import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import {
  KEY_PAIR_NAME_CONSTRAINT,
  validateKeyPairName,
  type KeyPairDraft,
} from '../key-pairs/CreateKeyPairFields';
import type { KeyFormat, KeyPairType } from '../key-pairs/key-pair-types';

/** The captured modal shows the two key types as tiles side by side. */
const KEY_TYPE_COLUMNS = 2;

interface LaunchKeyPairFieldsProps {
  value: KeyPairDraft;
  onChange: (value: KeyPairDraft) => void;
  showErrors: boolean;
  /** The emulator's message for a refused name, for example a duplicate. */
  serverError?: string;
}

/**
 * The key pair fields as the launch wizard's key pair modal words them; the naming rule and
 * the defaults are the Key pairs area's.
 */
export function LaunchKeyPairFields({
  value,
  onChange,
  showErrors,
  serverError,
}: LaunchKeyPairFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Key pair name"
        description="Key pairs allow you to connect to your instance securely."
        constraintText={KEY_PAIR_NAME_CONSTRAINT}
        errorText={(showErrors ? validateKeyPairName(value.keyName) : undefined) ?? serverError}
        controlId="launch-new-key-name"
      >
        <Input
          controlId="launch-new-key-name"
          value={value.keyName}
          placeholder="Enter key pair name"
          onChange={({ detail }) => onChange({ ...value, keyName: detail.value })}
        />
      </FormField>
      <FormField label="Key pair type">
        <Tiles
          ariaLabel="Key pair type"
          columns={KEY_TYPE_COLUMNS}
          value={value.keyType}
          items={[
            {
              value: 'rsa',
              label: 'RSA',
              description: 'RSA encrypted private and public key pair',
            },
            {
              value: 'ed25519',
              label: 'ED25519',
              description: 'ED25519 encrypted private and public key pair',
            },
          ]}
          onChange={({ detail }) => onChange({ ...value, keyType: detail.value as KeyPairType })}
        />
      </FormField>
      <FormField label="Private key file format">
        <RadioGroup
          ariaLabel="Private key file format"
          value={value.keyFormat}
          items={[
            { value: 'pem', label: '.pem', description: 'For use with OpenSSH' },
            { value: 'ppk', label: '.ppk', description: 'For use with PuTTY' },
          ]}
          onChange={({ detail }) => onChange({ ...value, keyFormat: detail.value as KeyFormat })}
        />
      </FormField>
      <Alert type="warning">
        When prompted, store the private key in a secure and accessible location on your computer.{' '}
        <b>You will need it later to connect to your instance.</b>
      </Alert>
    </SpaceBetween>
  );
}
