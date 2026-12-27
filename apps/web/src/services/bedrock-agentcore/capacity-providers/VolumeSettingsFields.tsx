import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { KmsKeyField } from '../../../components/KmsKeyField';
import type { Encryption, VolumeSettingsDraft, VolumeSettingsErrors } from './capacity-form';
import type { VolumeType } from './capacity-types';
import { NumberField } from './NumberField';

interface VolumeSettingsFieldsProps {
  settings: VolumeSettingsDraft;
  onChange: (changes: Partial<VolumeSettingsDraft>) => void;
  errors: VolumeSettingsErrors | undefined;
}

const IOPS_RANGES: Partial<Record<VolumeType, string>> = {
  gp3: '3,000 to 80,000',
  io1: '100 to 64,000',
  io2: '100 to 256,000',
};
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
  const iopsRange = IOPS_RANGES[type];

  return (
    <ColumnLayout columns={2}>
      {(iopsRange || iops) && (
        <NumberField
          label="IOPS"
          constraintText={
            iopsRange ? `From ${iopsRange} for ${type}.` : 'Only for gp3, io1 and io2 volumes.'
          }
          value={iops}
          errorText={errors?.iops}
          onChange={(value) => onChange({ iops: value, droppedNote: null })}
        />
      )}
      {(type === 'gp3' || throughput) && (
        <NumberField
          label="Throughput"
          constraintText="In MiB/s, from 125 to 2,000. Only for gp3 volumes."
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
