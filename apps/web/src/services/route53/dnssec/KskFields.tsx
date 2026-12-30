import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { kmsKeyOptionLabel } from '../../../components/kms-key-options';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { useKeys } from '../../kms/kms-queries';
import type { KeySigningKey } from '../route53-types';
import { type KskFormErrors, type KskFormValues, kmsKeysFor } from './ksk-form';

interface KskFieldsProps {
  values: KskFormValues;
  errors: KskFormErrors;
  keySigningKeys: readonly KeySigningKey[];
  onChange: (change: Partial<KskFormValues>) => void;
}

/** The name of a new key-signing key and the key of KMS behind it. Built without a capture. */
export function KskFields({ values, errors, keySigningKeys, onChange }: KskFieldsProps) {
  const keys = useKeys('CUSTOMER');
  const options = kmsKeysFor(keys.data ?? [], keySigningKeys).map((key) => ({
    value: key.arn,
    label: kmsKeyOptionLabel(key),
    description: key.keyId,
  }));
  return (
    <SpaceBetween size="m">
      <FormField
        label="KSK name"
        constraintText="3 to 128 letters, numbers and underscores."
        errorText={errors.name}
        stretch
      >
        <Input
          value={values.name}
          spellcheck={false}
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label="Customer managed key"
        description="An asymmetric key of KMS that signs, with the key spec ECC_NIST_P256."
        stretch
      >
        <RadioGroup
          value={values.kmsKeySource}
          items={[
            {
              value: 'new',
              label: 'Create customer managed key',
              description: 'With the key policy that Route 53 needs to sign with it.',
            },
            { value: 'existing', label: 'Choose customer managed key' },
          ]}
          onChange={({ detail }) =>
            onChange({ kmsKeySource: detail.value as KskFormValues['kmsKeySource'] })
          }
        />
      </FormField>
      {values.kmsKeySource === 'new' ? (
        <FormField label="Alias of the new key" errorText={errors.newAlias} stretch>
          <Input
            value={values.newAlias}
            spellcheck={false}
            onChange={({ detail }) => onChange({ newAlias: detail.value })}
          />
        </FormField>
      ) : (
        <FormField
          label="Key"
          constraintText="Its key policy must allow dnssec-route53.amazonaws.com to sign. The emulator doesn't check it."
          errorText={errors.kmsKeyArn}
          stretch
        >
          <Select
            filteringType="auto"
            placeholder="Choose a key"
            options={options}
            selectedOption={options.find(({ value }) => value === values.kmsKeyArn) ?? null}
            onChange={({ detail }) => onChange({ kmsKeyArn: detail.selectedOption.value ?? null })}
            empty="No key that signs with ECC_NIST_P256"
            {...lookupStatusProps(keys, 'Loading keys')}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
