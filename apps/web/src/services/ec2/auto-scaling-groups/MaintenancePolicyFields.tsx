import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import type { HealthyPercentageErrors } from './asg-forms';
import {
  MAINTENANCE_BEHAVIORS,
  type MaintenanceBehavior,
  type MaintenanceDraft,
  shownPercentages,
} from './instance-maintenance';

const TILE_COLUMNS = 2;

interface MaintenancePolicyFieldsProps {
  draft: MaintenanceDraft;
  errors: HealthyPercentageErrors;
  onChange: (changes: Partial<MaintenanceDraft>) => void;
}

/** The replacement behaviors and their percentages, in the create wizard and the edit dialog. */
export function MaintenancePolicyFields({ draft, errors, onChange }: MaintenancePolicyFieldsProps) {
  const { isMinFixed, isMaxFixed, minHealthy, maxHealthy } = shownPercentages(draft);
  return (
    <SpaceBetween size="l">
      <Tiles
        ariaLabel="Instance maintenance policy"
        columns={TILE_COLUMNS}
        value={draft.behavior}
        items={[...MAINTENANCE_BEHAVIORS]}
        onChange={({ detail }) => onChange({ behavior: detail.value as MaintenanceBehavior })}
      />
      {draft.behavior !== 'none' && (
        <FormField
          label="Set healthy percentage"
          description="How far the group may go below and above its desired capacity while it replaces instances."
        >
          <SpaceBetween direction="horizontal" size="l">
            <FormField label="Min" constraintText="0 to 100 percent" errorText={errors.minHealthy}>
              <Input
                type="number"
                inputMode="numeric"
                disabled={isMinFixed}
                value={minHealthy}
                onChange={({ detail }) => onChange({ minHealthy: detail.value })}
              />
            </FormField>
            <FormField
              label="Max"
              constraintText="100 to 200 percent"
              errorText={errors.maxHealthy}
            >
              <Input
                type="number"
                inputMode="numeric"
                disabled={isMaxFixed}
                value={maxHealthy}
                onChange={({ detail }) => onChange({ maxHealthy: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </FormField>
      )}
    </SpaceBetween>
  );
}
