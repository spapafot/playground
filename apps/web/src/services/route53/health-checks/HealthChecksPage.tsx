import Tabs from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { HEALTH_CHECKS_TAB_PARAM, SOURCES_TAB } from '../route53-paths';
import { HealthChecksTable } from './HealthChecksTable';
import { SourcesTable } from './sources/SourcesTable';

const CHECKS_TAB = 'health-checks';

export function HealthChecksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab =
    searchParams.get(HEALTH_CHECKS_TAB_PARAM) === SOURCES_TAB ? SOURCES_TAB : CHECKS_TAB;
  return (
    <Tabs
      activeTabId={activeTab}
      onChange={({ detail }) =>
        setSearchParams(
          detail.activeTabId === SOURCES_TAB ? { [HEALTH_CHECKS_TAB_PARAM]: SOURCES_TAB } : {},
          { replace: true },
        )
      }
      tabs={[
        {
          id: CHECKS_TAB,
          label: 'Health checks',
          content: activeTab === CHECKS_TAB && <HealthChecksTable />,
        },
        {
          id: SOURCES_TAB,
          label: 'Health check sources',
          content: activeTab === SOURCES_TAB && <SourcesTable />,
        },
      ]}
    />
  );
}
