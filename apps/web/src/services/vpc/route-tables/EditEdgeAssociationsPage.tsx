import Table, { type TableProps } from '@cloudscape-design/components/table';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { formatValue } from '../../ec2/ec2-format';
import { UNCHANGED } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { hasSameEntries } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { formatEdgeGatewayType } from './edge-gateways';
import type { RouteTableDetail, RouteTableSummary, RouteTargets } from './route-table-types';
import {
  useRouteTable,
  useRouteTables,
  useRouteTargets,
  useSaveEdgeAssociations,
} from './route-tables-queries';

/** One gateway of the VPC, or one that left it and still has its association. */
interface EdgeGatewayRow {
  gatewayId: string;
  name: string | null;
  state: string;
  /** The table the gateway uses today. */
  routeTable: RouteTableSummary | undefined;
}

const COLUMNS: TableProps.ColumnDefinition<EdgeGatewayRow>[] = [
  { id: 'name', header: 'Name', cell: (gateway) => formatValue(gateway.name) },
  {
    id: 'gatewayId',
    header: 'Gateway ID',
    cell: (gateway) => gateway.gatewayId,
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (gateway) => formatEdgeGatewayType(gateway.gatewayId) },
  {
    id: 'state',
    header: 'State',
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
  },
  {
    id: 'routeTable',
    header: 'Route table ID',
    cell: ({ routeTable }) =>
      formatValue(routeTable && formatIdWithName(routeTable.routeTableId, routeTable.name)),
  },
];

function toGatewayRows(
  routeTable: RouteTableDetail,
  targets: RouteTargets,
  allTables: readonly RouteTableSummary[],
): EdgeGatewayRow[] {
  const attached = [...targets['internet-gateway'], ...targets['virtual-private-gateway']].map(
    (gateway) => ({ gatewayId: gateway.id, name: gateway.name, state: 'attached' }),
  );
  const detached = routeTable.edgeAssociations
    .filter(({ gatewayId }) => !attached.some((gateway) => gateway.gatewayId === gatewayId))
    .map(({ gatewayId }) => ({ gatewayId, name: null, state: 'detached' }));
  return [...attached, ...detached].map((gateway) => ({
    ...gateway,
    routeTable: allTables.find((table) =>
      table.edgeAssociations.some(({ gatewayId }) => gatewayId === gateway.gatewayId),
    ),
  }));
}

interface EdgeAssociationsFormProps {
  routeTable: RouteTableDetail;
  gateways: readonly EdgeGatewayRow[];
}

function EdgeAssociationsForm({ routeTable, gateways }: EdgeAssociationsFormProps) {
  const { routeTableId } = routeTable;
  const [previousIds] = useState(() =>
    routeTable.edgeAssociations.map(({ gatewayId }) => gatewayId),
  );
  const [selectedIds, setSelectedIds] = useState(previousIds);
  return (
    <EditResourceForm
      flashId={`vpc-edge-associations-${routeTableId}`}
      update={useSaveEdgeAssociations(routeTableId)}
      toInput={() =>
        hasSameEntries(previousIds, selectedIds)
          ? UNCHANGED
          : { gatewayIds: selectedIds, previousGatewayIds: previousIds }
      }
      successText={`You have successfully updated edge associations for ${routeTableId}.`}
      failureHeader="Failed to update edge associations"
      returnPath={vpcPaths.routeTable(routeTableId, 'edge-associations')}
    >
      {() => (
        <Table
          items={gateways}
          trackBy="gatewayId"
          selectionType="multi"
          selectedItems={gateways.filter(({ gatewayId }) => selectedIds.includes(gatewayId))}
          onSelectionChange={({ detail }) =>
            setSelectedIds(detail.selectedItems.map(({ gatewayId }) => gatewayId))
          }
          columnDefinitions={COLUMNS}
          ariaLabels={{
            selectionGroupLabel: 'Gateway selection',
            allItemsSelectionLabel: () => 'Select all gateways',
            itemSelectionLabel: (_selection, { gatewayId }) => `Select ${gatewayId}`,
          }}
          header={
            <Header
              counter={`(${selectedIds.length}/${gateways.length})`}
              description="A gateway uses one route table. If you select a gateway of another table, it moves to this one."
            >
              Available gateways
            </Header>
          }
          empty={
            <EmptyState
              title="No gateways"
              description="This VPC has no internet gateway and no virtual private gateway."
            />
          }
        />
      )}
    </EditResourceForm>
  );
}

/** Edit edge associations: the internet and virtual private gateways of the table's VPC. */
export function EditEdgeAssociationsPage() {
  const { routeTableId = '' } = useParams();
  const routeTable = useRouteTable(routeTableId);
  const targets = useRouteTargets(routeTableId);
  const routeTables = useRouteTables();
  const gateways =
    routeTable.data && targets.data && routeTables.data
      ? toGatewayRows(routeTable.data, targets.data, routeTables.data)
      : undefined;
  return (
    <ResourceDetailLayout
      id={routeTableId}
      heading="Edit edge associations"
      resourceType="route table"
      query={{
        data: routeTable.data && gateways && { routeTable: routeTable.data, gateways },
        error: routeTable.error ?? targets.error ?? routeTables.error,
        isPending: routeTable.isPending || targets.isPending || routeTables.isPending,
        refetch: () =>
          Promise.all([routeTable.refetch(), targets.refetch(), routeTables.refetch()]),
      }}
      listHref={vpcPaths.routeTables}
      listTitle="Route tables"
    >
      {(loaded) => (
        <EdgeAssociationsForm routeTable={loaded.routeTable} gateways={loaded.gateways} />
      )}
    </ResourceDetailLayout>
  );
}
