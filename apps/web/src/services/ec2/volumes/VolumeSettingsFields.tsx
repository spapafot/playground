import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import {
  NOT_APPLICABLE,
  VOLUME_TYPE_LIMITS,
  changeVolumeType,
  gp2Iops,
  iopsConstraint,
  limitsOf,
  sizeConstraint,
  throughputConstraint,
  type VolumeSettingsDraft,
  type VolumeSettingsErrors,
} from './volume-type-limits';
import type { VolumeTypeName } from './volumes-types';

import './ebs-forms.css';

const TYPE_OPTIONS = VOLUME_TYPE_LIMITS.map((limits) => ({
  value: limits.value,
  label: limits.label,
}));

interface VolumeSettingsFieldsProps {
  draft: VolumeSettingsDraft;
  errors: VolumeSettingsErrors;
  onChange: (draft: VolumeSettingsDraft) => void;
  /** Replaces the size constraint, for example with Modify volume's minimum. */
  sizeConstraintText?: string;
}

/** Volume type, Size, IOPS and Throughput, as on Create volume and Modify volume. */
export function VolumeSettingsFields({
  draft,
  errors,
  onChange,
  sizeConstraintText,
}: VolumeSettingsFieldsProps) {
  const limits = limitsOf(draft.volumeType);
  const gp2Value = draft.volumeType === 'gp2' ? String(gp2Iops(Number(draft.size) || 0)) : '';

  return (
    <SpaceBetween size="l">
      <FormField
        label="Volume type"
        info={<InfoLink topic="Volume type" />}
        controlId="volume-type"
      >
        <div className="playground-ebs-field-wide">
          <Select
            controlId="volume-type"
            options={TYPE_OPTIONS}
            selectedOption={
              TYPE_OPTIONS.find((option) => option.value === draft.volumeType) ?? null
            }
            onChange={({ detail }) =>
              onChange(changeVolumeType(draft, detail.selectedOption.value as VolumeTypeName))
            }
          />
        </div>
      </FormField>
      <FormField
        label="Size (GiB)"
        info={<InfoLink topic="Size (GiB)" />}
        constraintText={errors.size ? undefined : (sizeConstraintText ?? sizeConstraint(limits))}
        errorText={errors.size}
        controlId="volume-size"
      >
        <div className="playground-ebs-field-size">
          <Input
            controlId="volume-size"
            type="number"
            inputMode="numeric"
            value={draft.size}
            invalid={Boolean(errors.size)}
            onChange={({ detail }) => onChange({ ...draft, size: detail.value })}
          />
        </div>
      </FormField>
      <FormField
        label="IOPS"
        info={<InfoLink topic="IOPS" />}
        constraintText={errors.iops ? undefined : iopsConstraint(limits)}
        errorText={errors.iops}
        controlId="volume-iops"
      >
        <div className="playground-ebs-field-number">
          <Input
            controlId="volume-iops"
            type={limits.iops ? 'number' : 'text'}
            inputMode="numeric"
            value={limits.iops ? draft.iops : gp2Value || NOT_APPLICABLE}
            disabled={!limits.iops}
            invalid={Boolean(errors.iops)}
            onChange={({ detail }) => onChange({ ...draft, iops: detail.value })}
          />
        </div>
      </FormField>
      <FormField
        label="Throughput (MiB/s)"
        info={<InfoLink topic="Throughput (MiB/s)" />}
        constraintText={errors.throughput ? undefined : throughputConstraint(limits)}
        errorText={errors.throughput}
        controlId="volume-throughput"
      >
        <div className="playground-ebs-field-number">
          <Input
            controlId="volume-throughput"
            type={limits.throughput ? 'number' : 'text'}
            inputMode="numeric"
            value={limits.throughput ? draft.throughput : NOT_APPLICABLE}
            disabled={!limits.throughput}
            invalid={Boolean(errors.throughput)}
            onChange={({ detail }) => onChange({ ...draft, throughput: detail.value })}
          />
        </div>
      </FormField>
    </SpaceBetween>
  );
}
