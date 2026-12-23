import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatEcsStatus } from '../clusters/clusters-format';
import type { ServiceDetail, ServiceDiscoverySettings } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import { useDiscoveryService, type DiscoveryInstance } from './service-discovery-queries';

interface RegistryDetailsProps {
  cluster: string;
  service: ServiceDetail;
  settings: ServiceDiscoverySettings;
}

/** Another tool can register an instance that is not a task. */
function InstanceLink({ instance }: { instance: DiscoveryInstance }) {
  if (!instance.clusterName) return <>{instance.id}</>;
  return (
    <RouterLink href={ecsPaths.task(instance.clusterName, instance.id)}>{instance.id}</RouterLink>
  );
}

function InstancesTable({ instances }: { instances: DiscoveryInstance[] }) {
  return (
    <Table<DiscoveryInstance>
      variant="embedded"
      items={instances}
      trackBy="id"
      resizableColumns
      header={
        <Header variant="h3" counter={`(${instances.length})`}>
          Registered tasks
        </Header>
      }
      columnDefinitions={[
        {
          id: 'id',
          header: 'Task',
          cell: (row) => <InstanceLink instance={row} />,
          isRowHeader: true,
        },
        { id: 'service', header: 'Service', cell: (row) => row.serviceName ?? EMPTY_VALUE },
        { id: 'cluster', header: 'Cluster', cell: (row) => row.clusterName ?? EMPTY_VALUE },
        { id: 'ip', header: 'Private IP', cell: (row) => row.ipv4Address ?? EMPTY_VALUE },
        { id: 'port', header: 'Port', cell: (row) => row.port ?? EMPTY_VALUE },
        { id: 'health', header: 'Health status', cell: (row) => formatEcsStatus(row.healthStatus) },
      ]}
      empty={
        <EmptyState
          title="No registered tasks"
          description="A task registers when it runs, and leaves when it stops."
        />
      }
    />
  );
}

function RegistryDetails({ cluster, service, settings }: RegistryDetailsProps) {
  const { data, error, isPending, refetch } = useDiscoveryService(settings.serviceId, {
    clusterName: cluster,
    serviceName: service.serviceName,
    runningCount: service.runningCount,
  });

  if (isNotFound(error)) {
    return (
      <Alert type="warning">
        The service discovery service {settings.serviceId} no longer exists in AWS Cloud Map, so the
        tasks can&apos;t register. Update the service to choose another.
      </Alert>
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="service discovery service"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading service discovery" />;
  return (
    <SpaceBetween size="l">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Service discovery name', value: data.name },
          { label: 'Service discovery ID', value: data.id },
          { label: 'Namespace', value: data.namespaceName },
          {
            label: 'DNS name',
            value: data.recordTypes.length > 0 ? `${data.name}.${data.namespaceName}` : EMPTY_VALUE,
          },
          { label: 'DNS record type', value: data.recordTypes.join(', ') || EMPTY_VALUE },
          {
            label: 'TTL',
            value: data.ttlSeconds === null ? EMPTY_VALUE : `${data.ttlSeconds} seconds`,
          },
          {
            label: 'Registered container port',
            value: settings.containerName
              ? `${settings.containerName}:${settings.containerPort}`
              : EMPTY_VALUE,
          },
        ]}
      />
      <InstancesTable instances={data.instances} />
    </SpaceBetween>
  );
}

/** "Service discovery" of the Configuration and networking tab, built without a capture. */
export function ServiceDiscoveryPanel({
  cluster,
  service,
}: {
  cluster: string;
  service: ServiceDetail;
}) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Service discovery" />}>
          Service discovery
        </Header>
      }
    >
      {service.serviceDiscovery ? (
        <RegistryDetails cluster={cluster} service={service} settings={service.serviceDiscovery} />
      ) : (
        <Box color="text-body-secondary">The service does not use service discovery.</Box>
      )}
    </Container>
  );
}
