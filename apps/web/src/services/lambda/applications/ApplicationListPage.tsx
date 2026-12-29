import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatTime } from '../../cloudformation/cloudformation-format';
import { cloudformationPaths } from '../../cloudformation/cloudformation-paths';
import { useStacksWith } from '../../cloudformation/cloudformation-queries';
import type { StackSummary } from '../../cloudformation/cloudformation-types';
import { StackStatus } from '../../cloudformation/components/StackStatus';
import { ResourceListPage } from '../components/ResourceListPage';

const FUNCTION_TYPE = 'AWS::Lambda::Function';

function lastModified({ createdTime, updatedTime }: StackSummary): string | null {
  return updatedTime ?? createdTime;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<StackSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => (
      <RouterLink href={cloudformationPaths.stack(id, 'resources')}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description || EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StackStatus status={status} />,
    sortingField: 'status',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (stack) => formatTime(lastModified(stack)),
    sortingComparator: (first, second) =>
      (lastModified(first) ?? '').localeCompare(lastModified(second) ?? ''),
  },
];

/** The CloudFormation stacks with a function. Built without a capture. */
export function ApplicationListPage() {
  return (
    <ResourceListPage
      title="Applications"
      description="The CloudFormation stacks that hold a Lambda function."
      resourceLabel="applications"
      query={useStacksWith(FUNCTION_TYPE)}
      columns={COLUMN_DEFINITIONS}
      rowId={({ id }) => id}
      searchText={({ name, description, status }) => `${name} ${description ?? ''} ${status}`}
      defaultSortingField="name"
      createLabel="Create stack"
      createHref={cloudformationPaths.createStack}
    />
  );
}
