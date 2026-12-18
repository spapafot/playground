import Tabs from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { AutomaticDashboardsTable } from './automatic/AutomaticDashboardsTable';
import { CustomDashboardsTable } from './CustomDashboardsTable';
import {
  AUTOMATIC_TAB_ID,
  CUSTOM_TAB_ID,
  DASHBOARDS_TAB_SEARCH_PARAM,
} from './dashboard-list-tabs';

/** Dashboards (capture 12): the "Custom Dashboards" and "Automatic dashboards" tabs. */
export function DashboardListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabId =
    searchParams.get(DASHBOARDS_TAB_SEARCH_PARAM) === AUTOMATIC_TAB_ID
      ? AUTOMATIC_TAB_ID
      : CUSTOM_TAB_ID;

  return (
    <Tabs
      activeTabId={activeTabId}
      onChange={({ detail }) =>
        setSearchParams(
          detail.activeTabId === AUTOMATIC_TAB_ID
            ? { [DASHBOARDS_TAB_SEARCH_PARAM]: AUTOMATIC_TAB_ID }
            : {},
          { replace: true },
        )
      }
      tabs={[
        { id: CUSTOM_TAB_ID, label: 'Custom Dashboards', content: <CustomDashboardsTable /> },
        {
          id: AUTOMATIC_TAB_ID,
          label: 'Automatic dashboards',
          content: <AutomaticDashboardsTable />,
        },
      ]}
    />
  );
}
