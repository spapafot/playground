import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { IMAGE_DATA_TYPE, isFixedDataType, tierErrorOf } from '../data-types';
import type { ParameterTier } from '../ssm-types';

const FIXED_TEXT = 'A parameter with this data type cannot change it.';
const IMAGE_TEXT =
  'The value has to be the ID of an available AMI. Parameter Store looks it up before it saves the parameter.';

interface DataTypeFieldProps {
  value: string;
  options: readonly string[];
  tier: ParameterTier;
  errorText?: string;
  /** True for the data type of a stored parameter that has to stay. */
  isStored?: boolean;
  onChange: (dataType: string) => void;
  onSwitchToAdvanced: () => void;
}

function constraintOf(dataType: string, isFixed: boolean): string | undefined {
  const texts = [
    ...(isFixed ? [FIXED_TEXT] : []),
    ...(dataType === IMAGE_DATA_TYPE ? [IMAGE_TEXT] : []),
  ];
  return texts.length > 0 ? texts.join(' ') : undefined;
}

export function DataTypeField({
  value,
  options,
  tier,
  errorText,
  isStored = false,
  onChange,
  onSwitchToAdvanced,
}: DataTypeFieldProps) {
  const needsAdvanced = tierErrorOf(value, tier) !== undefined;
  const isFixed = isStored && isFixedDataType(value);

  return (
    <SpaceBetween size="s">
      <FormField
        label="Data type"
        errorText={errorText}
        constraintText={constraintOf(value, isFixed)}
        stretch
      >
        <Select
          selectedOption={{ value, label: value }}
          options={options.map((name) => ({ value: name, label: name }))}
          disabled={isFixed}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? value)}
        />
      </FormField>
      {needsAdvanced && (
        <Alert
          type="info"
          header="This data type requires the Advanced tier"
          action={
            <Button formAction="none" onClick={onSwitchToAdvanced}>
              Switch to advanced
            </Button>
          }
        >
          Switch the tier, or choose a data type that standard parameters have.
        </Alert>
      )}
    </SpaceBetween>
  );
}
