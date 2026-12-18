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

/** Every primitive Iceberg type, written as S3 Tables takes it: lower case. */
const PRIMITIVE_TYPES = new Set([
  'boolean',
  'int',
  'long',
  'float',
  'double',
  'date',
  'time',
  'timestamp',
  'timestamptz',
  'timestamp_ns',
  'timestamptz_ns',
  'string',
  'uuid',
  'binary',
]);
const DECIMAL_TYPE = /^decimal\(\s*(\d+)\s*,\s*(\d+)\s*\)$/;
const MAX_DECIMAL_PRECISION = 38;
const FIXED_TYPE = /^fixed\[[1-9]\d*\]$/;
const NESTED_TYPE = /^(list|map|struct)<.+>$/;
const DECIMAL_ERROR =
  `A decimal takes a precision from 1 to ${MAX_DECIMAL_PRECISION} and a scale up to the ` +
  'precision.';

/** Why S3 Tables would refuse the type of a column, or undefined. */
function typeError(type: string): string | undefined {
  const trimmed = type.trim();
  if (!trimmed) return 'Enter a type.';
  if (PRIMITIVE_TYPES.has(trimmed) || FIXED_TYPE.test(trimmed) || NESTED_TYPE.test(trimmed)) {
    return undefined;
  }
  const decimal = DECIMAL_TYPE.exec(trimmed);
  if (decimal) {
    const [precision, scale] = [Number(decimal[1]), Number(decimal[2])];
    const isValid = precision >= 1 && precision <= MAX_DECIMAL_PRECISION && scale <= precision;
    return isValid ? undefined : DECIMAL_ERROR;
  }
  return (
    `"${trimmed}" isn't an Iceberg type. Choose one from the list, such as string, int or ` +
    'timestamp.'
  );
}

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
    type: typeError(type),
  }));
}

/** The columns as S3 Tables takes them: a type with spaces around it is refused. */
export function toColumnsInput(columns: TableColumn[]): TableColumn[] {
  return columns.map((column) => ({ ...column, type: column.type.trim() }));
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
