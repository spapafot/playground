import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';

import type { AttributeType } from '../dynamodb-types';
import { ATTRIBUTE_TYPE_LABELS, ATTRIBUTE_TYPES } from './attribute-values';
import {
  createAttributeRow,
  isNestedType,
  isSetType,
  type AttributeRow,
  type ItemFormErrors,
} from './item-form-model';

const SET_TEXTAREA_ROWS = 3;
const BOOLEAN_OPTIONS = [
  { value: 'false', label: 'False' },
  { value: 'true', label: 'True' },
];

interface AttributeRowsTableProps {
  rows: AttributeRow[];
  errors: ItemFormErrors;
  /** Edit item keeps the key values fixed. */
  areKeysLocked: boolean;
  onChange: (rows: AttributeRow[]) => void;
}

function rowLabel(row: AttributeRow, position: number): string {
  return row.keyRole ? row.name : `Attribute ${position}`;
}

interface ValueControlProps {
  row: AttributeRow;
  label: string;
  isReadOnly: boolean;
  onChange: (value: string) => void;
}

function ValueControl({ row, label, isReadOnly, onChange }: ValueControlProps) {
  if (row.type === 'BOOL') {
    const selectedOption = BOOLEAN_OPTIONS.find((option) => option.value === row.value) ?? null;
    return (
      <Select
        ariaLabel={`${label} value`}
        selectedOption={selectedOption}
        options={BOOLEAN_OPTIONS}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? 'false')}
      />
    );
  }
  if (row.type === 'NULL') {
    return <Box>null</Box>;
  }
  if (isNestedType(row.type)) {
    return (
      <SpaceBetween size="xxs">
        <Box variant="code">{row.value}</Box>
        <Box variant="small">Edit lists and maps in the JSON view.</Box>
      </SpaceBetween>
    );
  }
  return (
    <Textarea
      value={row.value}
      rows={isSetType(row.type) ? SET_TEXTAREA_ROWS : 1}
      placeholder={isSetType(row.type) ? 'Enter one value per line' : 'Empty value'}
      ariaLabel={`${label} value`}
      readOnly={isReadOnly}
      onChange={({ detail }) => onChange(detail.value)}
    />
  );
}

function KeyName({ row }: { row: AttributeRow }) {
  return (
    <>
      {row.name}{' '}
      <Box variant="small" display="inline">
        <i>- {row.keyRole === 'partition' ? 'Partition key' : 'Sort key'}</i>
      </Box>
    </>
  );
}

/** The Form view of the item editor: one row per attribute, key attributes first. */
export function AttributeRowsTable({
  rows,
  errors,
  areKeysLocked,
  onChange,
}: AttributeRowsTableProps) {
  function updateRow(rowId: string, changes: Partial<AttributeRow>): void {
    onChange(rows.map((row) => (row.id === rowId ? { ...row, ...changes } : row)));
  }

  function positionOf(row: AttributeRow): number {
    return rows.indexOf(row) + 1;
  }

  const columnDefinitions: TableProps.ColumnDefinition<AttributeRow>[] = [
    {
      id: 'name',
      header: (
        <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
          <Button variant="inline-icon" iconName="caret-right-filled" ariaLabel="Expand" disabled />
          <span>Attribute name</span>
        </SpaceBetween>
      ),
      cell: (row) =>
        row.keyRole ? (
          <KeyName row={row} />
        ) : (
          <FormField errorText={errors[row.id]?.name} stretch>
            <Input
              value={row.name}
              placeholder="Enter attribute name"
              ariaLabel={`${rowLabel(row, positionOf(row))} name`}
              onChange={({ detail }) => updateRow(row.id, { name: detail.value })}
            />
          </FormField>
        ),
    },
    {
      id: 'value',
      header: 'Value',
      cell: (row) => (
        <FormField errorText={errors[row.id]?.value} stretch>
          <ValueControl
            row={row}
            label={rowLabel(row, positionOf(row))}
            isReadOnly={row.keyRole !== null && areKeysLocked}
            onChange={(value) => updateRow(row.id, { value })}
          />
        </FormField>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => ATTRIBUTE_TYPE_LABELS[row.type] },
    {
      id: 'remove',
      header: 'Remove',
      cell: (row) =>
        row.keyRole ? null : (
          <Button
            ariaLabel={`Remove ${rowLabel(row, positionOf(row))}`}
            formAction="none"
            onClick={() => onChange(rows.filter((candidate) => candidate.id !== row.id))}
          >
            Remove
          </Button>
        ),
    },
  ];

  return (
    <Table<AttributeRow>
      variant="container"
      stickyHeader
      items={rows}
      trackBy="id"
      columnDefinitions={columnDefinitions}
      ariaLabels={{ tableLabel: 'Attributes' }}
      header={
        <Header
          actions={
            <ButtonDropdown
              items={ATTRIBUTE_TYPES.map((type) => ({
                id: type,
                text: ATTRIBUTE_TYPE_LABELS[type],
              }))}
              onItemClick={({ detail }) =>
                onChange([...rows, createAttributeRow(detail.id as AttributeType)])
              }
            >
              Add new attribute
            </ButtonDropdown>
          }
        >
          Attributes
        </Header>
      }
    />
  );
}
