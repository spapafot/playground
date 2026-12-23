import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';
import { useNetworkInterfaces } from '../../ec2/network-interfaces/network-interfaces-queries';
import { useSecurityGroupOptions } from '../../ec2/shared/network-queries';
import { SubnetLink } from '../components/network-links';
import { useRouteTables } from '../route-tables/route-tables-queries';
import { useVpcSubnets } from '../subnets/subnets-queries';
import { formatAvailabilityZone, formatYesNo } from '../vpc-format';
import { endpointPaths, vpcPaths } from '../vpc-paths';
import { formatPolicy } from './endpoint-format';
import {
  type EndpointPage,
  getPageBlocker,
  MANAGE_POLICY,
  MANAGE_ROUTE_TABLES,
  MANAGE_SECURITY_GROUPS,
  MANAGE_SUBNETS,
} from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';

interface EndpointTabProps {
  endpoint: EndpointSummary;
}

/** Opens the form page of a tab; left out where the endpoint cannot change the setting. */
function ManageButton({ endpoint, page }: EndpointTabProps & { page: EndpointPage }) {
  const navigate = useNavigate();
  if (page.getMissingReason(endpoint)) return null;
  return (
    <Button
      disabled={getPageBlocker(page, endpoint) !== undefined}
      onClick={() => navigate(endpointPaths.subpage(endpoint.endpointId, page.segment))}
    >
      {page.title}
    </Button>
  );
}

interface RelatedTableProps<Row> extends EndpointTabProps {
  title: string;
  /** In running text, for example "route tables". */
  resourceLabel: string;
  page: EndpointPage;
  rows: readonly Row[];
  columns: ReadonlyArray<TableProps.ColumnDefinition<Row>>;
  query: { error: ApiError | null; isPending: boolean; refetch: () => Promise<unknown> };
}

/** The resources an endpoint names, with what their own lists know about them. */
function RelatedTable<Row>({
  endpoint,
  title,
  resourceLabel,
  page,
  rows,
  columns,
  query,
}: RelatedTableProps<Row>) {
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={resourceLabel}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return (
    <Table
      items={rows}
      columnDefinitions={columns}
      loading={query.isPending}
      loadingText={`Loading ${resourceLabel}`}
      header={
        <Header
          counter={`(${rows.length})`}
          actions={<ManageButton endpoint={endpoint} page={page} />}
        >
          {title}
        </Header>
      }
      empty={
        <EmptyState
          title={`No ${resourceLabel}`}
          description={`This endpoint has no ${resourceLabel}.`}
        />
      }
    />
  );
}

interface RouteTableRow {
  routeTableId: string;
  name: string | null;
  main: boolean | null;
}

export function RouteTablesTab({ endpoint }: EndpointTabProps) {
  const routeTables = useRouteTables(endpoint.vpcId ?? undefined);
  const rows = endpoint.routeTableIds.map((routeTableId): RouteTableRow => {
    const table = routeTables.data?.find((candidate) => candidate.routeTableId === routeTableId);
    return { routeTableId, name: table?.name ?? null, main: table?.main ?? null };
  });
  return (
    <RelatedTable
      endpoint={endpoint}
      title="Route tables"
      resourceLabel="route tables"
      page={MANAGE_ROUTE_TABLES}
      rows={rows}
      query={routeTables}
      columns={[
        { id: 'name', header: 'Name', cell: (row) => formatValue(row.name) },
        {
          id: 'routeTableId',
          header: 'Route table ID',
          cell: (row) => (
            <RouterLink href={vpcPaths.routeTable(row.routeTableId)}>{row.routeTableId}</RouterLink>
          ),
          isRowHeader: true,
        },
        { id: 'main', header: 'Main', cell: (row) => formatYesNo(row.main) },
      ]}
    />
  );
}

interface SubnetRow {
  subnetId: string;
  name: string | null;
  zone: string;
  ipv4Addresses: string;
  ipv6Addresses: string;
  networkInterfaceId: string | null;
}

/** Instance Connect endpoints have a network interface that EC2 does not list. */
export function SubnetsTab({ endpoint }: EndpointTabProps) {
  const subnets = useVpcSubnets(endpoint.vpcId ?? undefined);
  const networkInterfaces = useNetworkInterfaces();
  const ownInterfaces = (networkInterfaces.data ?? []).filter(({ networkInterfaceId }) =>
    endpoint.networkInterfaceIds.includes(networkInterfaceId),
  );
  const rows = endpoint.subnetIds.map((subnetId): SubnetRow => {
    const subnet = subnets.data?.find((candidate) => candidate.subnetId === subnetId);
    const networkInterface = ownInterfaces.find((candidate) => candidate.subnetId === subnetId);
    return {
      subnetId,
      name: subnet?.name ?? null,
      zone: formatAvailabilityZone(subnet?.availabilityZone, subnet?.availabilityZoneId),
      ipv4Addresses: formatValue(networkInterface?.privateIpAddress),
      ipv6Addresses: formatValue(networkInterface?.ipv6Addresses.join(', ')),
      networkInterfaceId: networkInterface?.networkInterfaceId ?? null,
    };
  });
  return (
    <RelatedTable
      endpoint={endpoint}
      title="Subnets"
      resourceLabel="subnets"
      page={MANAGE_SUBNETS}
      rows={rows}
      query={subnets}
      columns={[
        { id: 'name', header: 'Name', cell: (row) => formatValue(row.name) },
        {
          id: 'subnetId',
          header: 'Subnet ID',
          cell: (row) => <SubnetLink subnetId={row.subnetId} />,
          isRowHeader: true,
        },
        { id: 'zone', header: 'Availability Zone', cell: (row) => row.zone },
        { id: 'ipv4Addresses', header: 'IPv4 addresses', cell: (row) => row.ipv4Addresses },
        { id: 'ipv6Addresses', header: 'IPv6 addresses', cell: (row) => row.ipv6Addresses },
        {
          id: 'networkInterfaceId',
          header: 'Network interface ID',
          cell: ({ networkInterfaceId }) =>
            networkInterfaceId ? (
              <RouterLink href={ec2Paths.networkInterface(networkInterfaceId)}>
                {networkInterfaceId}
              </RouterLink>
            ) : (
              MISSING_VALUE
            ),
        },
      ]}
    />
  );
}

interface SecurityGroupRow {
  groupId: string;
  groupName: string | null;
  description: string | null;
}

export function SecurityGroupsTab({ endpoint }: EndpointTabProps) {
  const groups = useSecurityGroupOptions(endpoint.vpcId ?? undefined);
  const rows = endpoint.securityGroupIds.map((groupId): SecurityGroupRow => {
    const group = groups.data?.find((candidate) => candidate.groupId === groupId);
    return {
      groupId,
      groupName: group?.groupName ?? null,
      description: group?.description ?? null,
    };
  });
  return (
    <RelatedTable
      endpoint={endpoint}
      title="Security groups"
      resourceLabel="security groups"
      page={MANAGE_SECURITY_GROUPS}
      rows={rows}
      query={groups}
      columns={[
        {
          id: 'groupId',
          header: 'Group ID',
          cell: (row) => (
            <RouterLink href={ec2Paths.securityGroup(row.groupId)}>{row.groupId}</RouterLink>
          ),
          isRowHeader: true,
        },
        { id: 'groupName', header: 'Group name', cell: (row) => formatValue(row.groupName) },
        { id: 'description', header: 'Description', cell: (row) => formatValue(row.description) },
      ]}
    />
  );
}

const POLICY_DESCRIPTION = 'Controls the access to the service through this endpoint.';
const INTERFACE_POLICY_DESCRIPTION = `${POLICY_DESCRIPTION} The emulator stores the policy of an interface endpoint without applying it.`;

export function PolicyTab({ endpoint }: EndpointTabProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            endpoint.endpointType === 'Interface'
              ? INTERFACE_POLICY_DESCRIPTION
              : POLICY_DESCRIPTION
          }
          actions={<ManageButton endpoint={endpoint} page={MANAGE_POLICY} />}
        >
          Policy
        </Header>
      }
    >
      <JsonBlock
        text={formatPolicy(endpoint.policyDocument ?? '')}
        label="Endpoint policy"
        showCopyButton
      />
    </Container>
  );
}
