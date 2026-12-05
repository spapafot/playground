import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { FilterCondition, FilterValueType } from '../dynamodb-types';
import {
  conditionNeedsValue,
  createFilterRow,
  FILTER_CONDITION_LABELS,
  FILTER_CONDITIONS,
  FILTER_TYPE_LABELS,
  FILTER_TYPES,
  filterRowNeedsValue,
  type FilterRow,
  type FilterRowErrors,
} from './explore-model';

const CONDITION_OPTIONS: SelectProps.Option[] = FILTER_CONDITIONS.map((condition) => ({
  value: condition,
  label: FILTER_CONDITION_LABELS[condition],
}));

const TYPE_OPTIONS: SelectProps.Option[] = FILTER_TYPES.map((type) => ({
  value: type,
  label: FILTER_TYPE_LABELS[type],
}));

interface FilterRowsEditorProps {
  rows: FilterRow[];
  errors: Record<string, FilterRowErrors>;
  onChange: (rows: FilterRow[]) => void;
}

/** The numbered filter rows of Explore items: attribute, condition, type and value. */
export function FilterRowsEditor({ rows, errors, onChange }: FilterRowsEditorProps) {
  function updateRow(index: number, changes: Partial<FilterRow>): void {
    onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)));
  }

  return (
    <AttributeEditor
      items={rows}
      addButtonText="Add filter"
      removeButtonText="Remove"
      empty="No filters."
      onAddButtonClick={() => onChange([...rows, createFilterRow()])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rows.filter((_row, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Attribute name',
          control: (row, index) => (
            <Input
              value={row.attributeName}
              placeholder="Enter attribute name"
              ariaLabel={`${index + 1}- Attribute name`}
              onChange={({ detail }) => updateRow(index, { attributeName: detail.value })}
            />
          ),
          errorText: (row) => errors[row.id]?.attributeName,
        },
        {
          label: 'Condition',
          control: (row, index) => (
            <Select
              ariaLabel={`${index + 1}- Condition`}
              selectedOption={{
                value: row.condition,
                label: FILTER_CONDITION_LABELS[row.condition],
              }}
              options={CONDITION_OPTIONS}
              onChange={({ detail }) =>
                updateRow(index, { condition: detail.selectedOption.value as FilterCondition })
              }
            />
          ),
        },
        {
          label: 'Type',
          control: (row, index) =>
            conditionNeedsValue(row.condition) ? (
              <Select
                ariaLabel={`${index + 1}- Type`}
                selectedOption={{ value: row.type, label: FILTER_TYPE_LABELS[row.type] }}
                options={TYPE_OPTIONS}
                onChange={({ detail }) =>
                  updateRow(index, { type: detail.selectedOption.value as FilterValueType })
                }
              />
            ) : null,
        },
        {
          label: 'Value',
          control: (row, index) =>
            filterRowNeedsValue(row) ? (
              <SpaceBetween direction="horizontal" size="xs">
                <Input
                  value={row.value}
                  placeholder="Enter attribute value"
                  ariaLabel={`${index + 1}- Value`}
                  onChange={({ detail }) => updateRow(index, { value: detail.value })}
                />
                {row.condition === 'BETWEEN' && (
                  <Input
                    value={row.value2}
                    placeholder="Enter attribute value"
                    ariaLabel={`${index + 1}- Second value`}
                    onChange={({ detail }) => updateRow(index, { value2: detail.value })}
                  />
                )}
              </SpaceBetween>
            ) : null,
          errorText: (row) => errors[row.id]?.value ?? errors[row.id]?.value2,
        },
      ]}
    />
  );
}
