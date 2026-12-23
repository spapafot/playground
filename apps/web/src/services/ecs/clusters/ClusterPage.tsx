import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { CLUSTER_TAB_IDS, ecsPaths, readTab, type ClusterTabId } from '../ecs-paths';
import { EventHistoryTab } from '../event-history/EventHistoryTab';
import { ClusterMetricsTab } from '../metrics/ClusterMetricsTab';
import { ScheduledTasksTab } from '../scheduled-tasks/ScheduledTasksTab';
import { ServicesTable } from '../services/ServicesTable';
import { TasksTable } from '../tasks/TasksTable';
import { ClusterConfigurationTab } from './ClusterConfigurationTab';
import { formatContainerInsights, formatEcsStatus, statusIndicatorType } from './clusters-format';
import { useCluster, useSetClusterTags } from './clusters-queries';
import type { ClusterDetail } from './clusters-types';
import { DeleteClusterModal } from './DeleteClusterModal';
import { InfrastructureTab } from './InfrastructureTab';
import { ResourceTagsTab } from './ResourceTagsTab';

function CountPair({ items }: { items: { label: string; value: number | null }[] }) {
  return (
    <SpaceBetween direction="horizontal" size="l">
      {items.map((item) => (
        <div key={item.label}>
          <Box variant="small" color="text-body-secondary">
            {item.label}
          </Box>
          <Box>{item.value ?? EMPTY_VALUE}</Box>
        </div>
      ))}
    </SpaceBetween>
  );
}

function ClusterOverview({ cluster }: { cluster: ClusterDetail }) {
  return (
    <Container header={<Header variant="h2">Cluster overview</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'ARN',
            value: <CopyableValue label="ARN" value={cluster.clusterArn} />,
          },
          {
            label: 'Status',
            value: (
              <StatusIndicator type={statusIndicatorType(cluster.status)}>
                {formatEcsStatus(cluster.status)}
              </StatusIndicator>
            ),
          },
          {
            label: 'CloudWatch monitoring',
            value: formatContainerInsights(cluster.containerInsights),
          },
          {
            label: 'Registered container instances',
            value:
              cluster.registeredContainerInstancesCount > 0
                ? cluster.registeredContainerInstancesCount
                : EMPTY_VALUE,
          },
          {
            label: 'Services',
            value: (
              <CountPair
                items={[
                  { label: 'Draining', value: cluster.drainingServicesCount },
                  { label: 'Active', value: cluster.activeServicesCount },
                ]}
              />
            ),
          },
          {
            label: 'Tasks',
            value: (
              <CountPair
                items={[
                  { label: 'Pending', value: cluster.pendingTasksCount },
                  { label: 'Running', value: cluster.runningTasksCount },
                ]}
              />
            ),
          },
        ]}
      />
    </Container>
  );
}

function ClusterTagsTab({ cluster }: { cluster: ClusterDetail }) {
  const saveTags = useSetClusterTags(cluster.clusterName);
  return (
    <ResourceTagsTab resourceName={cluster.clusterName} tags={cluster.tags} saveTags={saveTags} />
  );
}

/** The cluster page, built without a capture. */
export function ClusterPage() {
  const { cluster: clusterName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: cluster, error, isPending, refetch } = useCluster(clusterName);
  const [isDeleting, setIsDeleting] = useState(false);
  const activeTab = readTab(searchParams, CLUSTER_TAB_IDS);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Cluster not found"
        message={`The cluster ${clusterName} does not exist in this Region.`}
        backHref={ecsPaths.clusters}
        backText="View clusters"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="cluster" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !cluster) return <LoadingState text="Loading cluster" />;
    return (
      <SpaceBetween size="l">
        <ClusterOverview cluster={cluster} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(ecsPaths.cluster(clusterName, detail.activeTabId as ClusterTabId), {
              replace: true,
            })
          }
          tabs={[
            {
              id: 'services',
              label: 'Services',
              content: <ServicesTable cluster={clusterName} />,
            },
            { id: 'tasks', label: 'Tasks', content: <TasksTable cluster={clusterName} /> },
            {
              id: 'infrastructure',
              label: 'Infrastructure',
              content: <InfrastructureTab cluster={cluster} />,
            },
            { id: 'metrics', label: 'Metrics', content: <ClusterMetricsTab cluster={cluster} /> },
            {
              id: 'scheduled-tasks',
              label: 'Scheduled tasks',
              content: <ScheduledTasksTab cluster={clusterName} />,
            },
            {
              id: 'configuration',
              label: 'Configuration',
              content: <ClusterConfigurationTab cluster={cluster} />,
            },
            {
              id: 'event-history',
              label: 'Event history',
              content: <EventHistoryTab cluster={clusterName} />,
            },
            { id: 'tags', label: 'Tags', content: <ClusterTagsTab cluster={cluster} /> },
          ]}
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Cluster" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!cluster} onClick={() => setIsDeleting(true)}>
                Delete cluster
              </Button>
              <Button
                disabled={!cluster}
                onClick={() => navigate(ecsPaths.updateCluster(clusterName))}
              >
                Update cluster
              </Button>
            </SpaceBetween>
          }
        >
          {clusterName}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && (
        <DeleteClusterModal clusterName={clusterName} onDismiss={() => setIsDeleting(false)} />
      )}
    </ContentLayout>
  );
}
