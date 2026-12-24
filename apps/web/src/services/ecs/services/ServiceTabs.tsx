import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ec2Paths } from '../../ec2/ec2-paths';
import { useSubnets } from '../../ec2/shared/network-queries';
import { ecsPaths } from '../ecs-paths';
import { formatEcsStatus, statusIndicatorType } from '../clusters/clusters-format';
import type { ServiceDeployment, ServiceDetail, ServiceEvent } from '../clusters/clusters-types';
import { ServiceDiscoveryPanel } from '../service-discovery/ServiceDiscoveryPanel';
import { matchCountText } from '../../../utils/match-count';

function StatusValue({ status }: { status: string | null }) {
  if (!status) return <>{EMPTY_VALUE}</>;
  return (
    <StatusIndicator type={statusIndicatorType(status)}>{formatEcsStatus(status)}</StatusIndicator>
  );
}

function TaskDefinitionLink({ taskDefinition }: { taskDefinition: string | null }) {
  if (!taskDefinition) return <>{EMPTY_VALUE}</>;
  return <RouterLink href={ecsPaths.taskDefinition(taskDefinition)}>{taskDefinition}</RouterLink>;
}

/** The service's deployments, newest first, from DescribeServices. */
export function DeploymentsTab({ service }: { service: ServiceDetail }) {
  return (
    <Table<ServiceDeployment>
      items={service.deployments}
      trackBy="id"
      resizableColumns
      header={
        <Header counter={`(${service.deployments.length})`} info={<InfoLink topic="Deployments" />}>
          Deployments
        </Header>
      }
      columnDefinitions={[
        { id: 'id', header: 'Deployment ID', cell: (row) => row.id, isRowHeader: true },
        { id: 'status', header: 'Status', cell: (row) => formatEcsStatus(row.status) },
        {
          id: 'rolloutState',
          header: 'Rollout state',
          cell: (row) => <StatusValue status={row.rolloutState} />,
        },
        {
          // Why a rollout failed, for example the circuit breaker stopping it
          id: 'rolloutStateReason',
          header: 'Rollout state reason',
          cell: (row) => row.rolloutStateReason ?? EMPTY_VALUE,
        },
        {
          id: 'taskDefinition',
          header: 'Task definition',
          cell: (row) => <TaskDefinitionLink taskDefinition={row.taskDefinition} />,
        },
        { id: 'desired', header: 'Desired', cell: (row) => row.desiredCount },
        { id: 'pending', header: 'Pending', cell: (row) => row.pendingCount },
        { id: 'running', header: 'Running', cell: (row) => row.runningCount },
        { id: 'failed', header: 'Failed', cell: (row) => row.failedTasks },
        { id: 'createdAt', header: 'Created at', cell: (row) => formatDateTime(row.createdAt) },
        { id: 'updatedAt', header: 'Updated at', cell: (row) => formatDateTime(row.updatedAt) },
      ]}
      empty={<EmptyState title="No deployments" description="No deployments to display." />}
    />
  );
}

function matchesEvent(event: ServiceEvent, filteringText: string): boolean {
  return event.message.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The service's events, newest first. */
export function EventsTab({ service }: { service: ServiceDetail }) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(service.events, {
      filtering: {
        filteringFunction: matchesEvent,
        empty: <EmptyState title="No events" description="No events to display." />,
        noMatch: <EmptyState title="No matches" description="No events match the filter." />,
      },
      pagination: { pageSize },
    });

  return (
    <Table<ServiceEvent>
      {...collectionProps}
      items={items}
      trackBy="id"
      resizableColumns
      wrapLines
      header={
        <Header counter={`(${service.events.length})`} info={<InfoLink topic="Events" />}>
          Events
        </Header>
      }
      columnDefinitions={[
        { id: 'id', header: 'Event ID', cell: (row) => row.id, isRowHeader: true, width: 340 },
        {
          id: 'createdAt',
          header: 'Event time',
          cell: (row) => formatDateTime(row.createdAt),
          width: 330,
        },
        { id: 'message', header: 'Message', cell: (row) => row.message },
      ]}
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Filter events"
          filteringAriaLabel="Filter events"
          countText={matchCountText(filteredItemsCount)}
        />
      }
      pagination={
        <Pagination
          {...paginationProps}
          ariaLabels={{
            nextPageLabel: 'Next page',
            previousPageLabel: 'Previous page',
            pageLabel: (pageNumber) => `Page ${pageNumber}`,
          }}
        />
      }
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="events"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}

function formatCircuitBreaker(service: ServiceDetail): string {
  const { enable, rollback } = service.deploymentConfiguration.circuitBreaker;
  if (!enable) return 'Turned off';
  return rollback ? 'Turned on, with rollback' : 'Turned on';
}

function formatPercent(value: number | null): string {
  return value === null ? EMPTY_VALUE : `${value}%`;
}

function ListValue({ values }: { values: readonly string[] }) {
  if (values.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {values.map((value) => (
        <Box key={value}>{value}</Box>
      ))}
    </SpaceBetween>
  );
}

/** "Configuration and networking": the deployment settings and the awsvpc configuration. */
export function ConfigurationTab({
  cluster,
  service,
}: {
  cluster: string;
  service: ServiceDetail;
}) {
  const network = service.networkConfiguration;
  // The service keeps its subnets only; their VPC comes from the EC2 subnets
  const subnets = useSubnets();
  const vpcId = subnets.data?.find((subnet) => subnet.subnetId === network?.subnets[0])?.vpcId;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Service configuration</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Service type', value: service.schedulingStrategy ?? EMPTY_VALUE },
            { label: 'Desired tasks', value: service.desiredCount },
            {
              label: 'Min running tasks %',
              value: formatPercent(service.deploymentConfiguration.minimumHealthyPercent),
            },
            {
              label: 'Max running tasks %',
              value: formatPercent(service.deploymentConfiguration.maximumPercent),
            },
            { label: 'Deployment circuit breaker', value: formatCircuitBreaker(service) },
            {
              label: 'Deployment strategy',
              value: formatEcsStatus(service.deploymentConfiguration.strategy),
            },
            { label: 'Platform version', value: service.platformVersion ?? EMPTY_VALUE },
            { label: 'Created by', value: service.createdBy ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Network configuration</Header>}>
        {network ? (
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'VPC', value: vpcId ?? EMPTY_VALUE },
              { label: 'Subnets', value: <ListValue values={network.subnets} /> },
              { label: 'Security groups', value: <ListValue values={network.securityGroups} /> },
              {
                label: 'Public IP',
                value: (
                  <StatusIndicator type={network.assignPublicIp ? 'success' : 'stopped'}>
                    {network.assignPublicIp ? 'Turned on' : 'Turned off'}
                  </StatusIndicator>
                ),
              },
            ]}
          />
        ) : (
          <Box color="text-body-secondary">The service has no awsvpc network configuration.</Box>
        )}
      </Container>
      <Container header={<Header variant="h2">Load balancing</Header>}>
        {service.loadBalancers.length > 0 ? (
          <KeyValuePairs
            columns={3}
            items={[
              {
                label: 'Target groups',
                value: (
                  <SpaceBetween size="xxxs">
                    {service.loadBalancers.map(({ targetGroupArn, targetGroupName }) => (
                      <RouterLink key={targetGroupArn} href={ec2Paths.targetGroup(targetGroupName)}>
                        {targetGroupName}
                      </RouterLink>
                    ))}
                  </SpaceBetween>
                ),
              },
              {
                label: 'Containers',
                value: (
                  <ListValue
                    values={service.loadBalancers.map(
                      ({ containerName, containerPort }) => `${containerName}:${containerPort}`,
                    )}
                  />
                ),
              },
              {
                label: 'Health check grace period',
                value: `${service.healthCheckGracePeriodSeconds ?? 0} seconds`,
              },
            ]}
          />
        ) : (
          <Box color="text-body-secondary">The service does not use load balancing.</Box>
        )}
      </Container>
      <ServiceDiscoveryPanel cluster={cluster} service={service} />
    </SpaceBetween>
  );
}
