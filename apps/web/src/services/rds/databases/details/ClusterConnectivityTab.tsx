import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { RdsStatusIndicator } from '../../components/RdsStatusIndicator';
import { formatPort } from '../../rds-format';
import { rdsPaths } from '../../rds-paths';
import type { DbCluster, DbInstance } from '../../rds-types';
import {
  formatEnabled,
  formatEndpointType,
  formatInstanceSize,
  instanceRole,
} from '../databases-format';
import { useClusterEndpoints } from '../databases-queries';
import { ConnectBox } from './ConnectBox';

function EndpointsTable({ clusterId }: { clusterId: string }) {
  const { data: endpoints, error, isPending, refetch } = useClusterEndpoints(clusterId);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="endpoints" onRetry={() => void refetch()} />
    );
  }

  return (
    <Table
      variant="container"
      items={endpoints ?? []}
      loading={isPending}
      loadingText="Loading endpoints"
      trackBy={(endpoint) => `${endpoint.type}:${endpoint.id ?? ''}`}
      header={<Header counter={endpoints ? `(${endpoints.length})` : undefined}>Endpoints</Header>}
      empty={<Box textAlign="center">No endpoints</Box>}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Endpoint name',
          cell: (endpoint) => <CopyableValue label="Endpoint" value={endpoint.address} />,
          isRowHeader: true,
        },
        {
          id: 'status',
          header: 'Status',
          cell: (endpoint) =>
            endpoint.status ? <RdsStatusIndicator status={endpoint.status} /> : EMPTY_VALUE,
        },
        { id: 'type', header: 'Type', cell: (endpoint) => formatEndpointType(endpoint.type) },
        { id: 'port', header: 'Port', cell: (endpoint) => formatPort(endpoint.port) },
      ]}
    />
  );
}

interface MembersTableProps {
  cluster: DbCluster;
  members: readonly DbInstance[];
}

function MembersTable({ cluster, members }: MembersTableProps) {
  return (
    <Table
      variant="container"
      items={[...members]}
      trackBy="id"
      header={<Header counter={`(${members.length})`}>DB instances</Header>}
      empty={<Box textAlign="center">This cluster has no DB instances.</Box>}
      columnDefinitions={[
        {
          id: 'id',
          header: 'DB identifier',
          cell: (member) => (
            <RouterLink href={rdsPaths.instance(member.id)}>{member.id}</RouterLink>
          ),
          isRowHeader: true,
        },
        { id: 'role', header: 'Role', cell: (member) => instanceRole(member, cluster) },
        {
          id: 'status',
          header: 'Status',
          cell: (member) => <RdsStatusIndicator status={member.status} />,
        },
        { id: 'size', header: 'Size', cell: (member) => formatInstanceSize(member, cluster) },
        {
          id: 'zone',
          header: 'Region & AZ',
          cell: (member) => member.availabilityZone ?? EMPTY_VALUE,
        },
        {
          id: 'endpoint',
          header: 'Endpoint',
          cell: (member) =>
            member.endpoint
              ? `${member.endpoint.address}:${formatPort(member.endpoint.port)}`
              : EMPTY_VALUE,
        },
      ]}
    />
  );
}

interface ClusterConnectivityTabProps {
  cluster: DbCluster;
  /** The cluster's DB instances, writer first. */
  members: readonly DbInstance[];
}

export function ClusterConnectivityTab({ cluster, members }: ClusterConnectivityTabProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Connectivity &amp; security</Header>}>
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={2}
            items={[
              {
                type: 'group',
                title: 'Networking',
                items: [
                  {
                    label: 'VPC',
                    value: members.find((member) => member.vpcId)?.vpcId ?? EMPTY_VALUE,
                  },
                  { label: 'Subnet group', value: cluster.subnetGroupName ?? EMPTY_VALUE },
                  {
                    label: 'Availability Zones',
                    value: cluster.availabilityZones.join(', ') || EMPTY_VALUE,
                  },
                ],
              },
              {
                type: 'group',
                title: 'Security',
                items: [
                  {
                    label: 'VPC security groups',
                    value:
                      cluster.securityGroups
                        .map((group) => (group.status ? `${group.id} (${group.status})` : group.id))
                        .join(', ') || EMPTY_VALUE,
                  },
                  {
                    label: 'IAM DB authentication',
                    value: formatEnabled(cluster.iamDatabaseAuthenticationEnabled),
                  },
                  { label: 'Data API', value: formatEnabled(cluster.httpEndpointEnabled) },
                ],
              },
            ]}
          />
          <ConnectBox target={cluster} />
        </SpaceBetween>
      </Container>
      <EndpointsTable clusterId={cluster.id} />
      <MembersTable cluster={cluster} members={members} />
    </SpaceBetween>
  );
}
