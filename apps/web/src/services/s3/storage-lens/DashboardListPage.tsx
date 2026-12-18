import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';

import { useTabParam } from '../shared/use-tab-param';
import { DeleteTableDashboardModal } from '../storage-lens-tables/DeleteTableDashboardModal';
import {
  tableDashboardPaths,
  TABLE_DASHBOARDS_TAB_ID,
} from '../storage-lens-tables/table-dashboards-paths';
import { useTableDashboards } from '../storage-lens-tables/table-dashboards-queries';
import { DashboardTable } from './DashboardTable';
import { DeleteDashboardModal } from './DeleteDashboardModal';
import { NoMetricsAlert } from './NoMetricsAlert';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboards } from './storage-lens-queries';

const GENERAL_PURPOSE_TAB_ID = 'general-purpose-buckets';
const TAB_IDS = [GENERAL_PURPOSE_TAB_ID, TABLE_DASHBOARDS_TAB_ID] as const;

function GeneralPurposeDashboards() {
  const query = useDashboards();

  return (
    <DashboardTable
      query={query}
      description="A dashboard defines which buckets S3 Storage Lens analyzes and which metrics it collects."
      emptyDescription="You don't have any Storage Lens dashboards."
      paths={storageLensPaths}
      renderDeleteModal={(dashboardName, onDismiss) => (
        <DeleteDashboardModal dashboardName={dashboardName} onDismiss={onDismiss} />
      )}
    />
  );
}

function TableDashboards() {
  const query = useTableDashboards();

  return (
    <DashboardTable
      query={query}
      description="An S3 Storage Lens for Tables dashboard defines which table buckets it analyzes and which metrics it collects."
      emptyDescription="You don't have any S3 Storage Lens for Tables dashboards."
      paths={tableDashboardPaths}
      renderDeleteModal={(dashboardName, onDismiss) => (
        <DeleteTableDashboardModal dashboardName={dashboardName} onDismiss={onDismiss} />
      )}
    />
  );
}

export function DashboardListPage() {
  const { activeTabId, openTab } = useTabParam(TAB_IDS);

  return (
    <ContentLayout header={<Header variant="h1">S3 Storage Lens</Header>}>
      <SpaceBetween size="l">
        <NoMetricsAlert />
        <Tabs
          ariaLabel="Dashboards by bucket type"
          activeTabId={activeTabId}
          onChange={({ detail }) => openTab(detail.activeTabId)}
          tabs={[
            {
              id: GENERAL_PURPOSE_TAB_ID,
              label: 'General purpose buckets',
              content: <GeneralPurposeDashboards />,
            },
            { id: TABLE_DASHBOARDS_TAB_ID, label: 'Table buckets', content: <TableDashboards /> },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
