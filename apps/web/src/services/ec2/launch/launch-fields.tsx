import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { LaunchDraft, LaunchDraftErrors, LaunchFormMode } from './launch-draft';

export const DONT_INCLUDE_LABEL = "Don't include in launch template";
/** The value of the "Don't include" option; null in the draft. */
const NOT_INCLUDED_VALUE = '';
const LAUNCH_PLACEHOLDER = 'Select';

/** What every section receives from the page that holds the draft. */
export interface LaunchSectionProps {
  mode: LaunchFormMode;
  draft: LaunchDraft;
  onChange: (changes: Partial<LaunchDraft>) => void;
  /** Empty until the first submit. */
  errors: LaunchDraftErrors;
}

/** The template forms start every select with "Don't include in launch template". */
export function withDontInclude(
  mode: LaunchFormMode,
  options: readonly SelectProps.Option[],
): SelectProps.Option[] {
  return mode === 'template'
    ? [{ value: NOT_INCLUDED_VALUE, label: DONT_INCLUDE_LABEL }, ...options]
    : [...options];
}

export function selectedOptionOf(
  options: readonly SelectProps.Option[],
  value: string | null,
): SelectProps.Option | null {
  return options.find((option) => option.value === (value ?? NOT_INCLUDED_VALUE)) ?? null;
}

export function placeholderOf(mode: LaunchFormMode): string {
  return mode === 'template' ? DONT_INCLUDE_LABEL : LAUNCH_PLACEHOLDER;
}

/** The value a select reports, null for "Don't include". */
export function chosenValue(option: SelectProps.Option): string | null {
  return option.value ? option.value : null;
}

interface ChoiceFieldProps {
  mode: LaunchFormMode;
  label: string;
  controlId: string;
  value: string | null;
  options: readonly SelectProps.Option[];
  onChange: (value: string | null) => void;
  description?: ReactNode;
  constraintText?: ReactNode;
  errorText?: string;
  secondaryControl?: ReactNode;
  disabled?: boolean;
  /** Replaces "Select", for a field that has a meaning while nothing is chosen. */
  placeholder?: string;
}

/** A select of Advanced details: "Select" in the launch form, "Don't include" in templates. */
export function ChoiceField({
  mode,
  label,
  controlId,
  value,
  options,
  onChange,
  description,
  constraintText,
  errorText,
  secondaryControl,
  disabled,
  placeholder = placeholderOf(mode),
}: ChoiceFieldProps) {
  const allOptions = withDontInclude(mode, options);
  return (
    <FormField
      label={label}
      info={<InfoLink topic={label} />}
      controlId={controlId}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
      secondaryControl={secondaryControl}
    >
      <Select
        controlId={controlId}
        options={allOptions}
        disabled={disabled}
        placeholder={placeholder}
        selectedOption={selectedOptionOf(allOptions, value)}
        onChange={({ detail }) => onChange(chosenValue(detail.selectedOption))}
      />
    </FormField>
  );
}

/** Enable / Disable selects store a boolean. */
export const ENABLE_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Enable' },
  { value: 'false', label: 'Disable' },
];

export function booleanValue(value: boolean | null): string | null {
  return value === null ? null : String(value);
}

export function toBoolean(value: string | null): boolean | null {
  return value === null ? null : value === 'true';
}
