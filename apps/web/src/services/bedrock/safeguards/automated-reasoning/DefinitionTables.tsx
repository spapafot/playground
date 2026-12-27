import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../config';
import type { PolicyDefinition } from '../safeguards-types';

type DefinitionType = PolicyDefinition['types'][number];
type DefinitionVariable = PolicyDefinition['variables'][number];
type DefinitionRule = PolicyDefinition['rules'][number];

const TYPE_COLUMNS: TableProps.ColumnDefinition<DefinitionType>[] = [
  { id: 'name', header: 'Name', cell: (type) => type.name, isRowHeader: true },
  { id: 'description', header: 'Description', cell: (type) => type.description ?? EMPTY_VALUE },
  {
    id: 'values',
    header: 'Values',
    cell: (type) => type.values.map((value) => value.value).join(', ') || EMPTY_VALUE,
  },
];

const VARIABLE_COLUMNS: TableProps.ColumnDefinition<DefinitionVariable>[] = [
  { id: 'name', header: 'Name', cell: (variable) => variable.name, isRowHeader: true },
  { id: 'type', header: 'Type', cell: (variable) => variable.type },
  {
    id: 'description',
    header: 'Description',
    cell: (variable) => variable.description ?? EMPTY_VALUE,
  },
];

const RULE_COLUMNS: TableProps.ColumnDefinition<DefinitionRule>[] = [
  { id: 'id', header: 'Rule ID', cell: (rule) => rule.id, isRowHeader: true },
  {
    id: 'expression',
    header: 'Expression',
    cell: (rule) => <Box variant="code">{rule.expression}</Box>,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (rule) => rule.alternateExpression ?? EMPTY_VALUE,
  },
];

function DefinitionTable<Item>({
  title,
  items,
  columns,
  emptyText,
}: {
  title: string;
  items: Item[];
  columns: TableProps.ColumnDefinition<Item>[];
  emptyText: string;
}) {
  return (
    <Table
      variant="embedded"
      items={items}
      columnDefinitions={columns}
      wrapLines
      ariaLabels={{ tableLabel: title }}
      header={
        <Header variant="h3" counter={`(${items.length})`}>
          {title}
        </Header>
      }
      empty={<Box color="text-body-secondary">{emptyText}</Box>}
    />
  );
}

/** The types, variables and rules of a policy definition. */
export function DefinitionTables({ definition }: { definition: PolicyDefinition }) {
  return (
    <SpaceBetween size="l">
      <DefinitionTable
        title="Types"
        items={definition.types}
        columns={TYPE_COLUMNS}
        emptyText="This policy has no types."
      />
      <DefinitionTable
        title="Variables"
        items={definition.variables}
        columns={VARIABLE_COLUMNS}
        emptyText="This policy has no variables."
      />
      <DefinitionTable
        title="Rules"
        items={definition.rules}
        columns={RULE_COLUMNS}
        emptyText="This policy has no rules."
      />
    </SpaceBetween>
  );
}
