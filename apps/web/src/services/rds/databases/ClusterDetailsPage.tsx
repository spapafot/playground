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
import { useDbCluster, useDbInstances } from '../rds-queries';
import type { DbCluster, DbInstance } from '../rds-types';
import { ClusterConnectivityTab } from './details/ClusterConnectivityTab';
import { ClusterConfigurationTab } from './details/ConfigurationTab';
import { DatabasePageHeader } from './details/DatabasePageHeader';
import { ClusterSummary } from './details/DatabaseSummary';
import {
  type DatabaseTabId,
  databaseTab,
  databaseTabPath,
  readDatabaseTab,
} from './details/database-tabs';
import { EventsTable } from './details/EventsTable';
import { ClusterMaintenanceBackupsTab } from './details/MaintenanceBackupsTab';

/** The cluster's instances, writer first, as RDS lists its members. */
function clusterMembers(cluster: DbCluster, instances: readonly DbInstance[]): DbInstance[] {
  return cluster.members
    .slice()
    .sort((left, right) => Number(right.isWriter) - Number(left.isWriter))
    .flatMap((member) => instances.find((instance) => instance.id === member.instanceId) ?? []);
}

function ClusterDetails({ cluster }: { cluster: DbCluster }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: instances } = useDbInstances();
  const members = clusterMembers(cluster, instances ?? []);
  const hasZeroEtl = isIntegrationSource(cluster);
  const activeTab = readDatabaseTab(searchParams, { hasZeroEtl });

  return (
    <ContentLayout header={<DatabasePageHeader target={{ kind: 'cluster', cluster }} />}>
      <SpaceBetween size="l">
        <ClusterSummary cluster={cluster} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(
              databaseTabPath(rdsPaths.cluster(cluster.id), detail.activeTabId as DatabaseTabId),
              { replace: true },
            )
          }
          tabs={[
            databaseTab(
              'connectivity',
              <ClusterConnectivityTab cluster={cluster} members={members} />,
            ),
            databaseTab('logs', <EventsTable kind="cluster" id={cluster.id} />),
            databaseTab('configuration', <ClusterConfigurationTab cluster={cluster} />),
            databaseTab('maintenance', <ClusterMaintenanceBackupsTab cluster={cluster} />),
            ...(hasZeroEtl
              ? [databaseTab('zero-etl', <IntegrationsTable sourceArn={cluster.arn} />)]
              : []),
            databaseTab(
              'tags',
              <RdsTags
                resourceArn={cluster.arn}
                resourceName={cluster.id}
                emptyDescription="This database has no tags."
              />,
            ),
            databaseTab(
              'recommendations',
              <RecommendationsTable resource={{ kind: 'cluster', id: cluster.id }} />,
            ),
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}

/** A DB cluster's page (built without a capture). There is no cluster Reboot for Aurora. */
export function ClusterDetailsPage() {
  const { id = '' } = useParams();
  const { data: cluster, error, isPending, refetch } = useDbCluster(id);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="DB cluster not found"
        message={`The DB cluster ${id} does not exist.`}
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
          resourceLabel="DB cluster"
          onRetry={() => void refetch()}
        />
      </ContentLayout>
    );
  }
  if (isPending) {
    return (
      <ContentLayout header={<Header variant="h1">{id}</Header>}>
        <LoadingState text="Loading DB cluster" />
      </ContentLayout>
    );
  }
  return <ClusterDetails cluster={cluster} />;
}
