import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { KmsKeyField } from '../../../components/KmsKeyField';
import {
  type Encryption,
  iopsConstraint,
  takesIops,
  THROUGHPUT_CONSTRAINT,
  type VolumeSettingsDraft,
  type VolumeSettingsErrors,
} from './capacity-form';
import { NumberField } from './NumberField';

interface VolumeSettingsFieldsProps {
  settings: VolumeSettingsDraft;
  onChange: (changes: Partial<VolumeSettingsDraft>) => void;
  errors: VolumeSettingsErrors | undefined;
}

const ENCRYPTION_OPTIONS: { value: Encryption; label: string }[] = [
  { value: 'default', label: 'Service default (encrypted)' },
  { value: 'on', label: 'Encrypted' },
  { value: 'off', label: 'Not encrypted' },
];

/**
 * The performance and the encryption of one volume. A setting that does not fit the volume type
 * shows only while it has a value, as a duplicated capacity provider can have one.
 */
export function VolumeSettingsFields({ settings, onChange, errors }: VolumeSettingsFieldsProps) {
  const { type, iops, throughput, encryption, kmsKeyArn } = settings;

  return (
    <ColumnLayout columns={2}>
      {(takesIops(type) || iops) && (
        <NumberField
          label="IOPS"
          constraintText={iopsConstraint(type)}
          value={iops}
          errorText={errors?.iops}
          onChange={(value) => onChange({ iops: value, droppedNote: null })}
        />
      )}
      {(type === 'gp3' || throughput) && (
        <NumberField
          label="Throughput"
          constraintText={THROUGHPUT_CONSTRAINT}
          value={throughput}
          errorText={errors?.throughput}
          onChange={(value) => onChange({ throughput: value, droppedNote: null })}
        />
      )}
      <FormField label="Encryption">
        <Select
          selectedOption={ENCRYPTION_OPTIONS.find(({ value }) => value === encryption) ?? null}
          options={ENCRYPTION_OPTIONS}
          onChange={({ detail }) => {
            const chosen = detail.selectedOption.value as Encryption;
            // The key has no field without encryption
            onChange({ encryption: chosen, ...(chosen === 'off' ? { kmsKeyArn: '' } : {}) });
          }}
        />
      </FormField>
      {(encryption !== 'off' || kmsKeyArn) && (
        <KmsKeyField
          label="AWS KMS key"
          description="Choose a key or enter its ARN. Without one, EBS uses its default key."
          value={kmsKeyArn}
          onChange={(value) => onChange({ kmsKeyArn: value.trim() })}
          errorText={errors?.kmsKeyArn ?? undefined}
        />
      )}
    </ColumnLayout>
  );
}
