import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import { useMemo, useState } from 'react';

import { MAX_INSTANCE_TYPES } from './capacity-form';
import type { OperatingSystem } from './capacity-types';
import { ChooseInstanceTypesPanel } from './ChooseInstanceTypesPanel';
import { instanceTypeOptions, useInstanceTypes } from './instance-type-options';

interface InstanceTypesFieldProps {
  operatingSystem: OperatingSystem;
  value: readonly string[];
  errorText: string | null | undefined;
  onChange: (instanceTypes: string[]) => void;
}

/** "Allowed instance types": a list to search in, and the panel with their properties. */
export function InstanceTypesField({
  operatingSystem,
  value,
  errorText,
  onChange,
}: InstanceTypesFieldProps) {
  const { data, isPending, error } = useInstanceTypes();
  const [isChoosing, setIsChoosing] = useState(false);
  const options = useMemo(
    () => instanceTypeOptions(data ?? [], operatingSystem),
    [data, operatingSystem],
  );

  return (
    <>
      <FormField
        label="Allowed instance types"
        description="Include EC2 instance types that meet your workload requirements."
        constraintText={`Max is ${MAX_INSTANCE_TYPES}.`}
        errorText={errorText}
        secondaryControl={
          <Button formAction="none" onClick={() => setIsChoosing(true)}>
            Choose instance types
          </Button>
        }
      >
        <Multiselect
          ariaLabel="Allowed instance types"
          filteringType="auto"
          virtualScroll
          // A duplicated type stays shown when it is not in the list, such as "m5.*"
          selectedOptions={value.map(
            (type) =>
              options.find((option) => option.value === type) ?? { value: type, label: type },
          )}
          options={options}
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading instance types"
          errorText="The instance types could not be loaded."
          empty="No instance types found"
          placeholder="Choose instance types"
          deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
          onChange={({ detail }) =>
            onChange(detail.selectedOptions.map((option) => option.value ?? ''))
          }
        />
      </FormField>
      {isChoosing && (
        <ChooseInstanceTypesPanel
          operatingSystem={operatingSystem}
          value={value}
          onDismiss={() => setIsChoosing(false)}
          onChoose={(instanceTypes) => {
            onChange(instanceTypes);
            setIsChoosing(false);
          }}
        />
      )}
    </>
  );
}
