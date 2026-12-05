import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useSplitPanel } from '../../../shell/split-panel';
import { VpcLink } from '../../vpc/components/network-links';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatListDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { ClassicLoadBalancerTabs } from './ClassicTabs';
import { ColumnPreferences, useListPreferences } from './ColumnPreferences';
import { LoadBalancerStateIndicator } from './load-balancer-format';
import type { LoadBalancerSummary } from './load-balancer-types';
import { useClassicLoadBalancer, useLoadBalancers } from './load-balancers-queries';
import { LoadBalancerTabs } from './LoadBalancerTabs';
import { useLoadBalancerActions } from './use-load-balancer-actions';

const REGION = 'us-east-1';

export function loadBalancerHref(loadBalancer: Pick<LoadBalancerSummary, 'name' | 'type'>) {
  return ec2Paths.loadBalancer(loadBalancer.name, { classic: loadBalancer.type === 'classic' });
}

const COLUMNS: TableProps.ColumnDefinition<LoadBalancerSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => <RouterLink href={loadBalancerHref(item)}>{item.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <LoadBalancerStateIndicator state={item.state} />,
    sortingField: 'state',
  },
  { id: 'type', header: 'Type', cell: (item) => item.type, sortingField: 'type' },
  {
    id: 'scheme',
    header: 'Scheme',
    cell: (item) => formatValue(item.scheme),
    sortingField: 'scheme',
  },
  {
    id: 'ipAddressType',
    header: 'IP address type',
    cell: (item) => formatValue(item.ipAddressType),
    sortingField: 'ipAddressType',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (item) => <VpcLink vpcId={item.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'availabilityZones',
    header: 'Availability Zones',
    cell: (item) => {
      const count = item.availabilityZones.length;
      return count === 1 ? '1 Availability Zone' : `${count} Availability Zones`;
    },
  },
  {
    id: 'securityGroups',
    header: 'Security groups',
    cell: (item) =>
      item.securityGroups.length > 0 ? item.securityGroups.join(', ') : MISSING_VALUE,
  },
  {
    // Plain text, never a link: the Application and Classic DNS name is emulator-internal
    id: 'dnsName',
    header: 'DNS name',
    cell: (item) =>
      item.dnsName ? <CopyableValue label="DNS name" value={item.dnsName} /> : MISSING_VALUE,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: (item) => (item.arn ? <CopyableValue label="ARN" value={item.arn} /> : MISSING_VALUE),
  },
  {
    id: 'createdTime',
    header: 'Date created',
    cell: (item) => (item.createdTime ? formatListDate(item.createdTime) : MISSING_VALUE),
    sortingField: 'createdTime',
  },
];

function SelectedClassic({ name }: { name: string }) {
  const classic = useClassicLoadBalancer(name);
  if (classic.data) return <ClassicLoadBalancerTabs loadBalancer={classic.data} inSplitPanel />;
  if (classic.error) {
    return (
      <Alert type="error" header="Failed to load the load balancer">
        {classic.error.message}
      </Alert>
    );
  }
  return <LoadingState text="Loading load balancer" />;
}

function useLoadBalancerSplitPanel(selected: readonly LoadBalancerSummary[]) {
  const single = selected.length === 1 ? selected[0] : undefined;
  return useSplitPanel({
    header: single ? single.name : `${selected.length} load balancers selected`,
    ariaLabel: 'Load balancer details',
    content: single ? (
      single.type === 'classic' ? (
        <SelectedClassic key={single.name} name={single.name} />
      ) : (
        <LoadBalancerTabs key={single.name} loadBalancer={single} inSplitPanel />
      )
    ) : (
      <Box color="text-status-inactive">Select a load balancer above to see its details.</Box>
    ),
  });
}

export function LoadBalancerListPage() {
  const loadBalancers = useLoadBalancers();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useListPreferences(COLUMNS);
  const collection = useEc2Collection(loadBalancers.data, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'state',
        propertyLabel: 'State',
        groupValuesLabel: 'State values',
        operators: ['=', '!='],
      },
      {
        key: 'type',
        propertyLabel: 'Type',
        groupValuesLabel: 'Type values',
        operators: ['=', '!='],
      },
      {
        key: 'scheme',
        propertyLabel: 'Scheme',
        groupValuesLabel: 'Scheme values',
        operators: ['=', '!='],
      },
      {
        key: 'vpcId',
        propertyLabel: 'VPC ID',
        groupValuesLabel: 'VPC ID values',
        operators: ['=', '!='],
      },
      {
        key: 'dnsName',
        propertyLabel: 'DNS name',
        groupValuesLabel: 'DNS name values',
        operators: [':', '='],
      },
    ],
    filteringPlaceholder: 'Filter load balancers',
    empty: (
      <EmptyState
        title="No load balancers"
        description={`You don’t have any load balancers in ${REGION}`}
        action={
          <Button onClick={() => navigate(ec2Paths.createLoadBalancer)}>
            Create load balancer
          </Button>
        }
      />
    ),
    trackBy: 'name',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'name' } },
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const single = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const actions = useLoadBalancerActions(single, {
    onDeleted: () => collection.actions.setSelectedItems([]),
  });
  const splitPanel = useLoadBalancerSplitPanel(selectedItems);
  const total = loadBalancers.data?.length;
  const counter =
    total === undefined
      ? undefined
      : selectedItems.length > 0
        ? `(${selectedItems.length}/${total})`
        : `(${total})`;

  return (
    <>
      <SpaceBetween size="m">
        {loadBalancers.error && (
          <ResourceErrorAlert
            error={loadBalancers.error}
            resourceLabel="load balancers"
            onRetry={() => void loadBalancers.refetch()}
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
          stickyHeader
          resizableColumns
          loading={loadBalancers.isPending && !loadBalancers.error}
          loadingText="Loading load balancers"
          columnDefinitions={COLUMNS}
          columnDisplay={preferences.contentDisplay}
          ariaLabels={{
            tableLabel: 'Load balancers',
            selectionGroupLabel: 'Load balancers selected',
            allItemsSelectionLabel: () => 'Select all load balancers',
            itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={counter}
              description="Elastic Load Balancing scales your load balancer capacity automatically in response to changes in incoming traffic."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Load balancers"
                    loading={loadBalancers.isFetching && !loadBalancers.isPending}
                    onClick={() => void loadBalancers.refetch()}
                  />
                  {actions.actionsMenu}
                  <Button variant="primary" onClick={() => navigate(ec2Paths.createLoadBalancer)}>
                    Create load balancer
                  </Button>
                </SpaceBetween>
              }
            >
              Load balancers
            </Header>
          }
          filter={
            <PropertyFilter
              {...collection.propertyFilterProps}
              filteringAriaLabel="Filter load balancers by property or value"
            />
          }
          pagination={<Pagination {...collection.paginationProps} />}
          preferences={
            <ColumnPreferences
              columns={COLUMNS}
              resourceLabel="load balancers"
              preferences={preferences}
              onChange={setPreferences}
            />
          }
        />
      </SpaceBetween>
      {actions.modal}
    </>
  );
}
