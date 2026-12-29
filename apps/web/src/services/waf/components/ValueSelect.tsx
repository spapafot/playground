import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

interface ValueSelectProps {
  label: string;
  value: string;
  options: SelectProps.Options;
  onChange: (value: string) => void;
  description?: ReactNode;
  constraintText?: ReactNode;
  errorText?: string;
  placeholder?: string;
  /** For a long list, adds a search field. */
  hasSearch?: boolean;
  statusType?: SelectProps['statusType'];
  loadingText?: string;
  empty?: ReactNode;
  secondaryControl?: ReactNode;
}

function findOption(options: SelectProps.Options, value: string): SelectProps.Option | undefined {
  return options
    .flatMap((option) => ('options' in option ? option.options : [option]))
    .find((option) => option.value === value);
}

/** A labelled select that works with values. A value that is not in the list shows as it is. */
export function ValueSelect({
  label,
  value,
  options,
  onChange,
  description,
  constraintText,
  errorText,
  placeholder,
  hasSearch = false,
  statusType,
  loadingText,
  empty,
  secondaryControl,
}: ValueSelectProps) {
  const selected = findOption(options, value) ?? (value ? { value, label: value } : null);
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
      secondaryControl={secondaryControl}
    >
      <Select
        selectedOption={selected}
        options={options}
        placeholder={placeholder}
        filteringType={hasSearch ? 'auto' : 'none'}
        filteringAriaLabel={hasSearch ? `Search: ${label}` : undefined}
        statusType={statusType}
        loadingText={loadingText}
        empty={empty}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
