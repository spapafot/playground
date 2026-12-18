import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { ResourceListPage } from '../components/ResourceListPage';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import {
  useDeleteWebFunction,
  useWebFunctions,
  type WebFunctionSummary,
} from './web-functions-api';
import { WebFunctionState } from './WebFunctionState';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<WebFunctionSummary>[] = [
  {
    id: 'name',
    header: 'Function name',
    cell: (item) => <RouterLink href={lambdaPaths.webFunction(item.name)}>{item.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <WebFunctionState state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (item) => formatRelativeTime(item.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'updatedAt',
    header: 'Last modified',
    cell: (item) => formatRelativeTime(item.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Side navigation > Web Functions. */
export function WebFunctionListPage() {
  const query = useWebFunctions();
  const deleteFunction = useDeleteWebFunction();
  const [deleting, setDeleting] = useState<WebFunctionSummary | null>(null);
  return (
    <>
      <ResourceListPage
        title="Web Functions"
        description="Web Functions run your web server code and serve it on HTTPS endpoints, with revisions and traffic shifting."
        resourceLabel="Web Functions"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={(item) => item.name}
        searchText={(item) => `${item.name} ${item.state}`}
        defaultSortingField="name"
        createLabel="Create Web Function"
        createHref={lambdaPaths.createWebFunction}
        rowActions={(selected) => (
          <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
            Delete
          </Button>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="Web Function"
          name={deleting.name}
          resourceKey={deleting.name}
          mutation={deleteFunction}
          onDismiss={() => setDeleting(null)}
        >
          Permanently delete the Web Function <b>{deleting.name}</b> with its endpoints and
          revisions? You can&apos;t undo this action.
        </DeleteResourceModal>
      )}
    </>
  );
}
