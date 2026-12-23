import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { formatValue } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import {
  TAG_FILTER_PROPERTY,
  useTagFilterRows,
  type WithTagValues,
} from '../components/tag-filter';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { vpcPaths } from '../vpc-paths';
import { currentSelection } from '../components/current-selection';
import { useInternetGatewayActions } from './InternetGatewayActions';
import { InternetGatewayDetailsContainer } from './InternetGatewayDetailsContainer';
import type { InternetGatewaySummary } from './internet-gateways-api';
import { useInternetGateways } from './internet-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<WithTagValues<InternetGatewaySummary>>[] = [
  editableNameColumn(),
  {
    id: 'internetGatewayId',
    header: 'Internet gateway ID',
    cell: (gateway) => (
      <RouterLink href={vpcPaths.internetGateway(gateway.internetGatewayId)}>
        {gateway.internetGatewayId}
      </RouterLink>
    ),
    sortingField: 'internetGatewayId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (gateway) => <Ec2StateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (gateway) => <VpcLink vpcId={gateway.vpcId} />,
    sortingField: 'vpcId',
  },
  { id: 'owner', header: 'Owner', cell: (gateway) => formatValue(gateway.ownerId) },
];

const vpcIdsOf = (gateway: InternetGatewaySummary) => [gateway.vpcId];

export function InternetGatewayListPage() {
  const navigate = useNavigate();
  const { query: gateways, notice } = useVpcFilteredQuery(useInternetGateways(), vpcIdsOf);
  const rows = useTagFilterRows(gateways.data);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const inlineEdit = useInlineNameEdit<WithTagValues<InternetGatewaySummary>>(
    'internet-gateways',
    (gateway) => gateway.internetGatewayId,
  );
  const collection = useEc2Collection(rows, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'internetGatewayId',
        propertyLabel: 'Internet gateway ID',
        groupValuesLabel: 'Internet gateway ID values',
        operators: [':', '=', '!='],
      },
      {
        key: 'state',
        propertyLabel: 'State',
        groupValuesLabel: 'State values',
        operators: [':', '=', '!='],
      },
      {
        key: 'vpcId',
        propertyLabel: 'VPC ID',
        groupValuesLabel: 'VPC ID values',
        operators: [':', '=', '!='],
      },
      {
        key: 'ownerId',
        propertyLabel: 'Owner',
        groupValuesLabel: 'Owner values',
        operators: [':', '=', '!='],
      },
      TAG_FILTER_PROPERTY,
    ],
    filteringPlaceholder: 'Find internet gateways by attribute or tag',
    empty: (
      <EmptyState
        title="No internet gateways"
        description="You don't have any internet gateways in this Region."
        action={
          <Button onClick={() => navigate(vpcPaths.createInternetGateway)}>
            Create internet gateway
          </Button>
        }
      />
    ),
    trackBy: 'internetGatewayId',
    pageSize,
  });
  const [selected] = currentSelection(
    collection.collectionProps.selectedItems,
    rows,
    (gateway) => gateway.internetGatewayId,
  );
  const actions = useInternetGatewayActions({
    internetGateway: selected,
    onDeleted: () => collection.actions.setSelectedItems([]),
  });

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.name
            ? `${selected.internetGatewayId} / ${selected.name}`
            : selected.internetGatewayId,
          content: <InternetGatewayDetailsContainer internetGateway={selected} />,
        }
      : {
          header: 'Select an internet gateway above',
          content: (
            <Box color="text-status-inactive">
              Select an internet gateway above to see its details.
            </Box>
          ),
        },
  );

  function onAction(id: string): void {
    if (id === 'create') navigate(vpcPaths.createInternetGateway);
    else if (id === 'view' && selected) {
      navigate(vpcPaths.internetGateway(selected.internetGatewayId));
    } else actions.onItemClick(id);
  }

  return (
    <>
      {gateways.error && gateways.data && (
        <ResourceErrorAlert
          error={gateways.error}
          resourceLabel="internet gateways"
          onRetry={() => void gateways.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        empty={
          gateways.error && !gateways.data ? (
            <ResourceErrorAlert
              error={gateways.error}
              resourceLabel="internet gateways"
              onRetry={() => void gateways.refetch()}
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
        variant="full-page"
        loading={gateways.isPending}
        loadingText="Loading internet gateways"
        columnDefinitions={COLUMNS}
        submitEdit={inlineEdit.submitEdit}
        ariaLabels={{
          ...inlineEdit.ariaLabels,
          selectionGroupLabel: 'Internet gateway selection',
          itemSelectionLabel: (_selection, gateway) => `Select ${gateway.internetGatewayId}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={gateways.data ? `(${gateways.data?.length ?? 0})` : undefined}
            description={notice}
            info={<InfoLink topic="Internet gateways" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh internet gateways"
                  loading={gateways.isFetching && !gateways.isPending}
                  onClick={() => void gateways.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'create', text: 'Create internet gateway' },
                    { id: 'view', text: 'View details', disabled: !selected },
                    ...actions.items,
                  ]}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(vpcPaths.createInternetGateway)}>
                  Create internet gateway
                </Button>
              </SpaceBetween>
            }
          >
            Internet gateways
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="internet gateways"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {actions.modals}
    </>
  );
}
