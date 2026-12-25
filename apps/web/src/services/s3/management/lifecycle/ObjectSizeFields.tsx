import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { SIZE_UNITS, type SizeDraft, type SizeUnit } from './object-size';

const UNIT_OPTIONS = SIZE_UNITS.map((unit) => ({ value: unit, label: unit }));
const SIZE_COLUMNS = [{ colspan: 8 }, { colspan: 4 }];

interface SizeFieldProps {
  label: string;
  constraintText: string;
  value: SizeDraft;
  onChange: (value: SizeDraft) => void;
  errorText: string | undefined;
}

function SizeField({ label, constraintText, value, onChange, errorText }: SizeFieldProps) {
  // A FormField gives its ID and its label to every control in it, so the unit refuses both
  const unitControlId = useId();
  return (
    <FormField label={label} constraintText={constraintText} errorText={errorText}>
      <Grid gridDefinition={SIZE_COLUMNS}>
        <Input
          value={value.value}
          ariaLabel={label}
          inputMode="numeric"
          onChange={({ detail }) => onChange({ ...value, value: detail.value })}
        />
        <Select
          controlId={unitControlId}
          selectedOption={UNIT_OPTIONS.find((option) => option.value === value.unit) ?? null}
          options={UNIT_OPTIONS}
          ariaLabel={`Unit of the ${label.toLowerCase()}`}
          ariaLabelledby=""
          onChange={({ detail }) =>
            onChange({ ...value, unit: detail.selectedOption.value as SizeUnit })
          }
        />
      </Grid>
    </FormField>
  );
}

interface ObjectSizeFieldsProps {
  minObjectSize: SizeDraft;
  maxObjectSize: SizeDraft;
  onChange: (change: { minObjectSize?: SizeDraft; maxObjectSize?: SizeDraft }) => void;
  minErrorText: string | undefined;
  maxErrorText: string | undefined;
}

/** The "Object size" filter of a lifecycle rule. */
export function ObjectSizeFields({
  minObjectSize,
  maxObjectSize,
  onChange,
  minErrorText,
  maxErrorText,
}: ObjectSizeFieldsProps) {
  return (
    <FormField
      label="Object size"
      description={
        'You can limit the scope of this rule to apply to objects based on their size. For ' +
        'example, you can filter out objects that might not be cost effective to transition ' +
        'because of per-object fees.'
      }
    >
      <SpaceBetween size="m">
        <SizeField
          label="Minimum object size"
          constraintText="Optional. The rule applies to objects larger than this."
          value={minObjectSize}
          onChange={(value) => onChange({ minObjectSize: value })}
          errorText={minErrorText}
        />
        <SizeField
          label="Maximum object size"
          constraintText="Optional. The rule applies to objects smaller than this."
          value={maxObjectSize}
          onChange={(value) => onChange({ maxObjectSize: value })}
          errorText={maxErrorText}
        />
      </SpaceBetween>
    </FormField>
  );
}
