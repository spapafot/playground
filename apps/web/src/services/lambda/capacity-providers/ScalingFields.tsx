import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ScalingDraft, ScalingErrors } from './scaling-form';

const SCALING_MODES = [
  {
    value: 'Auto',
    label: 'Automatic',
    description: 'Lambda chooses the scaling policy and adjusts it to the load.',
  },
  {
    value: 'Manual',
    label: 'Manual',
    description: 'Lambda adds and removes instances to hold the average CPU utilization you set.',
  },
];

interface ScalingFieldsProps {
  value: ScalingDraft;
  errors: ScalingErrors;
  onChange: (value: ScalingDraft) => void;
}

/** "Auto scaling" of a capacity provider: the only settings that can change later. */
export function ScalingFields({ value, errors, onChange }: ScalingFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <span>
            Maximum vCPU count - <i>optional</i>
          </span>
        }
        description="The most vCPUs that the instances of this capacity provider can have together."
        constraintText="From 2 to 15000. Leave it empty for the default of Lambda."
        errorText={errors.maxVCpuCount}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={value.maxVCpuCount}
          ariaLabel="Maximum vCPU count"
          onChange={({ detail }) => onChange({ ...value, maxVCpuCount: detail.value })}
        />
      </FormField>
      <FormField label="Scaling mode">
        <RadioGroup
          ariaLabel="Scaling mode"
          value={value.mode}
          items={SCALING_MODES}
          onChange={({ detail }) =>
            onChange({ ...value, mode: detail.value === 'Manual' ? 'Manual' : 'Auto' })
          }
        />
      </FormField>
      {value.mode === 'Manual' && (
        <FormField
          label="Target CPU utilization (%)"
          errorText={errors.targetCpuUtilization}
          constraintText="From 1 to 100."
        >
          <Input
            type="number"
            inputMode="numeric"
            value={value.targetCpuUtilization}
            ariaLabel="Target CPU utilization (%)"
            onChange={({ detail }) => onChange({ ...value, targetCpuUtilization: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
