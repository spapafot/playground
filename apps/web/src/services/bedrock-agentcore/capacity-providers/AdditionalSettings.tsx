import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { SubSection } from '../components/SubSection';
import {
  type CapacitySectionProps,
  hasAdditionalSettings,
  hasError,
  type LaunchDraft,
  withVolumeType,
} from './capacity-form';
import { MONITORING_LABELS, VOLUME_TYPE_OPTIONS, volumeTypeOption } from './capacity-format';
import type { VolumeType } from './capacity-types';
import { VolumeSettingsFields } from './VolumeSettingsFields';

const MONITORING_OPTIONS = [
  { value: '', label: 'Service default' },
  ...Object.entries(MONITORING_LABELS).map(([value, label]) => ({ value, label })),
];

/** What the service takes too, but the console has no fields for. */
export function AdditionalSettings({ values, onChange, errors }: CapacitySectionProps) {
  const { launch, rootVolume } = values;
  const [startsOpen] = useState(() => hasAdditionalSettings(values));
  return (
    <SubSection
      header="Monitoring and root volume"
      isOptional
      description="Settings of the service that the AWS console does not offer."
      startsOpen={startsOpen}
      hasError={hasError(errors?.rootVolume)}
    >
      <SpaceBetween size="l">
        <FormField label="Monitoring">
          <Select
            selectedOption={
              MONITORING_OPTIONS.find(({ value }) => value === launch.monitoring) ?? null
            }
            options={MONITORING_OPTIONS}
            onChange={({ detail }) =>
              onChange({
                launch: {
                  ...launch,
                  monitoring: detail.selectedOption.value as LaunchDraft['monitoring'],
                },
              })
            }
          />
        </FormField>
        <FormField label="Root volume type" warningText={rootVolume.droppedNote}>
          <Select
            selectedOption={volumeTypeOption(rootVolume.type)}
            options={VOLUME_TYPE_OPTIONS}
            onChange={({ detail }) =>
              onChange({
                rootVolume: withVolumeType(rootVolume, detail.selectedOption.value as VolumeType),
              })
            }
          />
        </FormField>
        <VolumeSettingsFields
          settings={rootVolume}
          onChange={(changes) => onChange({ rootVolume: { ...rootVolume, ...changes } })}
          errors={errors?.rootVolume}
        />
      </SpaceBetween>
    </SubSection>
  );
}
