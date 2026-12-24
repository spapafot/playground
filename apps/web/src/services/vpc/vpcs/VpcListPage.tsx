import type { PropertyFilterProperty } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { BlockPublicAccessIndicator } from '../components/BlockPublicAccessIndicator';
import { DhcpOptionSetLink, EncryptionControlLink } from '../components/network-links';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { vpcPaths } from '../vpc-paths';
import { formatBlockPublicAccess, formatYesNo } from '../vpc-format';
import { useVpcActions } from './use-vpc-actions';
import { formatEncryptionMode } from '../encryption-controls/encryption-control-display';
import { formatList, vpcTitle } from './vpc-display';
import { VpcListTabs } from './VpcListTabs';
import { VpcDetailsContainer } from './VpcDetailsContainer';
import { VpcResourceMapContainer } from './VpcResourceMapContainer';
import { useVpc, useVpcList } from './vpcs-queries';
import type { VpcSummary } from './vpcs-types';

/** A VPC with the text values the property filter matches on. */
interface VpcRow extends VpcSummary {
  ipv4Cidrs: string;
  ipv6Cidrs: string;
  encryptionControlId: string;
  encryptionControlMode: string;
  blockPublicAccessLabel: string;
  defaultVpc: string;
  tagValues: string;
}

function toRow(vpc: VpcSummary): VpcRow {
  return {
    ...vpc,
    ipv4Cidrs: formatList(vpc.ipv4CidrBlocks.map((block) => block.cidrBlock)),
    ipv6Cidrs: formatList(vpc.ipv6CidrBlocks.map((block) => block.cidrBlock)),
    encryptionControlId: formatValue(vpc.encryptionControl?.id),
    encryptionControlMode: formatEncryptionMode(vpc.encryptionControl?.mode),
    blockPublicAccessLabel: formatBlockPublicAccess(vpc.blockPublicAccess),
    defaultVpc: formatYesNo(vpc.isDefault),
    tagValues: vpc.tags.map((tag) => `${tag.key}: ${tag.value}`).join(', '),
  };
}

const TEXT_OPERATORS = [':', '!:', '=', '!='];
const EXACT_OPERATORS = ['=', '!='];

function property(
  key: keyof VpcRow,
  label: string,
  operators = TEXT_OPERATORS,
): PropertyFilterProperty {
  return { key, propertyLabel: label, groupValuesLabel: `${label} values`, operators };
}

const FILTERING_PROPERTIES: PropertyFilterProperty[] = [
  property('name', 'Name'),
  property('vpcId', 'VPC ID'),
  property('state', 'State', EXACT_OPERATORS),
  property('encryptionControlId', 'Encryption control ID'),
  property('encryptionControlMode', 'Encryption control mode', EXACT_OPERATORS),
  property('ipv4Cidrs', 'IPv4 CIDR'),
  property('ipv6Cidrs', 'IPv6 CIDR'),
  property('dhcpOptionsId', 'DHCP option set'),
  property('mainRouteTableId', 'Main route table'),
  property('mainNetworkAclId', 'Main network ACL'),
  property('tenancy', 'Tenancy', EXACT_OPERATORS),
  property('defaultVpc', 'Default VPC', EXACT_OPERATORS),
  property('ownerId', 'Owner ID'),
  property('tagValues', 'Tag'),
];

function routeTableLink(routeTableId: string | null) {
  if (!routeTableId) return MISSING_VALUE;
  return <RouterLink href={vpcPaths.routeTable(routeTableId)}>{routeTableId}</RouterLink>;
}

/** The captured column order (02). */
const COLUMNS: TableProps.ColumnDefinition<VpcRow>[] = [
  editableNameColumn(),
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (vpc) => <RouterLink href={vpcPaths.vpc(vpc.vpcId)}>{vpc.vpcId}</RouterLink>,
    sortingField: 'vpcId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (vpc) => <Ec2StateIndicator state={vpc.state} />,
    sortingField: 'state',
  },
  {
    id: 'encryptionControlId',
    header: 'Encryption control ID',
    cell: (vpc) => <EncryptionControlLink controlId={vpc.encryptionControl?.id} />,
  },
  {
    id: 'encryptionControlMode',
    header: 'Encryption control mode',
    cell: (vpc) => vpc.encryptionControlMode,
  },
  {
    id: 'blockPublicAccess',
    header: 'Block Public Access',
    cell: (vpc) => <BlockPublicAccessIndicator mode={vpc.blockPublicAccess} />,
  },
  { id: 'ipv4Cidr', header: 'IPv4 CIDR', cell: (vpc) => vpc.ipv4Cidrs, sortingField: 'cidrBlock' },
  { id: 'ipv6Cidr', header: 'IPv6 CIDR', cell: (vpc) => vpc.ipv6Cidrs },
  {
    id: 'dhcpOptions',
    header: 'DHCP option set',
    cell: (vpc) => <DhcpOptionSetLink dhcpOptionsId={vpc.dhcpOptionsId} />,
  },
  {
    id: 'mainRouteTable',
    header: 'Main route table',
    cell: (vpc) => routeTableLink(vpc.mainRouteTableId),
  },
  {
    id: 'mainNetworkAcl',
    header: 'Main network ACL',
    cell: (vpc) => formatValue(vpc.mainNetworkAclId),
  },
  { id: 'tenancy', header: 'Tenancy', cell: (vpc) => formatValue(vpc.tenancy) },
  {
    id: 'defaultVpc',
    header: 'Default VPC',
    cell: (vpc) => vpc.defaultVpc,
    sortingField: 'defaultVpc',
  },
  { id: 'ownerId', header: 'Owner ID', cell: (vpc) => formatValue(vpc.ownerId) },
];

/** The split panel: the details page's Details container and Resource map. */
function VpcPanel({ vpcId }: { vpcId: string }) {
  const vpc = useVpc(vpcId);
  if (vpc.error) {
    return (
      <ResourceErrorAlert
        error={vpc.error}
        resourceLabel="VPC"
        onRetry={() => void vpc.refetch()}
      />
    );
  }
  if (vpc.isPending) return <LoadingState text="Loading VPC" />;
  return (
    <SpaceBetween size="l">
      <VpcDetailsContainer vpc={vpc.data} />
      <VpcResourceMapContainer vpc={vpc.data} vpcHref={vpcPaths.vpc(vpcId)} />
    </SpaceBetween>
  );
}

const vpcIdsOf = (vpc: VpcSummary) => [vpc.vpcId];

export function VpcListPage() {
  const navigate = useNavigate();
  const allVpcs = useVpcList();
  const { query: vpcs, notice } = useVpcFilteredQuery(allVpcs, vpcIdsOf);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const inlineEdit = useInlineNameEdit<VpcRow>('vpcs', (vpc) => vpc.vpcId);
  const rows = useMemo(() => vpcs.data?.map(toRow), [vpcs.data]);
  const collection = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Filter VPCs by attribute or tag',
    empty: (
      <EmptyState
        title="No VPCs"
        description="You don't have any VPCs in this Region."
        action={<Button onClick={() => navigate(vpcPaths.createVpc())}>Create VPC</Button>}
      />
    ),
    trackBy: 'vpcId',
    pageSize,
  });
  // The collection keeps the row object from the time of selection; use the refetched one
  const selectedId = collection.collectionProps.selectedItems?.[0]?.vpcId;
  const selected = rows?.find((row) => row.vpcId === selectedId);
  const actions = useVpcActions({
    vpc: selected,
    creation: { hasDefaultVpc: allVpcs.data?.some((vpc) => vpc.isDefault) },
    onDeleted: () => collection.actions.setSelectedItems([]),
  });

  const splitPanel = useSplitPanel(
    selected
      ? { header: vpcTitle(selected), content: <VpcPanel vpcId={selected.vpcId} /> }
      : {
          header: 'Select a VPC above',
          content: <Box color="text-status-inactive">Select a VPC above to see its details.</Box>,
        },
  );

  const total = vpcs.data?.length ?? 0;

  return (
    <VpcListTabs activeTab="vpcs">
      <SpaceBetween size="m">
        {vpcs.error && vpcs.data && (
          <ResourceErrorAlert
            error={vpcs.error}
            resourceLabel="VPCs"
            onRetry={() => void vpcs.refetch()}
          />
        )}
        <Table
          {...collection.collectionProps}
          empty={
            vpcs.error && !vpcs.data ? (
              <ResourceErrorAlert
                error={vpcs.error}
                resourceLabel="VPCs"
                onRetry={() => void vpcs.refetch()}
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
          selectionType="single"
          variant="container"
          loading={vpcs.isPending}
          loadingText="Loading VPCs"
          columnDefinitions={COLUMNS}
          submitEdit={inlineEdit.submitEdit}
          ariaLabels={{
            ...inlineEdit.ariaLabels,
            selectionGroupLabel: 'VPC selection',
            itemSelectionLabel: (_selection, vpc) => `Select ${vpc.vpcId}`,
          }}
          header={
            <Header
              variant="h2"
              counter={vpcs.data ? `(${total})` : undefined}
              description={notice}
              info={<InfoLink topic="Your VPCs" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh VPCs"
                    loading={vpcs.isFetching && !vpcs.isPending}
                    onClick={() => void vpcs.refetch()}
                  />
                  <ButtonDropdown
                    items={actions.items}
                    expandableGroups
                    onItemClick={({ detail }) => actions.onItemClick(detail.id)}
                  >
                    Actions
                  </ButtonDropdown>
                  <Button variant="primary" onClick={() => navigate(vpcPaths.createVpc())}>
                    Create VPC
                  </Button>
                </SpaceBetween>
              }
            >
              Your VPCs
            </Header>
          }
          filter={<PropertyFilter {...collection.propertyFilterProps} />}
          pagination={<Pagination {...collection.paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="VPCs"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {actions.modal}
    </VpcListTabs>
  );
}
