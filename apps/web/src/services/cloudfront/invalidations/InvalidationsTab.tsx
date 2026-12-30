import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { invalidationStatusLabel } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useInvalidations } from '../cloudfront-queries';
import type { InvalidationSummary } from '../cloudfront-types';

const COMPLETED = 'Completed';
const NEWEST_FIRST = { columnId: 'createdAt', isDescending: true };

export function InvalidationStatus({ status }: { status: string }) {
  return (
    <StatusIndicator type={status === COMPLETED ? 'success' : 'in-progress'}>
      {invalidationStatusLabel(status)}
    </StatusIndicator>
  );
}

export function InvalidationsTab({ distributionId }: { distributionId: string }) {
  const navigate = useNavigate();
  const query = useInvalidations(distributionId);
  const columns: TableProps.ColumnDefinition<InvalidationSummary>[] = [
    {
      id: 'id',
      header: 'Invalidation ID',
      cell: ({ id }) => (
        <RouterLink href={cloudFrontPaths.invalidation(distributionId, id)}>{id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => <InvalidationStatus status={status} />,
      sortingField: 'status',
    },
    {
      id: 'createdAt',
      header: 'Date created',
      cell: ({ createdAt }) => formatDateTime(createdAt),
      sortingField: 'createdAt',
    },
  ];
  const openForm = () => navigate(cloudFrontPaths.createInvalidation(distributionId));

  return (
    <ResourceTable
      variant="container"
      title="Invalidations"
      info={<InfoLink topic="Invalidations" />}
      query={query}
      columnDefinitions={columns}
      defaultSorting={NEWEST_FIRST}
      getKey={({ id }) => id}
      getName={({ id }) => id}
      getSearchTexts={({ id, status }) => [id, invalidationStatusLabel(status)]}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            disabled={!selected}
            onClick={() =>
              selected && navigate(cloudFrontPaths.invalidation(distributionId, selected.id))
            }
          >
            View details
          </Button>
          <Button
            disabled={!selected}
            onClick={() =>
              selected && navigate(cloudFrontPaths.createInvalidation(distributionId, selected.id))
            }
          >
            Copy to new
          </Button>
          <Button variant="primary" onClick={openForm}>
            Create invalidation
          </Button>
        </SpaceBetween>
      )}
      emptyTitle="No invalidations"
      emptyDescription="You don't have any invalidations."
      emptyAction={<Button onClick={openForm}>Create invalidation</Button>}
    />
  );
}
