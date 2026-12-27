import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { GuardrailFormValues } from '../guardrail-form';
import { GUARDRAIL_PROFILES } from '../guardrail-tiers';

const PROFILE_OPTIONS: SelectProps.Option[] = GUARDRAIL_PROFILES.map(({ id, name, regions }) => ({
  value: id,
  label: name,
  description: id,
  tags: [...regions],
}));

interface CrossRegionFieldsProps {
  values: GuardrailFormValues;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** The "Cross-Region inference" section, built without a capture from the user guide. */
export function CrossRegionFields({ values, onChange }: CrossRegionFieldsProps) {
  const { crossRegionEnabled, guardrailProfileId } = values;
  // A stored profile that is not in the list stays the chosen one
  const selected = PROFILE_OPTIONS.find(({ value }) => value === guardrailProfileId) ?? {
    value: guardrailProfileId,
    label: guardrailProfileId,
  };
  return (
    <SpaceBetween size="m">
      <Checkbox
        checked={crossRegionEnabled}
        description="Routes the requests of a policy evaluation to an AWS Region within your geography. The emulator has one Region, so it routes nothing."
        onChange={({ detail }) => onChange({ crossRegionEnabled: detail.checked })}
      >
        Enable Cross-Region inference for your guardrail
      </Checkbox>
      {crossRegionEnabled && (
        <FormField
          label="Guardrail profile"
          description="Defines the destination AWS Regions where guardrail inference requests can be routed."
        >
          <Select
            selectedOption={selected}
            options={
              PROFILE_OPTIONS.includes(selected) ? PROFILE_OPTIONS : [...PROFILE_OPTIONS, selected]
            }
            triggerVariant="option"
            onChange={({ detail }) =>
              onChange({ guardrailProfileId: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
