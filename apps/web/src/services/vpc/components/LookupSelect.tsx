import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { ApiError } from '../../../api/client';
import { lookupStatusProps } from '../../ec2/components/network-select-status';

interface LookupSelectProps {
  /** Pass the FormField's controlId so the label names the control. */
  controlId?: string;
  ariaLabel?: string;
  /** The query the options come from, for the loading and error states. */
  lookup: { isPending: boolean; error: ApiError | null; refetch: () => unknown };
  options: readonly SelectProps.Option[];
  selectedValue: string | null;
  onChange: (value: string) => void;
  /** In running text and plural, for example "route tables". */
  resourceLabel: string;
  placeholder: string;
  empty?: string;
  disabled?: boolean;
  invalid?: boolean;
}

/** A picker over the resources of one lookup, with its loading, error and empty states. */
export function LookupSelect({
  controlId,
  ariaLabel,
  lookup,
  options,
  selectedValue,
  onChange,
  resourceLabel,
  placeholder,
  empty = `No ${resourceLabel} found`,
  disabled,
  invalid,
}: LookupSelectProps) {
  return (
    <Select
      controlId={controlId}
      ariaLabel={ariaLabel}
      disabled={disabled}
      invalid={invalid}
      placeholder={placeholder}
      filteringType="auto"
      empty={empty}
      options={options}
      selectedOption={options.find((option) => option.value === selectedValue) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      {...lookupStatusProps(lookup, `Loading ${resourceLabel}`)}
    />
  );
}
