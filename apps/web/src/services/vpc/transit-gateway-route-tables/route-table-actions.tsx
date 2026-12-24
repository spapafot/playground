import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { getGoneReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import type { TransitGatewayRouteTableSummary } from './route-tables-api';
import { useDeleteTransitGatewayRouteTable } from './route-tables-queries';

interface DeleteDialogProps {
  routeTable: TransitGatewayRouteTableSummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteDialog({ routeTable, onDismiss, onDeleted }: DeleteDialogProps) {
  return (
    <DeleteResourceModal
      resourceType="transit gateway route table"
      name={routeTable.routeTableId}
      deletion={useDeleteTransitGatewayRouteTable()}
      variables={routeTable.routeTableId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its routes and propagations are deleted too. Delete its associations first.
    </DeleteResourceModal>
  );
}

export function getRouteTableActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TransitGatewayRouteTableSummary>> {
  return [
    {
      ...manageTagsAction<TransitGatewayRouteTableSummary>(
        (routeTable) => routeTable.routeTableId,
        ['transit-gateway-route-tables'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete transit gateway route table',
      getDisabledReason: (routeTable) =>
        getGoneReason(routeTable) ??
        (routeTable.isDefaultAssociation || routeTable.isDefaultPropagation
          ? 'It is a default route table of its transit gateway.'
          : undefined),
      renderDialog: (routeTable, close) => (
        <DeleteDialog routeTable={routeTable} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
