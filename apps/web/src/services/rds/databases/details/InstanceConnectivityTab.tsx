import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatPort } from '../../rds-format';
import { rdsPaths } from '../../rds-paths';
import type { DbCluster, DbInstance } from '../../rds-types';
import { formatYesNo, instanceRole, ROLES } from '../databases-format';
import { ConnectBox } from './ConnectBox';

const NETWORK_TYPE_LABELS: Record<string, string> = { IPV4: 'IPv4', DUAL: 'Dual-stack mode' };
const REPLICATION_STATUS_TYPE = 'read replication';

function ValueList({ values }: { values: readonly string[] }) {
  if (values.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {values.map((value) => (
        <Box key={value}>{value}</Box>
      ))}
    </SpaceBetween>
  );
}

function replicationState(instance: DbInstance): string {
  const info = instance.statusInfos.find((status) => status.type === REPLICATION_STATUS_TYPE);
  return info?.status ?? EMPTY_VALUE;
}

interface ReplicationTableProps {
  instance: DbInstance;
  instances: readonly DbInstance[];
}

/** The primary and its replicas, shown for an instance that is either (convention). */
function ReplicationTable({ instance, instances }: ReplicationTableProps) {
  const primaryId = instance.readReplicaSourceId ?? instance.id;
  const primary = instances.find((candidate) => candidate.id === primaryId);
  const replicas = instances.filter((candidate) => candidate.readReplicaSourceId === primaryId);
  const rows = [...(primary ? [primary] : []), ...replicas];

  return (
    <Table
      variant="container"
      items={rows}
      trackBy="id"
      header={<Header counter={`(${rows.length})`}>Replication</Header>}
      columnDefinitions={[
        {
          id: 'id',
          header: 'DB identifier',
          cell: (row) => <RouterLink href={rdsPaths.instance(row.id)}>{row.id}</RouterLink>,
          isRowHeader: true,
        },
        {
          id: 'role',
          header: 'Role',
          cell: (row) => (row.readReplicaSourceId ? ROLES.replica : ROLES.primary),
        },
        { id: 'zone', header: 'Region & AZ', cell: (row) => row.availabilityZone ?? EMPTY_VALUE },
        {
          id: 'source',
          header: 'Replication source',
          cell: (row) => row.readReplicaSourceId ?? EMPTY_VALUE,
        },
        { id: 'state', header: 'Replication state', cell: replicationState },
      ]}
    />
  );
}

interface InstanceConnectivityTabProps {
  instance: DbInstance;
  /** The cluster of a member, whose database name and master user the member shares. */
  cluster: DbCluster | null;
  /** Every instance, for the replication table. */
  instances: readonly DbInstance[];
}

export function InstanceConnectivityTab({
  instance,
  cluster,
  instances,
}: InstanceConnectivityTabProps) {
  const role = instanceRole(instance, null);
  const showsReplication = role === ROLES.primary || role === ROLES.replica;
  const endpointAddress = instance.endpoint?.address;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Connectivity &amp; security</Header>}>
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={3}
            items={[
              {
                type: 'group',
                title: 'Endpoint & port',
                items: [
                  {
                    label: 'Endpoint',
                    value: endpointAddress ? (
                      <CopyableValue label="Endpoint" value={endpointAddress} />
                    ) : (
                      EMPTY_VALUE
                    ),
                  },
                  { label: 'Port', value: formatPort(instance.endpoint?.port) },
                ],
              },
              {
                type: 'group',
                title: 'Networking',
                items: [
                  { label: 'Availability Zone', value: instance.availabilityZone ?? EMPTY_VALUE },
                  { label: 'VPC', value: instance.vpcId ?? EMPTY_VALUE },
                  { label: 'Subnet group', value: instance.subnetGroup?.name ?? EMPTY_VALUE },
                  {
                    label: 'Subnets',
                    value: (
                      <ValueList
                        values={(instance.subnetGroup?.subnets ?? []).map((subnet) => subnet.id)}
                      />
                    ),
                  },
                  {
                    label: 'Network type',
                    value: instance.networkType
                      ? (NETWORK_TYPE_LABELS[instance.networkType] ?? instance.networkType)
                      : EMPTY_VALUE,
                  },
                ],
              },
              {
                type: 'group',
                title: 'Security',
                items: [
                  {
                    label: 'VPC security groups',
                    value: (
                      <ValueList
                        // An Aurora member reports an emulator default group; the cluster's are real
                        values={(cluster?.securityGroups ?? instance.securityGroups).map((group) =>
                          group.status ? `${group.id} (${group.status})` : group.id,
                        )}
                      />
                    ),
                  },
                  { label: 'Publicly accessible', value: formatYesNo(instance.publiclyAccessible) },
                  {
                    label: 'Certificate authority',
                    value: instance.caCertificateIdentifier ?? EMPTY_VALUE,
                  },
                  {
                    label: 'DB instance certificate expiration date',
                    value: formatDateTime(instance.certificateValidTill),
                  },
                ],
              },
            ]}
          />
          <ConnectBox
            target={{
              engine: instance.engine,
              endpoint: instance.endpoint,
              databaseName: instance.databaseName ?? cluster?.databaseName ?? null,
              masterUsername: instance.masterUsername ?? cluster?.masterUsername ?? null,
            }}
          />
        </SpaceBetween>
      </Container>
      {showsReplication && <ReplicationTable instance={instance} instances={instances} />}
    </SpaceBetween>
  );
}
