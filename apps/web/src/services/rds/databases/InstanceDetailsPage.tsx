import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RdsTags } from '../components/RdsTags';
import { isIntegrationSource } from '../connections/connections-format';
import { IntegrationsTable } from '../connections/zero-etl/IntegrationsTable';
import { RecommendationsTable } from '../operations/RecommendationsTable';
import { rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstance, useDbInstances } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { InstanceConfigurationTab } from './details/ConfigurationTab';
import { DatabasePageHeader } from './details/DatabasePageHeader';
import { InstanceSummary } from './details/DatabaseSummary';
import {
  type DatabaseTabId,
  databaseTab,
  databaseTabPath,
  readDatabaseTab,
} from './details/database-tabs';
import { EventsTable } from './details/EventsTable';
import { InstanceConnectivityTab } from './details/InstanceConnectivityTab';
import { LogsTable } from './details/LogsTable';
import { InstanceMaintenanceBackupsTab } from './details/MaintenanceBackupsTab';

function InstanceDetails({ instance }: { instance: DbInstance }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: clusters } = useDbClusters();
  const { data: instances } = useDbInstances();
  const cluster = clusters?.find((candidate) => candidate.id === instance.clusterId) ?? null;
  const hasZeroEtl = isIntegrationSource(instance);
  const activeTab = readDatabaseTab(searchParams, { hasZeroEtl });

  return (
    <ContentLayout header={<DatabasePageHeader target={{ kind: 'instance', instance, cluster }} />}>
      <SpaceBetween size="l">
        <InstanceSummary instance={instance} cluster={cluster} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(
              databaseTabPath(rdsPaths.instance(instance.id), detail.activeTabId as DatabaseTabId),
              { replace: true },
            )
          }
          tabs={[
            databaseTab(
              'connectivity',
              <InstanceConnectivityTab
                instance={instance}
                cluster={cluster}
                instances={instances ?? [instance]}
              />,
            ),
            databaseTab(
              'logs',
              <SpaceBetween size="l">
                <EventsTable kind="instance" id={instance.id} />
                <LogsTable instanceId={instance.id} />
              </SpaceBetween>,
            ),
            databaseTab(
              'configuration',
              <InstanceConfigurationTab instance={instance} cluster={cluster} />,
            ),
            databaseTab('maintenance', <InstanceMaintenanceBackupsTab instance={instance} />),
            ...(hasZeroEtl
              ? [databaseTab('zero-etl', <IntegrationsTable sourceArn={instance.arn} />)]
              : []),
            databaseTab(
              'tags',
              <RdsTags
                resourceArn={instance.arn}
                resourceName={instance.id}
                emptyDescription="This database has no tags."
              />,
            ),
            databaseTab(
              'recommendations',
              <RecommendationsTable resource={{ kind: 'instance', id: instance.id }} />,
            ),
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}

/** A DB instance's page (built without a capture): Summary, then the console's tabs. */
export function InstanceDetailsPage() {
  const { id = '' } = useParams();
  const { data: instance, error, isPending, refetch } = useDbInstance(id);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="DB instance not found"
        message={`The DB instance ${id} does not exist.`}
        backHref={rdsPaths.databases}
        backText="View databases"
      />
    );
  }
  if (error) {
    return (
      <ContentLayout header={<Header variant="h1">{id}</Header>}>
        <ResourceErrorAlert
          error={error}
          resourceLabel="DB instance"
          onRetry={() => void refetch()}
        />
      </ContentLayout>
    );
  }
  if (isPending) {
    return (
      <ContentLayout header={<Header variant="h1">{id}</Header>}>
        <LoadingState text="Loading DB instance" />
      </ContentLayout>
    );
  }
  return <InstanceDetails instance={instance} />;
}
