import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { TableSummary } from '../dynamodb-types';
import { collectTagKeys, collectTagValues, type TagFilter } from './table-filters';

const ANY_TAG_KEY_OPTION: SelectProps.Option = { value: '', label: 'Any tag key' };
const ANY_TAG_VALUE_OPTION: SelectProps.Option = { value: '', label: 'Any tag value' };
// Tag values can be empty, so real values carry a prefix to tell them from "Any tag value"
const TAG_VALUE_PREFIX = '=';

function toKeyOption(tagKey: string): SelectProps.Option {
  return { value: tagKey, label: tagKey };
}

function toValueOption(tagValue: string): SelectProps.Option {
  return { value: `${TAG_VALUE_PREFIX}${tagValue}`, label: tagValue || '(empty value)' };
}

interface TagFilterSelectsProps {
  tables: readonly TableSummary[];
  filter: TagFilter;
  onChange: (filter: TagFilter) => void;
}

/** The console's "Filter by tag" and "Filter by tag value" selects, as two grid cells. */
export function TagKeySelect({ tables, filter, onChange }: TagFilterSelectsProps) {
  const options = [ANY_TAG_KEY_OPTION, ...collectTagKeys(tables).map(toKeyOption)];
  return (
    <Select
      inlineLabelText="Filter by tag"
      selectedOption={filter.tagKey === null ? ANY_TAG_KEY_OPTION : toKeyOption(filter.tagKey)}
      options={options}
      onChange={({ detail }) => {
        const tagKey = detail.selectedOption.value || null;
        onChange({ tagKey, tagValue: null });
      }}
    />
  );
}

export function TagValueSelect({ tables, filter, onChange }: TagFilterSelectsProps) {
  const values = filter.tagKey === null ? [] : collectTagValues(tables, filter.tagKey);
  const selectedOption =
    filter.tagValue === null ? ANY_TAG_VALUE_OPTION : toValueOption(filter.tagValue);
  return (
    <Select
      inlineLabelText="Filter by tag value"
      disabled={filter.tagKey === null}
      selectedOption={selectedOption}
      options={[ANY_TAG_VALUE_OPTION, ...values.map(toValueOption)]}
      onChange={({ detail }) => {
        const optionValue = detail.selectedOption.value ?? '';
        const tagValue = optionValue.startsWith(TAG_VALUE_PREFIX)
          ? optionValue.slice(TAG_VALUE_PREFIX.length)
          : null;
        onChange({ ...filter, tagValue });
      }}
    />
  );
}
