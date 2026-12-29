import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { OptionalLabel } from './OptionalLabel';

export type SuggestionsQuery = Pick<
  UseQueryResult<AutosuggestProps.Option[], ApiError>,
  'data' | 'isPending' | 'isError' | 'error'
>;

interface SuggestFieldProps {
  label: string;
  isOptional?: boolean;
  description?: string;
  placeholder: string;
  value: string;
  query: SuggestionsQuery;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

/** The resources to choose from. A typed value works too, also when the list can't load. */
export function SuggestField({
  label,
  isOptional = false,
  description,
  placeholder,
  value,
  query,
  errorText,
  onChange,
}: SuggestFieldProps) {
  return (
    <FormField
      label={isOptional ? <OptionalLabel>{label}</OptionalLabel> : label}
      description={description}
      errorText={errorText}
    >
      <Autosuggest
        value={value}
        options={query.data ?? []}
        statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
        loadingText="Loading"
        errorText={query.error ? `The list could not be loaded: ${query.error.message}` : undefined}
        empty="Nothing found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder={placeholder}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
