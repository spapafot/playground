import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useId, useState } from 'react';

import type { ApiError } from '../../../../api/client';

/** The one option when there is exactly one, so the common case needs no choice. */
export function useChoice(options: readonly SelectProps.Option[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const onlyOption = options.length === 1 ? (options[0]?.value ?? null) : null;
  return { chosenId: selectedId ?? onlyOption, setSelectedId };
}

interface ChoiceFieldProps {
  label: string;
  description: string;
  placeholder: string;
  empty: string;
  loadingText: string;
  query: { isPending: boolean; error: ApiError | null };
  options: SelectProps.Option[];
  chosenId: string | null;
  onChange: (id: string) => void;
}

/** One resource of another area to act on, offered as the console offers it: a select. */
export function ChoiceField({
  label,
  description,
  placeholder,
  empty,
  loadingText,
  query,
  options,
  chosenId,
  onChange,
}: ChoiceFieldProps) {
  const controlId = useId();
  let statusType: SelectProps['statusType'] = 'finished';
  if (query.isPending) statusType = 'loading';
  else if (query.error) statusType = 'error';
  return (
    <FormField label={label} description={description} controlId={controlId}>
      <Select
        controlId={controlId}
        placeholder={placeholder}
        filteringType="auto"
        empty={empty}
        statusType={statusType}
        loadingText={loadingText}
        errorText={query.error?.message}
        options={options}
        selectedOption={options.find((option) => option.value === chosenId) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
