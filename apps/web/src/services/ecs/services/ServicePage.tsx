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
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  formatCompute,
  formatEcsStatus,
  formatTaskCounts,
  statusIndicatorType,
} from '../clusters/clusters-format';
import { useService, useSetServiceTags, useTaskDefinition } from '../clusters/clusters-queries';
import type { ServiceDetail, TaskDefinitionContainer } from '../clusters/clusters-types';
import { ResourceTagsTab } from '../clusters/ResourceTagsTab';
import { ecsPaths, readTab, SERVICE_TAB_IDS, type ServiceTabId } from '../ecs-paths';
import { WorkloadLogsTab, type LoggingContainer } from '../logs/WorkloadLogsTab';
import { AutoScalingTab } from '../auto-scaling/AutoScalingTab';
import { HealthAndMetricsTab } from '../metrics/HealthAndMetricsTab';
import { ServiceConnectTab } from '../service-connect/ServiceConnectTab';
import { TasksTable } from '../tasks/TasksTable';
import { DeleteServiceModal } from './DeleteServiceModal';
import { ConfigurationTab, DeploymentsTab, EventsTab } from './ServiceTabs';

function ServiceOverview({ service }: { service: ServiceDetail }) {
  return (
    <Container header={<Header variant="h2">Service overview</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Status',
            value: (
              <StatusIndicator type={statusIndicatorType(service.status)}>
                {formatEcsStatus(service.status)}
              </StatusIndicator>
            ),
          },
          { label: 'ARN', value: <CopyableValue label="ARN" value={service.serviceArn} /> },
          {
            label: 'Cluster',
            value: (
              <RouterLink href={ecsPaths.cluster(service.clusterName)}>
                {service.clusterName}
              </RouterLink>
            ),
          },
          { label: 'Service type', value: service.schedulingStrategy ?? EMPTY_VALUE },
          {
            label: 'Task definition: revision',
            value: service.taskDefinition ? (
              <RouterLink href={ecsPaths.taskDefinition(service.taskDefinition)}>
                {service.taskDefinition}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Tasks',
            value: (
              <SpaceBetween size="xxxs">
                <Box>{formatTaskCounts(service.pendingCount, service.runningCount)}</Box>
                <Box variant="small" color="text-body-secondary">
                  Desired tasks: {service.desiredCount}
                </Box>
              </SpaceBetween>
            ),
          },
          {
            label: 'Launch type',
            value: formatCompute(service.launchType, service.capacityProviderStrategy),
          },
          { label: 'Created', value: formatDateTime(service.createdAt) },
        ]}
      />
    </Container>
  );
}

function ServiceTagsTab({ cluster, service }: { cluster: string; service: ServiceDetail }) {
  const saveTags = useSetServiceTags(cluster, service.serviceName);
  return (
    <ResourceTagsTab resourceName={service.serviceName} tags={service.tags} saveTags={saveTags} />
  );
}

function toLoggingContainer(container: TaskDefinitionContainer): LoggingContainer {
  const name = container.name ?? '';
  const { logDriver, options } = container.logConfiguration ?? {};
  const logGroupName = options?.['awslogs-group'];
  const prefix = options?.['awslogs-stream-prefix'];
  return {
    name,
    logConfiguration:
      logDriver === 'awslogs' && logGroupName && prefix
        ? { logGroupName, streamPrefix: `${prefix}/${name}/` }
        : null,
  };
}

function ServiceLogsTab({ cluster, service }: { cluster: string; service: ServiceDetail }) {
  const [family = null, revision = null] = service.taskDefinition?.split(':') ?? [];
  const taskDefinition = useTaskDefinition(family, revision === null ? null : Number(revision));
  if (taskDefinition.error) {
    return (
      <ResourceErrorAlert
        error={taskDefinition.error}
        resourceLabel="task definition"
        onRetry={() => void taskDefinition.refetch()}
      />
    );
  }
  if (taskDefinition.isPending) return <LoadingState text="Loading log configuration" />;
  return (
    <WorkloadLogsTab
      workload={{ cluster, serviceName: service.serviceName }}
      containers={(taskDefinition.data.containerDefinitions ?? []).map(toLoggingContainer)}
    />
  );
}

/** The service page, built without a capture. It polls while the service is deploying. */
export function ServicePage() {
  const { cluster = '', service: serviceName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: service, error, isPending, refetch } = useService(cluster, serviceName);
  const [isDeleting, setIsDeleting] = useState(false);
  const activeTab = readTab(searchParams, SERVICE_TAB_IDS);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Service not found"
        message={`The service ${serviceName} does not exist in the cluster ${cluster}.`}
        backHref={ecsPaths.cluster(cluster, 'services')}
        backText="View services"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="service" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !service) return <LoadingState text="Loading service" />;
    return (
      <SpaceBetween size="l">
        <ServiceOverview service={service} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(ecsPaths.service(cluster, serviceName, detail.activeTabId as ServiceTabId), {
              replace: true,
            })
          }
          tabs={[
            {
              id: 'tasks',
              label: 'Tasks',
              content: <TasksTable cluster={cluster} serviceName={serviceName} />,
            },
            {
              id: 'metrics',
              label: 'Health and metrics',
              content: <HealthAndMetricsTab cluster={cluster} service={service} />,
            },
            {
              id: 'logs',
              label: 'Logs',
              content: <ServiceLogsTab cluster={cluster} service={service} />,
            },
            {
              id: 'deployments',
              label: 'Deployments',
              content: <DeploymentsTab service={service} />,
            },
            { id: 'events', label: 'Events', content: <EventsTab service={service} /> },
            {
              id: 'configuration',
              label: 'Configuration and networking',
              content: <ConfigurationTab cluster={cluster} service={service} />,
            },
            {
              id: 'autoscaling',
              label: 'Service auto scaling',
              content: <AutoScalingTab cluster={cluster} service={service} />,
            },
            {
              id: 'service-connect',
              label: 'Service Connect',
              content: <ServiceConnectTab cluster={cluster} service={service} />,
            },
            {
              id: 'tags',
              label: 'Tags',
              content: <ServiceTagsTab cluster={cluster} service={service} />,
            },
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
          info={<InfoLink topic="Service" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!service} onClick={() => setIsDeleting(true)}>
                Delete service
              </Button>
              <Button
                variant="primary"
                disabled={!service || service.status !== 'ACTIVE'}
                onClick={() => navigate(ecsPaths.updateService(cluster, serviceName))}
              >
                Update service
              </Button>
            </SpaceBetween>
          }
        >
          {serviceName}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && (
        <DeleteServiceModal
          cluster={cluster}
          serviceName={serviceName}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(ecsPaths.cluster(cluster, 'services'))}
        />
      )}
    </ContentLayout>
  );
}
