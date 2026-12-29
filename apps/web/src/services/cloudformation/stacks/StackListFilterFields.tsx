import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import Toggle from '@cloudscape-design/components/toggle';

import { STATUS_FILTER_LABELS, type StatusFilter } from '../stack-status';
import type { StackListFilters } from './stack-list';

const OPTIONS = Object.entries(STATUS_FILTER_LABELS).map(([value, label]) => ({ value, label }));

export function StatusFilterSelect({ filters }: { filters: StackListFilters }) {
  return (
    <FormField label="Filter status">
      <Select
        selectedOption={{ value: filters.status, label: STATUS_FILTER_LABELS[filters.status] }}
        options={OPTIONS}
        onChange={({ detail }) => filters.setStatus(detail.selectedOption.value as StatusFilter)}
      />
    </FormField>
  );
}

export function NestedToggle({ filters }: { filters: StackListFilters }) {
  return (
    <Toggle
      checked={filters.showsNested}
      onChange={({ detail }) => filters.setShowsNested(detail.checked)}
    >
      View nested
    </Toggle>
  );
}
