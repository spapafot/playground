import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';

import { MAX_TOOL_FILTERS, type TargetFormErrors } from './agentcore-target-model';
import { TOOL_FILTER_METHODS, type ToolFilter } from './agentcore-targets-types';

const METHOD_OPTIONS = TOOL_FILTER_METHODS.map((method) => ({ value: method, label: method }));

interface ToolFiltersEditorProps {
  filters: ToolFilter[];
  errors: TargetFormErrors['filterRows'];
  onChange: (filters: ToolFilter[]) => void;
}

/** Which paths and methods of the stage the gateway offers as tools. */
export function ToolFiltersEditor({ filters, errors, onChange }: ToolFiltersEditorProps) {
  function changeFilter(index: number, changes: Partial<ToolFilter>): void {
    onChange(
      filters.map((filter, filterIndex) =>
        filterIndex === index ? { ...filter, ...changes } : filter,
      ),
    );
  }

  return (
    <AttributeEditor
      items={filters}
      addButtonText="Add tool filter"
      disableAddButton={filters.length >= MAX_TOOL_FILTERS}
      removeButtonText="Remove"
      removeButtonAriaLabel={(filter) => `Remove tool filter ${filter.path}`}
      empty="No tool filters"
      onAddButtonClick={() => onChange([...filters, { path: '/', methods: ['GET'] }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(filters.filter((_filter, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Path',
          errorText: (_filter, index) => errors[index]?.path,
          control: (filter, index) => (
            <Input
              value={filter.path}
              ariaLabel={`Path ${index + 1}`}
              placeholder="/pets/*"
              onChange={({ detail }) => changeFilter(index, { path: detail.value })}
            />
          ),
        },
        {
          label: 'Methods',
          errorText: (_filter, index) => errors[index]?.methods,
          control: (filter, index) => (
            <Multiselect
              selectedOptions={METHOD_OPTIONS.filter((option) =>
                filter.methods.includes(option.value),
              )}
              options={METHOD_OPTIONS}
              placeholder="Choose methods"
              ariaLabel={`Methods ${index + 1}`}
              onChange={({ detail }) =>
                changeFilter(index, {
                  methods: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          ),
        },
      ]}
    />
  );
}
