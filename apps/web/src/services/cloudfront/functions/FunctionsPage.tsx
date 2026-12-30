import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { FunctionSummary } from '../cloudfront-types';
import { DeleteFunctionModal } from './DeleteFunctionModal';
import { functionStatus } from './function-format';
import { useFunctions } from './function-queries';

const COLUMNS: TableProps.ColumnDefinition<FunctionSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={cloudFrontPaths.function(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    minWidth: 180,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => {
      const { type, label } = functionStatus(status);
      return <StatusIndicator type={type}>{label}</StatusIndicator>;
    },
    sortingField: 'status',
    minWidth: 150,
  },
  {
    id: 'runtime',
    header: 'Runtime',
    cell: ({ runtime }) => runtime,
    sortingField: 'runtime',
    minWidth: 170,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 180,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
    sortingField: 'lastModifiedAt',
    minWidth: 160,
  },
];

export function FunctionsPage() {
  const navigate = useNavigate();
  const query = useFunctions();
  // The refreshed list drops the row before the dialog closes, so the dialog has its own copy
  const [toDelete, setToDelete] = useState<string | null>(null);
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(cloudFrontPaths.createFunction)}>
      Create function
    </Button>
  );

  return (
    <ContentLayout header={<Header variant="h1">Functions</Header>}>
      <ResourceTable
        variant="container"
        title="Functions"
        info={<InfoLink topic="Functions" />}
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name, description, runtime, status }) => [
          name,
          description,
          runtime,
          functionStatus(status).label,
        ]}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setToDelete(selected.name)}>
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
        emptyTitle="No functions"
        emptyDescription="You don't have any functions."
        emptyAction={createButton('normal')}
      />
      {toDelete !== null && (
        <DeleteFunctionModal name={toDelete} onDismiss={() => setToDelete(null)} />
      )}
    </ContentLayout>
  );
}
