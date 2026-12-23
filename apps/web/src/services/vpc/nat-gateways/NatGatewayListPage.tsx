import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatListDate, formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { SubnetLink, VpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { natGatewayPaths } from '../vpc-paths';
import { useNatGatewayActions } from './nat-gateway-actions';
import { formatConnectivityType, primaryAddress } from './nat-gateway-format';
import type { NatGatewaySummary } from './nat-gateways-api';
import { useNatGateways } from './nat-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<NatGatewaySummary>[] = [
  editableNameColumn(),
  {
    id: 'natGatewayId',
    header: 'NAT gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => (
      <RouterLink href={natGatewayPaths.details(gateway.natGatewayId)}>
        {gateway.natGatewayId}
      </RouterLink>
    ),
    sortingField: 'natGatewayId',
    isRowHeader: true,
  },
  {
    id: 'connectivityType',
    header: 'Connectivity type',
    cell: (gateway) => formatConnectivityType(gateway.connectivityType),
    sortingField: 'connectivityType',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  {
    id: 'stateMessage',
    header: 'State message',
    cell: (gateway) => formatValue(gateway.failureMessage),
  },
  {
    id: 'publicIp',
    header: 'Primary public IPv4 address',
    minWidth: COLUMN_WIDTHS.address,
    cell: (gateway) => formatValue(primaryAddress(gateway)?.publicIp),
  },
  {
    id: 'privateIp',
    header: 'Primary private IPv4 address',
    minWidth: COLUMN_WIDTHS.address,
    cell: (gateway) => formatValue(primaryAddress(gateway)?.privateIp),
  },
  {
    id: 'networkInterface',
    header: 'Primary network interface ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => formatValue(primaryAddress(gateway)?.networkInterfaceId),
  },
  {
    id: 'vpcId',
    header: 'VPC',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => <VpcLink vpcId={gateway.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'subnetId',
    header: 'Subnet',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => <SubnetLink subnetId={gateway.subnetId} />,
    sortingField: 'subnetId',
  },
  {
    id: 'createdAt',
    header: 'Created',
    minWidth: COLUMN_WIDTHS.date,
    cell: (gateway) => formatListDate(gateway.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'deletedAt',
    header: 'Deleted',
    minWidth: COLUMN_WIDTHS.date,
    cell: (gateway) => formatListDate(gateway.deletedAt),
    sortingField: 'deletedAt',
  },
];

function searchTexts(gateway: NatGatewaySummary): string[] {
  return [
    gateway.natGatewayId,
    gateway.name,
    gateway.connectivityType,
    gateway.state,
    gateway.vpcId,
    gateway.subnetId,
    ...gateway.addresses.flatMap((address) => [address.publicIp, address.privateIp]),
    ...gateway.tags.map((tag) => `${tag.key}: ${tag.value}`),
  ].filter((text) => text !== null);
}

const vpcIdsOf = (gateway: NatGatewaySummary) => [gateway.vpcId];

export function NatGatewayListPage() {
  const navigate = useNavigate();
  const { query, notice } = useVpcFilteredQuery(useNatGateways(), vpcIdsOf);
  const inlineEdit = useInlineNameEdit<NatGatewaySummary>(
    'nat-gateways',
    (gateway) => gateway.natGatewayId,
  );
  const actions = useNatGatewayActions();
  const openCreate = () => navigate(natGatewayPaths.create());
  return (
    <ResourceTable
      title="NAT gateways"
      info={<InfoLink topic="NAT gateways" />}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={inlineEdit}
      getKey={(gateway) => gateway.natGatewayId}
      getName={(gateway) => gateway.natGatewayId}
      getSearchTexts={searchTexts}
      emptyTitle="No NAT gateways"
      emptyDescription="You don't have any NAT gateways in this Region."
      emptyAction={<Button onClick={openCreate}>Create NAT gateway</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions resource={selected} actions={actions} />
          <Button variant="primary" onClick={openCreate}>
            Create NAT gateway
          </Button>
        </SpaceBetween>
      )}
    />
  );
}
