import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { BlockPublicAccessIndicator } from '../components/BlockPublicAccessIndicator';
import { NetworkAclLink } from '../components/network-links';
import {
  TAG_FILTER_PROPERTY,
  useTagFilterRows,
  type WithTagValues,
} from '../components/tag-filter';
import { formatAvailabilityZone, formatIdWithName, formatYesNo } from '../vpc-format';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { vpcPaths } from '../vpc-paths';
import { currentSelection } from '../components/current-selection';
import { SubnetDetailsContainer } from './SubnetDetailsContainer';
import { useSubnetActions } from './SubnetActions';
import { formatInternetAccess, SUBNET_LIST_FILTER_KEYS } from './subnet-format';
import { useVpcSubnets } from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', operators: [':', '!:', '=', '!='] },
  { key: 'subnetId', propertyLabel: 'Subnet ID', operators: [':', '=', '!='] },
  { key: 'state', propertyLabel: 'State', operators: [':', '=', '!='] },
  { key: 'vpcId', propertyLabel: 'VPC', operators: [':', '=', '!='] },
  { key: 'cidrBlock', propertyLabel: 'IPv4 CIDR', operators: [':', '=', '!='] },
  { key: 'ipv6CidrBlock', propertyLabel: 'IPv6 CIDR', operators: [':', '=', '!='] },
  { key: 'availabilityZone', propertyLabel: 'Availability Zone', operators: [':', '=', '!='] },
  { key: 'routeTableId', propertyLabel: 'Route table', operators: [':', '=', '!='] },
  { key: 'networkAclId', propertyLabel: 'Network ACL', operators: [':', '=', '!='] },
  { key: 'ownerId', propertyLabel: 'Owner ID', operators: [':', '=', '!='] },
  TAG_FILTER_PROPERTY,
].map((property) => ({ ...property, groupValuesLabel: `${property.propertyLabel} values` }));

const COLUMNS: TableProps.ColumnDefinition<WithTagValues<SubnetSummary>>[] = [
  editableNameColumn(),
  {
    id: 'subnetId',
    header: 'Subnet ID',
    cell: (subnet) => (
      <RouterLink href={vpcPaths.subnet(subnet.subnetId)}>{subnet.subnetId}</RouterLink>
    ),
    sortingField: 'subnetId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (subnet) => <Ec2StateIndicator state={subnet.state} />,
    sortingField: 'state',
  },
  {
    id: 'vpc',
    header: 'VPC',
    cell: (subnet) =>
      subnet.vpcId ? (
        <RouterLink href={vpcPaths.vpc(subnet.vpcId)}>
          {formatIdWithName(subnet.vpcId, subnet.vpcName)}
        </RouterLink>
      ) : (
        MISSING_VALUE
      ),
    sortingField: 'vpcId',
  },
  {
    id: 'blockPublicAccess',
    header: 'Block Public Access',
    cell: (subnet) => <BlockPublicAccessIndicator mode={subnet.blockPublicAccess} />,
  },
  {
    id: 'cidrBlock',
    header: 'IPv4 CIDR',
    cell: (subnet) => formatValue(subnet.cidrBlock),
    sortingField: 'cidrBlock',
  },
  {
    id: 'ipv6CidrBlock',
    header: 'IPv6 CIDR',
    cell: (subnet) => formatValue(subnet.ipv6CidrBlock),
    sortingField: 'ipv6CidrBlock',
  },
  {
    id: 'ipv6CidrAssociationId',
    header: 'IPv6 CIDR association ID',
    cell: (subnet) => formatValue(subnet.ipv6CidrAssociationId),
  },
  {
    id: 'availableIps',
    header: 'Available IPv4 addresses',
    cell: (subnet) => formatValue(subnet.availableIpAddressCount),
    sortingField: 'availableIpAddressCount',
  },
  {
    id: 'availabilityZone',
    header: 'Availability Zone',
    cell: (subnet) => formatAvailabilityZone(subnet.availabilityZone, subnet.availabilityZoneId),
    sortingField: 'availabilityZone',
  },
  {
    id: 'networkBorderGroup',
    header: 'Network border group',
    cell: (subnet) => formatValue(subnet.networkBorderGroup),
  },
  {
    id: 'routeTable',
    header: 'Route table',
    cell: (subnet) =>
      subnet.routeTableId ? (
        <RouterLink href={vpcPaths.routeTable(subnet.routeTableId)}>
          {formatIdWithName(subnet.routeTableId, subnet.routeTableName)}
        </RouterLink>
      ) : (
        MISSING_VALUE
      ),
    sortingField: 'routeTableId',
  },
  {
    id: 'internetAccess',
    header: 'Internet access',
    cell: (subnet) => formatInternetAccess(subnet.internetAccess),
  },
  {
    id: 'networkAcl',
    header: 'Network ACL',
    cell: (subnet) => <NetworkAclLink networkAclId={subnet.networkAclId} />,
  },
  {
    id: 'defaultForAz',
    header: 'Default subnet',
    cell: (subnet) => formatYesNo(subnet.defaultForAz),
  },
  {
    id: 'mapPublicIp',
    header: 'Auto-assign public IPv4 address',
    cell: (subnet) => formatYesNo(subnet.mapPublicIpOnLaunch),
  },
  {
    id: 'assignIpv6',
    header: 'Auto-assign IPv6 address',
    cell: (subnet) => formatYesNo(subnet.assignIpv6AddressOnCreation),
  },
  { id: 'owner', header: 'Owner ID', cell: (subnet) => formatValue(subnet.ownerId) },
];

/**
 * ?subnetId=a&subnetId=b (any of them) and ?vpcId= preset the filter, so Create subnet and the
 * VPC pages can link to a filtered list.
 */
function filterFromSearchParams(searchParams: URLSearchParams): PropertyFilterQuery {
  const subnetTokens = searchParams
    .getAll(SUBNET_LIST_FILTER_KEYS.subnetId)
    .map((value) => ({ propertyKey: 'subnetId', operator: '=', value }));
  if (subnetTokens.length > 0) return { tokens: subnetTokens, operation: 'or' };
  const vpcId = searchParams.get(SUBNET_LIST_FILTER_KEYS.vpcId);
  if (vpcId)
    return { tokens: [{ propertyKey: 'vpcId', operator: '=', value: vpcId }], operation: 'and' };
  return { tokens: [], operation: 'and' };
}

const vpcIdsOf = (subnet: SubnetSummary) => [subnet.vpcId];

export function SubnetListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { query: subnets, notice } = useVpcFilteredQuery(useVpcSubnets(), vpcIdsOf);
  const rows = useTagFilterRows(subnets.data);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const inlineEdit = useInlineNameEdit<WithTagValues<SubnetSummary>>(
    'subnets',
    (subnet) => subnet.subnetId,
  );
  const collection = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Find subnets by attribute or tag',
    defaultQuery: filterFromSearchParams(searchParams),
    empty: (
      <EmptyState
        title="No subnets"
        description="You don't have any subnets in this Region."
        action={<Button onClick={() => navigate(vpcPaths.createSubnet())}>Create subnet</Button>}
      />
    ),
    trackBy: 'subnetId',
    pageSize,
  });
  const selectedItems = currentSelection(
    collection.collectionProps.selectedItems,
    rows,
    (subnet) => subnet.subnetId,
  );
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const actions = useSubnetActions({
    subnets: selectedItems,
    onDeleted: (subnetIds) =>
      collection.actions.setSelectedItems(
        selectedItems.filter((subnet) => !subnetIds.includes(subnet.subnetId)),
      ),
  });

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.name ? `${selected.subnetId} / ${selected.name}` : selected.subnetId,
          content: <SubnetDetailsContainer subnet={selected} />,
        }
      : {
          header:
            selectedItems.length > 1
              ? `${selectedItems.length} subnets selected`
              : 'Select a subnet',
          content: (
            <Box color="text-status-inactive">
              {selectedItems.length > 1
                ? 'Select one subnet to see its details.'
                : 'Select a subnet above to see its details.'}
            </Box>
          ),
        },
  );

  function onAction(id: string): void {
    if (id === 'create') navigate(vpcPaths.createSubnet());
    else if (id === 'view' && selected) navigate(vpcPaths.subnet(selected.subnetId));
    else actions.onItemClick(id);
  }

  const total = subnets.data?.length ?? 0;

  return (
    <>
      {subnets.error && subnets.data && (
        <ResourceErrorAlert
          error={subnets.error}
          resourceLabel="subnets"
          onRetry={() => void subnets.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        empty={
          subnets.error && !subnets.data ? (
            <ResourceErrorAlert
              error={subnets.error}
              resourceLabel="subnets"
              onRetry={() => void subnets.refetch()}
            />
          ) : (
            collection.collectionProps.empty
          )
        }
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        selectionType="multi"
        variant="full-page"
        loading={subnets.isPending}
        loadingText="Loading subnets"
        columnDefinitions={COLUMNS}
        submitEdit={inlineEdit.submitEdit}
        ariaLabels={{
          ...inlineEdit.ariaLabels,
          selectionGroupLabel: 'Subnet selection',
          allItemsSelectionLabel: () => 'Select all subnets',
          itemSelectionLabel: (_selection, subnet) => `Select ${subnet.subnetId}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={
              subnets.data
                ? selectedItems.length > 0
                  ? `(${selectedItems.length}/${total})`
                  : `(${total})`
                : undefined
            }
            description={notice}
            info={<InfoLink topic="Subnets" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh subnets"
                  loading={subnets.isFetching && !subnets.isPending}
                  onClick={() => void subnets.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'create', text: 'Create subnet' },
                    { id: 'view', text: 'View details', disabled: !selected },
                    ...actions.items,
                  ]}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(vpcPaths.createSubnet())}>
                  Create subnet
                </Button>
              </SpaceBetween>
            }
          >
            Subnets
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="subnets"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {actions.modals}
    </>
  );
}
