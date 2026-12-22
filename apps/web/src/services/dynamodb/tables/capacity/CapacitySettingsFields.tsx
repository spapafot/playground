import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';

import type { BillingMode } from '../../dynamodb-types';
import {
  CAPACITY_UNITS_CONSTRAINT,
  type CapacityErrors,
  type CapacityValues,
} from './capacity-form';

const CAPACITY_MODE_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'PAY_PER_REQUEST',
    label: 'On-demand',
    description:
      'Simplify billing by paying for the actual reads and writes your application performs.',
  },
  {
    value: 'PROVISIONED',
    label: 'Provisioned',
    description: 'Manage and optimize your costs by allocating read/write capacity in advance.',
  },
];

interface CapacitySettingsFieldsProps {
  values: CapacityValues;
  errors: CapacityErrors;
  onChange: (changes: Partial<CapacityValues>) => void;
}

/** "Capacity mode" tiles and, for provisioned tables, the read and write capacity units. */
export function CapacitySettingsFields({ values, errors, onChange }: CapacitySettingsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Capacity mode" stretch>
        <Tiles
          ariaLabel="Capacity mode"
          columns={2}
          value={values.billingMode}
          items={CAPACITY_MODE_TILES}
          onChange={({ detail }) => onChange({ billingMode: detail.value as BillingMode })}
        />
      </FormField>
      {values.billingMode === 'PROVISIONED' && (
        <SpaceBetween size="l">
          <FormField
            label="Read capacity units"
            constraintText={CAPACITY_UNITS_CONSTRAINT}
            errorText={errors.readCapacity}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={values.readCapacity}
              onChange={({ detail }) => onChange({ readCapacity: detail.value })}
            />
          </FormField>
          <FormField
            label="Write capacity units"
            constraintText={CAPACITY_UNITS_CONSTRAINT}
            errorText={errors.writeCapacity}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={values.writeCapacity}
              onChange={({ detail }) => onChange({ writeCapacity: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
