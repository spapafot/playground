import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../components/RouterLink';
import { formatTime, stateMachineStatusLabel, stateMachineTypeLabel } from './stepfunctions-format';
import { stepFunctionsPaths } from './stepfunctions-paths';
import type { StateMachineSummary } from './stepfunctions-types';

export const CREATION_DATE_COLUMN: TableProps.ColumnDefinition<StateMachineSummary> = {
  id: 'createdAt',
  header: 'Creation date',
  cell: ({ createdAt }) => formatTime(createdAt),
  sortingField: 'createdAt',
};
/** What every list of state machines shows. */
export const STATE_MACHINE_COLUMNS: TableProps.ColumnDefinition<StateMachineSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => (
      <RouterLink href={stepFunctionsPaths.stateMachine(name)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => stateMachineTypeLabel(type),
    sortingField: 'type',
  },
  CREATION_DATE_COLUMN,
  { id: 'status', header: 'Status', cell: ({ status }) => stateMachineStatusLabel(status) },
];
