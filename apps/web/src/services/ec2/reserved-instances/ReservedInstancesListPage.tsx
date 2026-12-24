import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatListDate, formatStateLabel, formatValue } from '../ec2-format';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { PurchaseReservedInstancesModal } from './PurchaseReservedInstancesModal';
import { ReservedInstancesDetails } from './ReservedInstancesDetails';
import { useReservedInstances } from './reserved-instances-queries';
import { formatPrice, termLabel } from './reserved-instances-rules';
import type { ReservedInstances } from './reserved-instances-types';
import { useReservedInstancesActions } from './use-reserved-instances-actions';

const TEXT_OPERATORS = [':', '!:', '=', '!='] as const;
const CHOICE_OPERATORS = ['=', '!='] as const;

const FILTERS: { key: keyof ReservedInstances; label: string; isChoice?: boolean }[] = [
  { key: 'reservedInstancesId', label: 'ID' },
  { key: 'name', label: 'Name' },
  { key: 'instanceType', label: 'Instance type' },
  { key: 'scope', label: 'Scope', isChoice: true },
  { key: 'availabilityZone', label: 'Availability Zone', isChoice: true },
  { key: 'offeringType', label: 'Payment option', isChoice: true },
  { key: 'offeringClass', label: 'Offering class', isChoice: true },
  { key: 'platform', label: 'Platform' },
  { key: 'state', label: 'State', isChoice: true },
];

const COLUMNS: TableProps.ColumnDefinition<ReservedInstances>[] = [
  { id: 'name', header: 'Name', cell: (item) => formatValue(item.name), sortingField: 'name' },
  {
    id: 'id',
    header: 'ID',
    cell: (item) => item.reservedInstancesId,
    sortingField: 'reservedInstancesId',
    isRowHeader: true,
  },
  {
    id: 'instanceType',
    header: 'Instance type',
    cell: (item) => formatValue(item.instanceType),
    sortingField: 'instanceType',
  },
  {
    id: 'scope',
    header: 'Scope',
    cell: (item) => formatValue(item.scope),
    sortingField: 'scope',
  },
  {
    id: 'zone',
    header: 'Availability Zone',
    cell: (item) => formatValue(item.availabilityZone),
    sortingField: 'availabilityZone',
  },
  {
    id: 'count',
    header: 'Instance count',
    cell: (item) => item.instanceCount,
    sortingField: 'instanceCount',
  },
  {
    id: 'start',
    header: 'Start',
    cell: (item) => formatListDate(item.start),
    sortingField: 'start',
  },
  {
    id: 'expires',
    header: 'Expires',
    cell: (item) => formatListDate(item.end),
    sortingField: 'end',
  },
  {
    id: 'term',
    header: 'Term',
    cell: (item) => termLabel(item.termSeconds),
    sortingField: 'termSeconds',
  },
  {
    id: 'payment',
    header: 'Payment option',
    cell: (item) => formatValue(item.offeringType),
    sortingField: 'offeringType',
  },
  {
    id: 'class',
    header: 'Offering class',
    cell: (item) => formatStateLabel(item.offeringClass),
    sortingField: 'offeringClass',
  },
  {
    id: 'hourly',
    header: 'Hourly charges',
    cell: (item) => formatPrice(item.hourlyPrice, item.currencyCode),
    sortingField: 'hourlyPrice',
  },
  {
    id: 'platform',
    header: 'Platform',
    cell: (item) => formatValue(item.platform),
    sortingField: 'platform',
  },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <Ec2StateIndicator state={item.state} />,
    sortingField: 'state',
  },
];

export function ReservedInstancesListPage() {
  const reservedInstances = useReservedInstances();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const collection = useEc2Collection(reservedInstances.data, {
    filteringProperties: FILTERS.map(({ key, label, isChoice }) => ({
      key,
      propertyLabel: label,
      groupValuesLabel: `${label} values`,
      operators: isChoice ? CHOICE_OPERATORS : TEXT_OPERATORS,
    })),
    filteringPlaceholder: 'Filter by attributes or search by keyword',
    empty: (
      <EmptyState
        title="You currently have no Reserved Instances in this region."
        description="To buy a Reserved Instance, click the Purchase Reserved Instances button."
        action={<Button onClick={() => setIsPurchasing(true)}>Purchase Reserved Instances</Button>}
      />
    ),
    trackBy: 'reservedInstancesId',
    pageSize,
    // Retired and deleted purchases stay listed, so the latest go first
    defaultSorting: { sortingColumn: { sortingField: 'start' }, isDescending: true },
  });
  const selectedItems = collection.collectionProps.selectedItems;
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const actions = useReservedInstancesActions(selectedItems);
  const total = reservedInstances.data?.length ?? 0;

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: `Reserved Instances: ${selected.reservedInstancesId}`,
          content: (
            <ReservedInstancesDetails key={selected.reservedInstancesId} reserved={selected} />
          ),
        }
      : {
          header: `${selectedItems.length} Reserved Instances selected`,
          content: (
            <Box color="text-status-inactive">
              {selectedItems.length === 0
                ? 'Select a Reserved Instance above'
                : 'Select one Reserved Instance above to see its details'}
            </Box>
          ),
        },
  );

  return (
    <>
      {reservedInstances.error && (
        <ResourceErrorAlert
          error={reservedInstances.error}
          resourceLabel="Reserved Instances"
          onRetry={() => void reservedInstances.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        columnDefinitions={COLUMNS}
        selectionType="multi"
        variant="full-page"
        loading={reservedInstances.isPending}
        loadingText="Loading Reserved Instances"
        ariaLabels={{
          selectionGroupLabel: 'Reserved Instances selection',
          allItemsSelectionLabel: () => 'Select all Reserved Instances',
          itemSelectionLabel: (_selection, item) => `Select ${item.reservedInstancesId}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={total > 0 ? `(${total})` : undefined}
            info={<InfoLink topic="Reserved Instances" />}
            description={NO_BILLING_TEXT}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh Reserved Instances"
                  loading={reservedInstances.isFetching && !reservedInstances.isPending}
                  onClick={() => void reservedInstances.refetch()}
                />
                <ButtonDropdown
                  items={actions.items}
                  onItemClick={({ detail }) => actions.open(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setIsPurchasing(true)}>
                  Purchase Reserved Instances
                </Button>
              </SpaceBetween>
            }
          >
            Reserved Instances
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="Reserved Instances"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {actions.modal}
      {isPurchasing && <PurchaseReservedInstancesModal onDismiss={() => setIsPurchasing(false)} />}
    </>
  );
}
