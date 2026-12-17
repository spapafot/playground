import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { formatRegion } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { DeleteDashboardModal } from './DeleteDashboardModal';
import { NoMetricsAlert } from './NoMetricsAlert';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboards } from './storage-lens-queries';

export function DashboardListPage() {
  const navigate = useNavigate();
  const query = useDashboards();
  const [dashboardToDelete, setDashboardToDelete] = useState<string | null>(null);
  const openCreate = () => navigate(storageLensPaths.create);

  return (
    <ContentLayout header={<Header variant="h1">S3 Storage Lens</Header>}>
      <SpaceBetween size="l">
        <NoMetricsAlert />
        <S3ResourceTable
          title="Dashboards"
          resourceLabel="dashboards"
          description="A dashboard defines which buckets S3 Storage Lens analyzes and which metrics it collects."
          query={query}
          itemKey={({ name }) => name}
          filterPlaceholder="Find dashboards"
          emptyDescription="You don't have any Storage Lens dashboards."
          emptyAction={<Button onClick={openCreate}>Create dashboard</Button>}
          defaultSortingField="name"
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected}
                onClick={() => selected && navigate(storageLensPaths.edit(selected.name))}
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
              cell: ({ name }) => (
                <RouterLink href={storageLensPaths.dashboard(name)}>{name}</RouterLink>
              ),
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
      </SpaceBetween>
      {dashboardToDelete && (
        <DeleteDashboardModal
          dashboardName={dashboardToDelete}
          onDismiss={() => setDashboardToDelete(null)}
        />
      )}
    </ContentLayout>
  );
}
