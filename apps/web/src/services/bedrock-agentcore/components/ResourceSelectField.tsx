import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';

interface ResourceOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  /** Why a disabled resource can't be chosen. */
  disabledReason?: string;
}

/** The parts of a query result that the field reads. */
export interface ResourceListQuery<Item> {
  data: Item[] | undefined;
  isPending: boolean;
  error: ApiError | null;
  refetch: () => unknown;
}

interface ResourceSelectFieldProps<Item> {
  label: string;
  description?: ReactNode;
  /** Buttons next to the field, for example the one that opens the chosen resource. */
  secondaryControl?: ReactNode;
  /** Plural and in lower case, for example "gateways". */
  resourceLabel: string;
  placeholder: string;
  query: ResourceListQuery<Item>;
  toOption: (item: Item) => ResourceOption;
  /** Empty for nothing chosen. */
  value: string;
  /** What the field says for a stored value that is not in the list. */
  storedLabel?: string;
  onChange: (value: string) => void;
  errorText?: string | null;
  /** Disables the field and says what has to be chosen first. */
  disabledReason?: string;
  /** Disables the field without a word, for one whose place in the row says why. */
  isDisabled?: boolean;
}

/** Built without a capture: one resource that another one refers to. */
export function ResourceSelectField<Item>({
  label,
  description,
  secondaryControl,
  resourceLabel,
  placeholder,
  query,
  toOption,
  value,
  storedLabel = value,
  onChange,
  errorText,
  disabledReason,
  isDisabled = disabledReason !== undefined,
}: ResourceSelectFieldProps<Item>) {
  const { data, isPending, error, refetch } = query;
  const options = (data ?? []).map(toOption);
  const chosen = options.find((option) => option.value === value) ?? {
    value,
    label: data ? `${storedLabel} (deleted)` : storedLabel,
  };
  return (
    <FormField
      label={label}
      description={description}
      secondaryControl={secondaryControl}
      errorText={errorText}
      constraintText={disabledReason}
    >
      <Select
        selectedOption={value ? chosen : null}
        options={options}
        placeholder={placeholder}
        disabled={isDisabled}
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
