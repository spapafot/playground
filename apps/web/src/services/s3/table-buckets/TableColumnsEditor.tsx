import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import Input from '@cloudscape-design/components/input';

import type { TableColumn } from './table-buckets-types';

/** The primitive Iceberg types. Others, such as "list<string>", can be typed. */
const TYPE_OPTIONS = [
  'string',
  'int',
  'long',
  'float',
  'double',
  'decimal(10,2)',
  'boolean',
  'date',
  'time',
  'timestamp',
  'timestamptz',
  'uuid',
  'binary',
].map((value) => ({ value }));

const NEW_COLUMN: TableColumn = { name: '', type: 'string', isRequired: false };

export interface ColumnErrors {
  name?: string;
  type?: string;
}

export function validateColumns(columns: TableColumn[]): ColumnErrors[] {
  return columns.map(({ name, type }, index) => ({
    name: !name.trim()
      ? 'Enter a column name.'
      : columns.findIndex((column) => column.name === name) < index
        ? 'Each column needs its own name.'
        : undefined,
    type: type.trim() ? undefined : 'Enter a type.',
  }));
}

interface TableColumnsEditorProps {
  columns: TableColumn[];
  /** Empty until the form was submitted. */
  errors: ColumnErrors[];
  onChange: (columns: TableColumn[]) => void;
}

export function TableColumnsEditor({ columns, errors, onChange }: TableColumnsEditorProps) {
  function update(index: number, change: Partial<TableColumn>): void {
    onChange(
      columns.map((column, position) => (position === index ? { ...column, ...change } : column)),
    );
  }

  return (
    <AttributeEditor
      items={columns}
      addButtonText="Add column"
      removeButtonText="Remove"
      empty="No columns. A query engine can set the schema later."
      onAddButtonClick={() => onChange([...columns, NEW_COLUMN])}
      onRemoveButtonClick={({ detail }) =>
        onChange(columns.filter((_, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Column name',
          errorText: (_, index) => errors[index]?.name,
          control: (column, index) => (
            <Input
              value={column.name}
              onChange={({ detail }) => update(index, { name: detail.value })}
            />
          ),
        },
        {
          label: 'Type',
          errorText: (_, index) => errors[index]?.type,
          control: (column, index) => (
            <Autosuggest
              value={column.type}
              options={TYPE_OPTIONS}
              enteredTextLabel={(value) => `Use "${value}"`}
              onChange={({ detail }) => update(index, { type: detail.value })}
            />
          ),
        },
        {
          label: 'Null values',
          control: (column, index) => (
            <Checkbox
              checked={column.isRequired}
              onChange={({ detail }) => update(index, { isRequired: detail.checked })}
            >
              Required
            </Checkbox>
          ),
        },
      ]}
    />
  );
}
