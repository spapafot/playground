import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';

interface ResourceOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  /** Why a disabled resource can't be chosen. */
  disabledReason?: string;
}

interface ResourceSelectFieldProps<Item> {
  label: string;
  /** Plural and in lower case, for example "gateways". */
  resourceLabel: string;
  placeholder: string;
  query: UseQueryResult<Item[], ApiError>;
  toOption: (item: Item) => ResourceOption;
  /** Empty for nothing chosen. */
  value: string;
  /** What the field says for a stored value that is not in the list. */
  storedLabel?: string;
  onChange: (value: string) => void;
  errorText?: string | null;
  /** Disables the field and says what has to be chosen first. */
  disabledReason?: string;
}

/** Built without a capture: one resource that another one refers to. */
export function ResourceSelectField<Item>({
  label,
  resourceLabel,
  placeholder,
  query,
  toOption,
  value,
  storedLabel = value,
  onChange,
  errorText,
  disabledReason,
}: ResourceSelectFieldProps<Item>) {
  const { data, isPending, error, refetch } = query;
  const options = (data ?? []).map(toOption);
  const chosen = options.find((option) => option.value === value) ?? {
    value,
    label: data ? `${storedLabel} (deleted)` : storedLabel,
  };
  return (
    <FormField label={label} errorText={errorText} constraintText={disabledReason}>
      <Select
        selectedOption={value ? chosen : null}
        options={options}
        placeholder={placeholder}
        disabled={disabledReason !== undefined}
        filteringType="auto"
        filteringAriaLabel={`Find ${resourceLabel}`}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText={`Loading ${resourceLabel}`}
        errorText={`The ${resourceLabel} could not be loaded.`}
        recoveryText="Retry"
        onLoadItems={() => {
          if (error) void refetch();
        }}
        empty={`No ${resourceLabel}`}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
