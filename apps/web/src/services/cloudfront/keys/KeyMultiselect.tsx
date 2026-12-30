import type { UseQueryResult } from '@tanstack/react-query';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ApiError } from '../../../api/client';

interface KeyMultiselectProps {
  label: string;
  description?: string;
  placeholder: string;
  /** What the list has, for example "public key". */
  resource: string;
  createHref: string;
  query: UseQueryResult<{ id: string; name: string }[], ApiError>;
  selectedIds: readonly string[];
  error?: string;
  onChange: (ids: string[]) => void;
}

/** Chooses public keys, or the groups that have them. Two of them can have similar names. */
export function KeyMultiselect({
  label,
  description,
  placeholder,
  resource,
  createHref,
  query,
  selectedIds,
  error,
  onChange,
}: KeyMultiselectProps) {
  const options = (query.data ?? []).map(({ id, name }) => ({
    value: id,
    label: name || id,
    description: id,
  }));
  return (
    <FormField
      label={label}
      description={description}
      errorText={error}
      secondaryControl={
        <Button
          iconName="refresh"
          formAction="none"
          ariaLabel={`Refresh the list of ${resource}s`}
          loading={query.isFetching && !query.isPending}
          onClick={() => void query.refetch()}
        />
      }
    >
      <SpaceBetween size="xxs">
        <Multiselect
          // The ID stands for a name that isn't there yet
          selectedOptions={selectedIds.map(
            (id) => options.find((option) => option.value === id) ?? { value: id, label: id },
          )}
          options={options}
          placeholder={placeholder}
          filteringType="auto"
          deselectAriaLabel={(option) => `Remove ${option.label}`}
          statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
          loadingText={`Loading ${resource}s`}
          errorText={`The ${resource}s could not be loaded.`}
          recoveryText="Retry"
          onLoadItems={() => query.isError && void query.refetch()}
          empty={`No ${resource}s`}
          noMatch="No matches"
          onChange={({ detail }) =>
            onChange(detail.selectedOptions.map((option) => option.value ?? ''))
          }
        />
        <Link external href={createHref}>
          Create {resource}
        </Link>
      </SpaceBetween>
    </FormField>
  );
}
