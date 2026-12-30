import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';
import type { EncryptionValues } from './encryption-values';

interface EncryptionFieldsProps {
  values: EncryptionValues;
  errorText?: string;
  info?: ReactNode;
  onChange: (changes: Partial<EncryptionValues>) => void;
}

export function EncryptionFields({ values, errorText, info, onChange }: EncryptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Server-side encryption"
        info={info}
        description="You can use AWS Key Management Service (KMS) to create and manage keys and to control the use of encryption across a wide range of AWS services in your applications."
        stretch
      >
        <Checkbox
          checked={values.isEnabled}
          onChange={({ detail }) => onChange({ isEnabled: detail.checked })}
        >
          Enable server-side encryption for source records in Firehose stream
        </Checkbox>
      </FormField>
      {values.isEnabled && (
        <FormField label="Encryption key">
          <RadioGroup
            value={values.usesOwnKey ? 'customer' : 'aws'}
            items={[
              { value: 'aws', label: 'Use AWS owned key' },
              { value: 'customer', label: 'Use customer managed key' },
            ]}
            onChange={({ detail }) => onChange({ usesOwnKey: detail.value === 'customer' })}
          />
        </FormField>
      )}
      {values.isEnabled && values.usesOwnKey && (
        <KmsKeyField
          value={values.keyArn}
          description="Choose a key or enter its ARN."
          errorText={errorText}
          onChange={(keyArn) => onChange({ keyArn })}
        />
      )}
    </SpaceBetween>
  );
}
