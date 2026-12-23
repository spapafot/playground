import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CollectionPreferences, {
  type CollectionPreferencesProps,
} from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { useReportError } from '../../../shell/notifications';
import { useSplitPanel } from '../../../shell/split-panel';
import { SubnetLink, VpcLink } from '../../vpc/components/network-links';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useSaveNameTag, validateNameTag } from '../security-groups/name-tag';
import { NetworkInterfaceActions } from './NetworkInterfaceActions';
import { NetworkInterfaceDetailsContainer } from './NetworkInterfaceDetailsContainer';
import { useNetworkInterfaces } from './network-interfaces-queries';
import type { NetworkInterfaceSummary } from './network-interface-types';

const PAGE_SIZE_OPTIONS = [10, 25, 50];

/** Flattened values, so the property filter can match the nested fields. */
interface NetworkInterfaceRow extends NetworkInterfaceSummary {
  instanceId: string;
  groupNames: string;
  groupIds: string;
}

function toRow(networkInterface: NetworkInterfaceSummary): NetworkInterfaceRow {
  return {
    ...networkInterface,
    instanceId: networkInterface.attachment?.instanceId ?? '',
    groupNames: networkInterface.groups.map((group) => group.groupName).join(', '),
    groupIds: networkInterface.groups.map((group) => group.groupId).join(', '),
  };
}

/** "-" for an interface that is not attached: the setting belongs to the attachment. */
function enabledLabel(isEnabled: boolean | undefined): string {
  if (isEnabled === undefined) return MISSING_VALUE;
  return isEnabled ? 'Enabled' : 'Disabled';
}

function listOrMissing(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}

const COLUMNS: TableProps.ColumnDefinition<NetworkInterfaceRow>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (row) => formatValue(row.name),
    sortingField: 'name',
    editConfig: {
      ariaLabel: 'Name',
      editIconAriaLabel: 'editable',
      errorIconAriaLabel: 'Name error',
      validation: (_row, value) => validateNameTag(String(value ?? '')),
      editingCell: (row, { currentValue, setValue }) => (
        <Input
          autoFocus
          ariaLabel="Name"
          value={String(currentValue ?? row.name ?? '')}
          onChange={({ detail }) => setValue(detail.value)}
        />
      ),
    },
  },
  {
    id: 'networkInterfaceId',
    header: 'Network interface ID',
    cell: (row) => (
      <RouterLink href={ec2Paths.networkInterface(row.networkInterfaceId)}>
        {row.networkInterfaceId}
      </RouterLink>
    ),
    sortingField: 'networkInterfaceId',
    isRowHeader: true,
  },
  {
    id: 'subnetId',
    header: 'Subnet ID',
    cell: (row) => <SubnetLink subnetId={row.subnetId} />,
    sortingField: 'subnetId',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (row) => <VpcLink vpcId={row.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'availabilityZone',
    header: 'Availability Zone',
    cell: (row) => formatValue(row.availabilityZone),
    sortingField: 'availabilityZone',
  },
  { id: 'groupNames', header: 'Security group names', cell: (row) => formatValue(row.groupNames) },
  { id: 'groupIds', header: 'Security group IDs', cell: (row) => formatValue(row.groupIds) },
  { id: 'interfaceType', header: 'Interface Type', cell: (row) => formatValue(row.interfaceType) },
  { id: 'description', header: 'Description', cell: (row) => formatValue(row.description) },
  {
    id: 'instanceId',
    header: 'Instance ID',
    cell: (row) =>
      row.instanceId ? (
        <RouterLink href={ec2Paths.instance(row.instanceId)}>{row.instanceId}</RouterLink>
      ) : (
        MISSING_VALUE
      ),
    sortingField: 'instanceId',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => (row.status ? <Ec2StateIndicator state={row.status} /> : MISSING_VALUE),
    sortingField: 'status',
  },
  { id: 'publicIp', header: 'Public IPv4 address', cell: (row) => formatValue(row.publicIp) },
  {
    id: 'privateIp',
    header: 'Primary private IPv4 address',
    cell: (row) => formatValue(row.privateIpAddress),
    sortingField: 'privateIpAddress',
  },
  {
    id: 'secondaryPrivateIps',
    header: 'Secondary private IPv4 addresses',
    cell: (row) => listOrMissing(row.secondaryPrivateIpAddresses),
  },
  {
    id: 'ipv6Addresses',
    header: 'IPv6 addresses',
    cell: (row) => listOrMissing(row.ipv6Addresses),
  },
  { id: 'ipv4Prefixes', header: 'IPv4 prefix', cell: (row) => listOrMissing(row.ipv4Prefixes) },
  { id: 'ipv6Prefixes', header: 'IPv6 prefix', cell: (row) => listOrMissing(row.ipv6Prefixes) },
  {
    id: 'enaExpress',
    header: 'ENA Express',
    cell: (row) => enabledLabel(row.attachment?.enaExpress),
  },
  {
    id: 'enaExpressUdp',
    header: 'ENA Express UDP',
    cell: (row) => enabledLabel(row.attachment?.enaExpressUdp),
  },
  {
    id: 'enaQueues',
    header: 'ENA queues',
    cell: (row) => (row.attachment ? (row.attachment.enaQueueCount ?? 'Default') : MISSING_VALUE),
  },
  { id: 'ownerId', header: 'Owner ID', cell: (row) => formatValue(row.ownerId) },
  { id: 'managed', header: 'Managed', cell: (row) => String(row.requesterManaged) },
];

/** The console shows its first columns; the rest are in Preferences. */
const HIDDEN_BY_DEFAULT = new Set([
  'secondaryPrivateIps',
  'ipv6Addresses',
  'ipv4Prefixes',
  'ipv6Prefixes',
  'enaExpress',
  'enaExpressUdp',
  'enaQueues',
  'ownerId',
  'managed',
]);

const DEFAULT_PREFERENCES: CollectionPreferencesProps.Preferences = {
  pageSize: DEFAULT_PAGE_SIZE,
  contentDisplay: COLUMNS.map((column) => ({
    id: column.id ?? '',
    visible: !HIDDEN_BY_DEFAULT.has(column.id ?? ''),
  })),
};

export function NetworkInterfaceListPage() {
  const navigate = useNavigate();
  const networkInterfaces = useNetworkInterfaces();
  const reportError = useReportError();
  const saveName = useSaveNameTag('network-interfaces');
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const rows = networkInterfaces.data?.map(toRow);
  const collection = useEc2Collection(rows, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'networkInterfaceId',
        propertyLabel: 'Network interface ID',
        groupValuesLabel: 'Network interface ID values',
        operators: [':', '='],
      },
      {
        key: 'subnetId',
        propertyLabel: 'Subnet ID',
        groupValuesLabel: 'Subnet ID values',
        operators: ['=', '!='],
      },
      {
        key: 'vpcId',
        propertyLabel: 'VPC ID',
        groupValuesLabel: 'VPC ID values',
        operators: ['=', '!='],
      },
      {
        key: 'availabilityZone',
        propertyLabel: 'Availability Zone',
        groupValuesLabel: 'Availability Zone values',
        operators: ['=', '!='],
      },
      {
        key: 'groupNames',
        propertyLabel: 'Security group names',
        groupValuesLabel: 'Security group names values',
        operators: [':', '!:'],
      },
      {
        key: 'instanceId',
        propertyLabel: 'Instance ID',
        groupValuesLabel: 'Instance ID values',
        operators: ['=', '!='],
      },
      {
        key: 'status',
        propertyLabel: 'Status',
        groupValuesLabel: 'Status values',
        operators: ['=', '!='],
      },
      {
        key: 'privateIpAddress',
        propertyLabel: 'Primary private IPv4 address',
        groupValuesLabel: 'Primary private IPv4 address values',
        operators: [':', '='],
      },
    ],
    filteringPlaceholder: 'Search',
    empty: (
      <EmptyState
        title="No network interfaces"
        description="You do not have any network interfaces in this region"
        action={
          <Button onClick={() => navigate(ec2Paths.createNetworkInterface)}>
            Create network interface
          </Button>
        }
      />
    ),
    trackBy: 'networkInterfaceId',
    pageSize: preferences.pageSize,
  });
  const selectedRows = collection.collectionProps.selectedItems;
  const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const total = rows?.length ?? 0;

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.networkInterfaceId,
          content: <NetworkInterfaceDetailsContainer networkInterface={selected} />,
        }
      : {
          header:
            selectedRows.length > 1
              ? `${selectedRows.length} network interfaces selected`
              : 'Select a network interface',
          content: (
            <Box color="text-status-inactive">
              Select one network interface above to see its details.
            </Box>
          ),
        },
  );

  return (
    <>
      {networkInterfaces.error && (
        <ResourceErrorAlert
          error={networkInterfaces.error}
          resourceLabel="network interfaces"
          onRetry={() => void networkInterfaces.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        selectionType="multi"
        variant="full-page"
        loading={networkInterfaces.isPending}
        loadingText="Loading network interfaces"
        columnDefinitions={COLUMNS}
        columnDisplay={preferences.contentDisplay}
        submitEdit={async (row, _column, value) => {
          try {
            await saveName.mutateAsync({
              resourceId: row.networkInterfaceId,
              tags: row.tags,
              name: String(value ?? ''),
            });
          } catch (error) {
            if (error instanceof ApiError) reportError(error, 'Failed to save the name');
            throw error;
          }
        }}
        ariaLabels={{
          selectionGroupLabel: 'Network interface selection',
          allItemsSelectionLabel: () => 'Select all network interfaces',
          itemSelectionLabel: (_selection, row) => `Select ${row.networkInterfaceId}`,
          activateEditLabel: (_column, row) => `Edit Name of ${row.networkInterfaceId}`,
          cancelEditLabel: () => 'Cancel editing Name',
          submitEditLabel: () => 'Save Name',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={total > 0 ? `(${total})` : undefined}
            info={<InfoLink topic="Network interfaces" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh network interfaces"
                  loading={networkInterfaces.isFetching && !networkInterfaces.isPending}
                  onClick={() => void networkInterfaces.refetch()}
                />
                <NetworkInterfaceActions
                  selected={selectedRows}
                  onDeleted={(networkInterfaceIds) =>
                    collection.actions.setSelectedItems(
                      selectedRows.filter(
                        (item) => !networkInterfaceIds.includes(item.networkInterfaceId),
                      ),
                    )
                  }
                />
                <Button variant="primary" onClick={() => navigate(ec2Paths.createNetworkInterface)}>
                  Create network interface
                </Button>
              </SpaceBetween>
            }
          >
            Network interfaces
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <CollectionPreferences
            title="Preferences"
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            preferences={preferences}
            pageSizePreference={{
              title: 'Page size',
              options: PAGE_SIZE_OPTIONS.map((value) => ({
                value,
                label: `${value} network interfaces`,
              })),
            }}
            contentDisplayPreference={{
              title: 'Column preferences',
              description: 'Customize the columns visibility and order.',
              options: COLUMNS.map((column) => ({
                id: column.id ?? '',
                label: String(column.header),
                alwaysVisible: column.id === 'networkInterfaceId',
              })),
            }}
            onConfirm={({ detail }) => setPreferences(detail)}
          />
        }
      />
    </>
  );
}
