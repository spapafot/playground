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
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useSplitPanel } from '../../../shell/split-panel';
import { VpcLink } from '../../vpc/components/network-links';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { ColumnPreferences, useListPreferences } from '../load-balancers/ColumnPreferences';
import type { TargetGroupSummary } from './target-group-types';
import { TargetGroupTabs } from './TargetGroupTabs';
import { useTargetGroupActions } from './TargetGroupModals';
import { useTargetGroups } from './target-groups-queries';

const REGION = 'us-east-1';

const COLUMNS: TableProps.ColumnDefinition<TargetGroupSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => <RouterLink href={ec2Paths.targetGroup(item.name)}>{item.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'arn', header: 'ARN', cell: (item) => <CopyableValue label="ARN" value={item.arn} /> },
  { id: 'port', header: 'Port', cell: (item) => formatValue(item.port), sortingField: 'port' },
  {
    id: 'protocol',
    header: 'Protocol',
    cell: (item) => formatValue(item.protocol),
    sortingField: 'protocol',
  },
  {
    id: 'targetType',
    header: 'Target type',
    cell: (item) => formatValue(item.targetType),
    sortingField: 'targetType',
  },
  {
    id: 'loadBalancer',
    header: 'Load balancer',
    cell: (item) =>
      item.loadBalancers.length === 0
        ? 'None associated'
        : item.loadBalancers.map((loadBalancer, index) => (
            <span key={loadBalancer.arn}>
              {index > 0 && ', '}
              <RouterLink href={ec2Paths.loadBalancer(loadBalancer.name)}>
                {loadBalancer.name}
              </RouterLink>
            </span>
          )),
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (item) => <VpcLink vpcId={item.vpcId} />,
    sortingField: 'vpcId',
  },
];

function useTargetGroupSplitPanel(selected: readonly TargetGroupSummary[]) {
  const single = selected.length === 1 ? selected[0] : undefined;
  return useSplitPanel({
    header: single ? single.name : `${selected.length} target groups selected`,
    ariaLabel: 'Target group details',
    content: single ? (
      <TargetGroupTabs key={single.name} targetGroup={single} inSplitPanel />
    ) : (
      <Box color="text-status-inactive">Select a target group above to see its details.</Box>
    ),
  });
}

export function TargetGroupListPage() {
  const targetGroups = useTargetGroups();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useListPreferences(COLUMNS);
  const collection = useEc2Collection(targetGroups.data, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'protocol',
        propertyLabel: 'Protocol',
        groupValuesLabel: 'Protocol values',
        operators: ['=', '!='],
      },
      {
        key: 'targetType',
        propertyLabel: 'Target type',
        groupValuesLabel: 'Target type values',
        operators: ['=', '!='],
      },
      {
        key: 'vpcId',
        propertyLabel: 'VPC ID',
        groupValuesLabel: 'VPC ID values',
        operators: ['=', '!='],
      },
    ],
    filteringPlaceholder: 'Filter target groups',
    empty: (
      <EmptyState
        title="No target groups"
        description={`You don’t have any target groups in ${REGION}`}
        action={
          <Button onClick={() => navigate(ec2Paths.createTargetGroup)}>Create target group</Button>
        }
      />
    ),
    trackBy: 'name',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'name' } },
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const single = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const actions = useTargetGroupActions(single, {
    onDeleted: () => collection.actions.setSelectedItems([]),
  });
  const splitPanel = useTargetGroupSplitPanel(selectedItems);
  const total = targetGroups.data?.length;
  const counter =
    total === undefined
      ? undefined
      : selectedItems.length > 0
        ? `(${selectedItems.length}/${total})`
        : `(${total})`;

  return (
    <>
      <SpaceBetween size="m">
        {targetGroups.error && (
          <ResourceErrorAlert
            error={targetGroups.error}
            resourceLabel="target groups"
            onRetry={() => void targetGroups.refetch()}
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
          loading={targetGroups.isPending && !targetGroups.error}
          loadingText="Loading target groups"
          columnDefinitions={COLUMNS}
          columnDisplay={preferences.contentDisplay}
          ariaLabels={{
            tableLabel: 'Target groups',
            selectionGroupLabel: 'Target groups selected',
            allItemsSelectionLabel: () => 'Select all target groups',
            itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={counter}
              info={<InfoLink topic="Target groups" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Target groups"
                    loading={targetGroups.isFetching && !targetGroups.isPending}
                    onClick={() => void targetGroups.refetch()}
                  />
                  {actions.actionsMenu}
                  <Button variant="primary" onClick={() => navigate(ec2Paths.createTargetGroup)}>
                    Create target group
                  </Button>
                </SpaceBetween>
              }
            >
              Target groups
            </Header>
          }
          filter={
            <PropertyFilter
              {...collection.propertyFilterProps}
              filteringAriaLabel="Filter target groups by property or value"
            />
          }
          pagination={<Pagination {...collection.paginationProps} />}
          preferences={
            <ColumnPreferences
              columns={COLUMNS}
              resourceLabel="target groups"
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
