import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { vpcPaths } from '../vpc-paths';
import type { RouteTableSummary } from './route-table-types';
import { useDeleteRouteTable, useSetMainRouteTable } from './route-tables-queries';

const DELETE_CONFIRMATION = 'delete';
const MAIN_TABLE_DELETE_REASON =
  'The main route table cannot be deleted. Set another route table as the main route table first.';
const ALREADY_MAIN_REASON = 'This is already the main route table.';

type RouteTableModal = 'set-main' | 'delete' | 'tags';

interface SetMainModalProps {
  routeTable: RouteTableSummary;
  onDismiss: () => void;
}

function SetMainModal({ routeTable, onDismiss }: SetMainModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setMain = useSetMainRouteTable();

  function confirm(): void {
    setMain.mutate(routeTable.routeTableId, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `${routeTable.routeTableId} is now the main route table for ${routeTable.vpcId ?? 'its VPC'}.`,
        }),
      onError: (error) => reportError(error, 'Failed to set the main route table'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Set main route table"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setMain.isPending} onClick={confirm}>
              OK
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {`Are you sure that you want to set ${routeTable.routeTableId} as the main route table for VPC ${routeTable.vpcId ?? '-'}? Subnets that are not explicitly associated with a route table use the main route table.`}
    </Modal>
  );
}

interface DeleteModalProps {
  routeTable: RouteTableSummary;
  onDismiss: () => void;
  onDeleted: (routeTableId: string) => void;
}

/** A table with subnet associations answers DependencyViolation, shown in the dialog. */
function DeleteRouteTableModal({ routeTable, onDismiss, onDeleted }: DeleteModalProps) {
  const { notify } = useNotifications();
  const deleteTable = useDeleteRouteTable();
  const [error, setError] = useState<ApiError | null>(null);

  function confirm(): void {
    deleteTable.mutate(routeTable.routeTableId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted route table ${routeTable.routeTableId}`,
        });
        onDismiss();
        onDeleted(routeTable.routeTableId);
      },
      onError: setError,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete route table"
      confirmationText={DELETE_CONFIRMATION}
      fieldLabel={`To confirm deletion, type "${DELETE_CONFIRMATION}" in the field:`}
      confirmLabel="Delete"
      loading={deleteTable.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Are you sure that you want to delete the route table <b>{routeTable.routeTableId}</b>
          {routeTable.name ? ` (${routeTable.name})` : ''}?
        </Box>
        {error && (
          <Alert type="error" header={`Failed to delete route table ${routeTable.routeTableId}`}>
            {error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

interface RouteTableActionsOptions {
  routeTable: RouteTableSummary | undefined;
  onDeleted: (routeTableId: string) => void;
}

interface RouteTableActions {
  items: ButtonDropdownProps.Item[];
  onItemClick: (id: string) => void;
  modals: ReactNode;
}

/**
 * The route table items of the Actions menu, shared by the list and the details page: "Set
 * main route table", "Edit subnet associations", "Edit edge associations", "Edit route propagation",
 * "Edit routes", "Manage tags", "Delete route table", with their dialogs.
 */
export function useRouteTableActions({
  routeTable,
  onDeleted,
}: RouteTableActionsOptions): RouteTableActions {
  const navigate = useNavigate();
  // The dialog keeps its table: a deleted one leaves the list before the dialog has reported it
  const [dialog, setDialog] = useState<{
    kind: RouteTableModal;
    routeTable: RouteTableSummary;
  } | null>(null);
  const isMain = routeTable?.main ?? false;

  const items: ButtonDropdownProps.Item[] = [
    {
      id: 'set-main',
      text: 'Set main route table',
      disabled: !routeTable || isMain,
      disabledReason: isMain ? ALREADY_MAIN_REASON : undefined,
    },
    { id: 'edit-associations', text: 'Edit subnet associations', disabled: !routeTable },
    { id: 'edit-edge-associations', text: 'Edit edge associations', disabled: !routeTable },
    { id: 'edit-route-propagation', text: 'Edit route propagation', disabled: !routeTable },
    { id: 'edit-routes', text: 'Edit routes', disabled: !routeTable },
    { id: 'tags', text: 'Manage tags', disabled: !routeTable },
    {
      id: 'delete',
      text: 'Delete route table',
      disabled: !routeTable || isMain,
      disabledReason: isMain ? MAIN_TABLE_DELETE_REASON : undefined,
    },
  ];

  function onItemClick(id: string): void {
    if (!routeTable) return;
    if (id === 'edit-associations') {
      navigate(vpcPaths.editSubnetAssociations(routeTable.routeTableId));
    }
    if (id === 'edit-edge-associations') {
      navigate(vpcPaths.editEdgeAssociations(routeTable.routeTableId));
    }
    if (id === 'edit-route-propagation') {
      navigate(vpcPaths.editRoutePropagation(routeTable.routeTableId));
    }
    if (id === 'edit-routes') navigate(vpcPaths.editRoutes(routeTable.routeTableId));
    if (id === 'set-main' || id === 'delete' || id === 'tags') setDialog({ kind: id, routeTable });
  }

  const close = () => setDialog(null);
  const modals = dialog && (
    <>
      {dialog.kind === 'set-main' && (
        <SetMainModal routeTable={dialog.routeTable} onDismiss={close} />
      )}
      {dialog.kind === 'delete' && (
        <DeleteRouteTableModal
          routeTable={dialog.routeTable}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      )}
      {dialog.kind === 'tags' && (
        <VpcManageTagsModal
          resourceId={dialog.routeTable.routeTableId}
          tags={dialog.routeTable.tags}
          invalidates={['route-tables', 'subnets', 'vpcs']}
          onDismiss={close}
        />
      )}
    </>
  );

  return { items, onItemClick, modals };
}
