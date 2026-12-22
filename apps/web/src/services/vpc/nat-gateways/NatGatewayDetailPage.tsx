import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Button from '@cloudscape-design/components/button';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableSubnetLink, CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { natGatewayPaths } from '../vpc-paths';
import { MonitoringTab } from './MonitoringTab';
import { useNatGatewayActions } from './nat-gateway-actions';
import { formatConnectivityType, primaryAddress, secondaryAddresses } from './nat-gateway-format';
import { EDIT_SECONDARY_SEGMENT, EDIT_SECONDARY_TITLE } from './nat-gateway-pages';
import type { NatGatewayAddress, NatGatewaySummary } from './nat-gateways-api';
import { useNatGateway } from './nat-gateways-queries';

const DETAILS_COLUMNS = 4;

function ElasticIpLink({ address }: { address: NatGatewayAddress | undefined }) {
  if (!address?.publicIp) return <>{MISSING_VALUE}</>;
  if (!address.allocationId) return <>{address.publicIp}</>;
  return (
    <RouterLink href={ec2Paths.elasticIp(address.allocationId)}>{address.publicIp}</RouterLink>
  );
}

function DetailsContainer({ natGateway }: { natGateway: NatGatewaySummary }) {
  const primary = primaryAddress(natGateway);
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          {
            label: 'NAT gateway ID',
            value: <CopyableValue label="NAT gateway ID" value={natGateway.natGatewayId} />,
          },
          {
            label: 'Connectivity type',
            value: formatConnectivityType(natGateway.connectivityType),
          },
          { label: 'State', value: <VpcStateIndicator state={natGateway.state} /> },
          { label: 'State message', value: formatValue(natGateway.failureMessage) },
          { label: 'VPC', value: <CopyableVpcLink vpcId={natGateway.vpcId} label="VPC ID" /> },
          { label: 'Subnet', value: <CopyableSubnetLink subnetId={natGateway.subnetId} /> },
          { label: 'Primary public IPv4 address', value: <ElasticIpLink address={primary} /> },
          { label: 'Primary private IPv4 address', value: formatValue(primary?.privateIp) },
          {
            label: 'Primary network interface ID',
            value: formatValue(primary?.networkInterfaceId),
          },
          { label: 'Created', value: formatDetailDate(natGateway.createdAt) },
          { label: 'Deleted', value: formatDetailDate(natGateway.deletedAt) },
        ]}
      />
    </Container>
  );
}

const ADDRESS_COLUMNS: TableProps.ColumnDefinition<NatGatewayAddress>[] = [
  {
    id: 'privateIp',
    header: 'Private IPv4 address',
    cell: (address) => formatValue(address.privateIp),
    isRowHeader: true,
  },
  {
    id: 'publicIp',
    header: 'Public IPv4 address',
    cell: (address) => <ElasticIpLink address={address} />,
  },
  {
    id: 'allocationId',
    header: 'Allocation ID',
    cell: (address) => formatValue(address.allocationId),
  },
  {
    id: 'associationId',
    header: 'Association ID',
    cell: (address) => formatValue(address.associationId),
  },
  {
    id: 'networkInterfaceId',
    header: 'Network interface ID',
    cell: (address) => formatValue(address.networkInterfaceId),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (address) => <VpcStateIndicator state={address.status} />,
  },
  {
    id: 'failureMessage',
    header: 'Failure message',
    cell: (address) => formatValue(address.failureMessage),
  },
];

function SecondaryAddressesTab({ natGateway }: { natGateway: NatGatewaySummary }) {
  const navigate = useNavigate();
  const addresses = secondaryAddresses(natGateway);
  return (
    <Table
      items={addresses}
      columnDefinitions={ADDRESS_COLUMNS}
      trackBy="privateIp"
      wrapLines
      header={
        <Header
          counter={`(${addresses.length})`}
          actions={
            <Button
              disabled={natGateway.state !== 'available'}
              onClick={() =>
                navigate(natGatewayPaths.subpage(natGateway.natGatewayId, EDIT_SECONDARY_SEGMENT))
              }
            >
              {EDIT_SECONDARY_TITLE}
            </Button>
          }
        >
          Secondary IPv4 addresses
        </Header>
      }
      empty={
        <EmptyState
          title="No secondary IPv4 addresses"
          description="This NAT gateway has only its primary address."
        />
      }
    />
  );
}

export function NatGatewayDetailPage() {
  const { natGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const natGateway = useNatGateway(natGatewayId);
  const actions = useNatGatewayActions(() => navigate(natGatewayPaths.list));
  return (
    <ResourceDetailLayout
      id={natGatewayId}
      resourceType="NAT gateway"
      query={natGateway}
      listHref={natGatewayPaths.list}
      listTitle="NAT gateways"
      actions={<ResourceActions resource={natGateway.data} actions={actions} />}
    >
      {(gateway) => (
        <SpaceBetween size="l">
          <DetailsContainer natGateway={gateway} />
          <DetailTabs
            ariaLabel="NAT gateway details tabs"
            tabs={[
              {
                id: 'secondary-addresses',
                label: 'Secondary IPv4 addresses',
                content: <SecondaryAddressesTab natGateway={gateway} />,
              },
              {
                id: 'monitoring',
                label: 'Monitoring',
                content: <MonitoringTab natGatewayId={gateway.natGatewayId} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={gateway.natGatewayId}
                    tags={gateway.tags}
                    invalidates={['nat-gateways', 'vpcs']}
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
