import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { RouterLink } from '../../../components/RouterLink';
import { formatRegion } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import type { DashboardSummary } from './storage-lens-types';

interface DashboardTableProps {
  query: UseQueryResult<DashboardSummary[], ApiError>;
  description: string;
  /** The empty table's text, which names the kind of dashboard. */
  emptyDescription: string;
  paths: {
    create: string;
    dashboard: (name: string) => string;
    edit: (name: string) => string;
  };
  /** The delete dialog of the chosen dashboard. */
  renderDeleteModal: (dashboardName: string, onDismiss: () => void) => ReactNode;
}

/** The dashboards of one bucket type, on the "S3 Storage Lens" page. */
export function DashboardTable({
  query,
  description,
  emptyDescription,
  paths,
  renderDeleteModal,
}: DashboardTableProps) {
  const navigate = useNavigate();
  const [dashboardToDelete, setDashboardToDelete] = useState<string | null>(null);
  const openCreate = () => navigate(paths.create);

  return (
    <>
      <S3ResourceTable
        title="Dashboards"
        resourceLabel="dashboards"
        description={description}
        query={query}
        itemKey={({ name }) => name}
        filterPlaceholder="Find dashboards"
        emptyDescription={emptyDescription}
        emptyAction={<Button onClick={openCreate}>Create dashboard</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(paths.edit(selected.name))}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDashboardToDelete(selected.name)}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create dashboard
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Dashboard name',
            cell: ({ name }) => <RouterLink href={paths.dashboard(name)}>{name}</RouterLink>,
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'homeRegion',
            header: 'Home Region',
            cell: ({ homeRegion }) => formatRegion(homeRegion),
            sortingField: 'homeRegion',
          },
          {
            id: 'isEnabled',
            header: 'Status',
            cell: ({ isEnabled }) => (
              <StatusIndicator type={isEnabled ? 'success' : 'stopped'}>
                {isEnabled ? 'Enabled' : 'Disabled'}
              </StatusIndicator>
            ),
            sortingField: 'isEnabled',
          },
        ]}
      />
      {dashboardToDelete && renderDeleteModal(dashboardToDelete, () => setDashboardToDelete(null))}
    </>
  );
}
