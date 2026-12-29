import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import type { Encryption } from './capacity-form';

const ENCRYPTION_OPTIONS: { value: Encryption; label: string }[] = [
  { value: 'default', label: 'Service default (encrypted)' },
  { value: 'on', label: 'Encrypted' },
  { value: 'off', label: 'Not encrypted' },
];

interface EncryptionSelectProps {
  value: Encryption;
  onChange: (value: Encryption) => void;
}

/** The console has no such field: the service also takes a volume without encryption. */
export function EncryptionSelect({ value, onChange }: EncryptionSelectProps) {
  return (
    <FormField label="Encryption">
      <Select
        selectedOption={ENCRYPTION_OPTIONS.find((option) => option.value === value) ?? null}
        options={ENCRYPTION_OPTIONS}
        onChange={({ detail }) => onChange(detail.selectedOption.value as Encryption)}
      />
    </FormField>
  );
}
