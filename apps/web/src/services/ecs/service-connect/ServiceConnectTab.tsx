import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import {
  useNamespaceMembers,
  useNamespaces,
  type NamespaceMember,
} from '../cloud-map/cloud-map-queries';
import type {
  ServiceConnectEndpoint,
  ServiceConnectSettings,
  ServiceDetail,
} from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

function ServiceConnectHeader() {
  return (
    <Header variant="h2" info={<InfoLink topic="Service Connect" />}>
      Service Connect
    </Header>
  );
}

interface EndpointsTableProps {
  endpoints: ServiceConnectEndpoint[];
  namespaceName: string | null;
}

/** ECS publishes "<discovery name>.<namespace>" for an endpoint without a DNS name of its own. */
function endpointDnsName(endpoint: ServiceConnectEndpoint, namespaceName: string | null): string {
  if (endpoint.dnsName) return endpoint.dnsName;
  const discoveryName = endpoint.discoveryName ?? endpoint.portName;
  return namespaceName ? `${discoveryName}.${namespaceName}` : EMPTY_VALUE;
}

function EndpointsTable({ endpoints, namespaceName }: EndpointsTableProps) {
  return (
    <Table<ServiceConnectEndpoint>
      items={endpoints}
      trackBy="portName"
      resizableColumns
      header={<Header counter={`(${endpoints.length})`}>Endpoints</Header>}
      columnDefinitions={[
        { id: 'portName', header: 'Port alias', cell: (row) => row.portName, isRowHeader: true },
        {
          id: 'discoveryName',
          header: 'Discovery name',
          cell: (row) => row.discoveryName ?? row.portName,
        },
        { id: 'dnsName', header: 'DNS name', cell: (row) => endpointDnsName(row, namespaceName) },
        { id: 'port', header: 'Port', cell: (row) => row.port ?? EMPTY_VALUE },
      ]}
      empty={
        <EmptyState
          title="No endpoints"
          description="The service only calls the other services in the namespace."
        />
      }
    />
  );
}

function MembersTable({ namespace }: { namespace: string }) {
  const members = useNamespaceMembers(namespace);
  return (
    <ResourceTable<NamespaceMember>
      title="Services in this namespace"
      variant="container"
      query={members}
      columnDefinitions={[
        {
          id: 'serviceName',
          header: 'Service',
          cell: ({ clusterName, serviceName }) => (
            <RouterLink href={ecsPaths.service(clusterName, serviceName)}>{serviceName}</RouterLink>
          ),
          sortingField: 'serviceName',
          isRowHeader: true,
        },
        {
          id: 'clusterName',
          header: 'Cluster',
          cell: ({ clusterName }) => (
            <RouterLink href={ecsPaths.cluster(clusterName)}>{clusterName}</RouterLink>
          ),
          sortingField: 'clusterName',
        },
      ]}
      getKey={({ clusterName, serviceName }) => `${clusterName}/${serviceName}`}
      getName={({ serviceName }) => serviceName}
      getSearchTexts={({ clusterName, serviceName }) => [serviceName, clusterName]}
      emptyTitle="No services"
      emptyDescription="No services to display."
    />
  );
}

function ServiceConnectDetails({ settings }: { settings: ServiceConnectSettings }) {
  const namespaces = useNamespaces();
  const { namespace, endpoints } = settings;
  // Another tool can have named the namespace by its ARN
  const namespaceName = namespaces.data?.find(({ arn }) => arn === namespace)?.name ?? namespace;
  return (
    <SpaceBetween size="l">
      <Container header={<ServiceConnectHeader />}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Namespace', value: namespaceName ?? EMPTY_VALUE },
            {
              label: 'Configuration',
              value: endpoints.length > 0 ? 'Client and server' : 'Client side only',
            },
          ]}
        />
      </Container>
      <EndpointsTable endpoints={endpoints} namespaceName={namespaceName} />
      {namespace && <MembersTable namespace={namespace} />}
    </SpaceBetween>
  );
}

/** The service's Service Connect tab, built without a capture. */
export function ServiceConnectTab({
  cluster,
  service,
}: {
  cluster: string;
  service: ServiceDetail;
}) {
  const followLink = useFollowLink();
  if (service.serviceConnect) return <ServiceConnectDetails settings={service.serviceConnect} />;
  return (
    <Container header={<ServiceConnectHeader />}>
      <EmptyState
        title="Service Connect is turned off"
        description="Turn it on to let the services of a namespace call each other by name."
        action={
          <Button href={ecsPaths.updateService(cluster, service.serviceName)} onFollow={followLink}>
            Update service
          </Button>
        }
      />
    </Container>
  );
}
