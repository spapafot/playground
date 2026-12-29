import { EMPTY_VALUE } from '../../../config';
import type { StackParameter } from '../cloudformation-types';
import { type ListSource, ListTable } from './ListTable';

/** The values of NoEcho parameters are asterisks already, as CloudFormation answers them so. */
export function ParametersTable({ source }: { source: ListSource<StackParameter> }) {
  return (
    <ListTable
      title="Parameters"
      label="parameters"
      source={source}
      columns={[
        {
          id: 'key',
          header: 'Key',
          cell: ({ key }) => key,
          sortingField: 'key',
          isRowHeader: true,
          width: 260,
        },
        {
          id: 'value',
          header: 'Value',
          cell: ({ value }) => value || EMPTY_VALUE,
          sortingField: 'value',
          width: 360,
        },
        {
          id: 'resolvedValue',
          header: 'Resolved value',
          cell: ({ resolvedValue }) => resolvedValue ?? EMPTY_VALUE,
          sortingField: 'resolvedValue',
          width: 300,
        },
      ]}
      getKey={({ key }) => key}
      getSearchTexts={({ key, value, resolvedValue }) => [key, value, resolvedValue]}
      searchPlaceholder="Search parameters"
      emptyTitle="No parameters"
      emptyDescription="No parameters to display"
    />
  );
}
