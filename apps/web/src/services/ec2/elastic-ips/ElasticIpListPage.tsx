import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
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
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useReportError } from '../../../shell/notifications';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useSaveNameTag, validateNameTag } from '../security-groups/name-tag';
import { elasticIpPaths } from './elastic-ip-paths';
import { useElasticIps } from './elastic-ips-queries';
import type { ElasticIpSummary } from './elastic-ip-types';
import { DisassociateElasticIpModal, ReleaseElasticIpsModal } from './ElasticIpModals';
import { addressTypeLabel, ElasticIpSummaryContainer } from './ElasticIpSummaryContainer';
import { ReverseDnsRecord } from './ReverseDnsRecord';
import { dnsAndTransferItems } from './transfer-actions';
import { DisableTransfersModal, EnableTransfersModal } from './TransferModals';
import { UpdateReverseDnsModal } from './UpdateReverseDnsModal';

export function ElasticIpListPage() {
  const navigate = useNavigate();
  const reportError = useReportError();
  const addresses = useElasticIps();
  const saveName = useSaveNameTag('elastic-ips');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [releasingAddresses, setReleasingAddresses] = useState<readonly ElasticIpSummary[]>([]);
  const [disassociatingAddress, setDisassociatingAddress] = useState<ElasticIpSummary | null>(null);
  const [reverseDnsAddress, setReverseDnsAddress] = useState<ElasticIpSummary | null>(null);
  const [transfer, setTransfer] = useState<{
    action: 'enable' | 'disable';
    addresses: readonly ElasticIpSummary[];
  } | null>(null);
  const collection = useEc2Collection(addresses.data, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'publicIp',
        propertyLabel: 'Allocated IPv4 address',
        groupValuesLabel: 'Allocated IPv4 address values',
        operators: [':', '='],
      },
      {
        key: 'allocationId',
        propertyLabel: 'Allocation ID',
        groupValuesLabel: 'Allocation ID values',
        operators: [':', '='],
      },
      {
        key: 'instanceId',
        propertyLabel: 'Associated instance ID',
        groupValuesLabel: 'Associated instance ID values',
        operators: ['=', '!='],
      },
      {
        key: 'privateIpAddress',
        propertyLabel: 'Private IP address',
        groupValuesLabel: 'Private IP address values',
        operators: [':', '='],
      },
      {
        key: 'associationId',
        propertyLabel: 'Association ID',
        groupValuesLabel: 'Association ID values',
        operators: [':', '='],
      },
      {
        key: 'networkBorderGroup',
        propertyLabel: 'Network border group',
        groupValuesLabel: 'Network border group values',
        operators: ['=', '!='],
      },
      {
        key: 'reverseDnsRecord',
        propertyLabel: 'Reverse DNS record',
        groupValuesLabel: 'Reverse DNS record values',
        operators: [':', '='],
      },
    ],
    filteringPlaceholder: 'Find elastic IP addresses by attribute or tag',
    empty: (
      <EmptyState
        title="No Elastic IP addresses found in this Region"
        description="Allocate an Elastic IP address to get a static public IPv4 address."
        action={
          <Button onClick={() => navigate(ec2Paths.allocateElasticIp)}>
            Allocate Elastic IP address
          </Button>
        }
      />
    ),
    trackBy: 'allocationId',
    pageSize,
  });
  const selectedItems = collection.collectionProps.selectedItems;
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const total = addresses.data?.length ?? 0;

  const splitPanel = useSplitPanel(
    selected
      ? { header: selected.publicIp, content: <ElasticIpSummaryContainer address={selected} /> }
      : {
          header:
            selectedItems.length > 1
              ? `${selectedItems.length} Elastic IP addresses selected`
              : 'Select an elastic IP address',
          content: (
            <Box color="text-status-inactive">
              Select one Elastic IP address above to see its details.
            </Box>
          ),
        },
  );

  function onAction(id: string): void {
    if (id === 'view' && selected) navigate(ec2Paths.elasticIp(selected.allocationId));
    if (id === 'associate' && selected) navigate(elasticIpPaths.associate(selected.allocationId));
    if (id === 'release') setReleasingAddresses(selectedItems);
    if (id === 'disassociate' && selected) setDisassociatingAddress(selected);
    if (id === 'reverse-dns' && selected) setReverseDnsAddress(selected);
    if (id === 'enable-transfers') setTransfer({ action: 'enable', addresses: selectedItems });
    if (id === 'disable-transfers') setTransfer({ action: 'disable', addresses: selectedItems });
  }

  const columns: TableProps.ColumnDefinition<ElasticIpSummary>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (address) => formatValue(address.name),
      sortingField: 'name',
      editConfig: {
        ariaLabel: 'Name',
        editIconAriaLabel: 'editable',
        errorIconAriaLabel: 'Name error',
        validation: (_address, value) => validateNameTag(String(value ?? '')),
        editingCell: (address, { currentValue, setValue }) => (
          <Input
            autoFocus
            ariaLabel="Name"
            value={String(currentValue ?? address.name ?? '')}
            onChange={({ detail }) => setValue(detail.value)}
          />
        ),
      },
    },
    {
      id: 'publicIp',
      header: 'Allocated IPv4 address',
      cell: (address) => (
        <RouterLink href={ec2Paths.elasticIp(address.allocationId)}>{address.publicIp}</RouterLink>
      ),
      sortingField: 'publicIp',
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: addressTypeLabel },
    {
      id: 'allocationId',
      header: 'Allocation ID',
      cell: (address) => address.allocationId,
      sortingField: 'allocationId',
    },
    {
      id: 'reverseDns',
      header: 'Reverse DNS record',
      cell: (address) => <ReverseDnsRecord address={address} />,
      sortingField: 'reverseDnsRecord',
    },
    {
      id: 'instanceId',
      header: 'Associated instance ID',
      cell: (address) =>
        address.instanceId ? (
          <RouterLink href={ec2Paths.instance(address.instanceId)}>{address.instanceId}</RouterLink>
        ) : (
          MISSING_VALUE
        ),
    },
    {
      id: 'privateIp',
      header: 'Private IP address',
      cell: (address) => formatValue(address.privateIpAddress),
    },
    {
      id: 'associationId',
      header: 'Association ID',
      cell: (address) => formatValue(address.associationId),
    },
    {
      id: 'ownerId',
      header: 'Network interface owner account ID',
      cell: (address) => formatValue(address.networkInterfaceOwnerId),
    },
    {
      id: 'borderGroup',
      header: 'Network border group',
      cell: (address) => formatValue(address.networkBorderGroup),
    },
    {
      id: 'transferStatus',
      header: 'Transfer status',
      cell: (address) => <Ec2StateIndicator state={address.transfer?.status} />,
    },
  ];

  return (
    <>
      {addresses.error && (
        <ResourceErrorAlert
          error={addresses.error}
          resourceLabel="Elastic IP addresses"
          onRetry={() => void addresses.refetch()}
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
        loading={addresses.isPending}
        loadingText="Loading Elastic IP addresses"
        columnDefinitions={columns}
        submitEdit={async (address, _column, value) => {
          try {
            await saveName.mutateAsync({
              resourceId: address.allocationId,
              tags: address.tags,
              name: String(value ?? ''),
            });
          } catch (error) {
            if (error instanceof ApiError) reportError(error, 'Failed to save the name');
            throw error;
          }
        }}
        ariaLabels={{
          selectionGroupLabel: 'Elastic IP address selection',
          allItemsSelectionLabel: () => 'Select all Elastic IP addresses',
          itemSelectionLabel: (_selection, address) => `Select ${address.publicIp}`,
          activateEditLabel: (_column, address) => `Edit Name of ${address.publicIp}`,
          cancelEditLabel: () => 'Cancel editing Name',
          submitEditLabel: () => 'Save Name',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={total > 0 ? `(${total})` : undefined}
            info={<InfoLink topic="Elastic IP addresses" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh Elastic IP addresses"
                  loading={addresses.isFetching && !addresses.isPending}
                  onClick={() => void addresses.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'view', text: 'View details', disabled: !selected },
                    {
                      id: 'release',
                      text: 'Release Elastic IP addresses',
                      disabled: selectedItems.length === 0,
                    },
                    { id: 'associate', text: 'Associate Elastic IP address', disabled: !selected },
                    {
                      id: 'disassociate',
                      text: 'Disassociate Elastic IP address',
                      disabled: !selected?.associationId,
                    },
                    ...dnsAndTransferItems(selectedItems),
                  ]}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(ec2Paths.allocateElasticIp)}>
                  Allocate Elastic IP address
                </Button>
              </SpaceBetween>
            }
          >
            Elastic IP addresses
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="Elastic IP addresses"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {disassociatingAddress && (
        <DisassociateElasticIpModal
          address={disassociatingAddress}
          onDismiss={() => setDisassociatingAddress(null)}
        />
      )}
      {reverseDnsAddress && (
        <UpdateReverseDnsModal
          address={reverseDnsAddress}
          onDismiss={() => setReverseDnsAddress(null)}
        />
      )}
      {transfer?.action === 'enable' && (
        <EnableTransfersModal addresses={transfer.addresses} onDismiss={() => setTransfer(null)} />
      )}
      {transfer?.action === 'disable' && (
        <DisableTransfersModal addresses={transfer.addresses} onDismiss={() => setTransfer(null)} />
      )}
      {releasingAddresses.length > 0 && (
        <ReleaseElasticIpsModal
          addresses={releasingAddresses}
          onDismiss={() => setReleasingAddresses([])}
          onReleased={(allocationIds) =>
            collection.actions.setSelectedItems(
              selectedItems.filter((address) => !allocationIds.includes(address.allocationId)),
            )
          }
        />
      )}
    </>
  );
}
