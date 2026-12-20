import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { EnablementRulesTab } from './EnablementRulesTab';
import { PipelinesTab } from './PipelinesTab';
import { S3TableIntegrationsTab } from './S3TableIntegrationsTab';
import { TelemetryConfigTab } from './TelemetryConfigTab';
import { INGESTION_TAB_SEARCH_PARAM, INGESTION_TABS, type IngestionTab } from './telemetry-paths';

const TAB_IDS: readonly string[] = Object.values(INGESTION_TABS);

function isIngestionTab(value: string | null): value is IngestionTab {
  return value !== null && TAB_IDS.includes(value);
}

/**
 * Ingestion (built without a capture): telemetry config, enablement rules, pipelines and the S3
 * table integration.
 */
export function IngestionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(INGESTION_TAB_SEARCH_PARAM);
  const activeTab = isIngestionTab(requestedTab) ? requestedTab : INGESTION_TABS.telemetryConfig;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="See which telemetry your AWS resources send, turn it on with enablement rules and process it with pipelines."
      >
        Ingestion
      </Header>
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams({ [INGESTION_TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
        }
        tabs={[
          {
            id: INGESTION_TABS.telemetryConfig,
            label: 'Telemetry config',
            content: <TelemetryConfigTab />,
          },
          {
            id: INGESTION_TABS.enablementRules,
            label: 'Enablement rules',
            content: <EnablementRulesTab />,
          },
          { id: INGESTION_TABS.pipelines, label: 'Pipelines', content: <PipelinesTab /> },
          {
            id: INGESTION_TABS.s3TableIntegrations,
            label: 'S3 table integrations',
            content: <S3TableIntegrationsTab />,
          },
        ]}
      />
    </SpaceBetween>
  );
}
