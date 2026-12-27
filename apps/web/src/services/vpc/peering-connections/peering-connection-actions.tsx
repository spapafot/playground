import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { formatValue } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { useFormFlash } from '../../../shell/use-form-flash';
import { peeringConnectionPaths } from '../vpc-paths';
import { EDIT_DNS_SEGMENT, EDIT_DNS_TITLE } from './peering-connection-pages';
import type { PeeringConnectionSummary } from './peering-connections-api';
import {
  useAcceptPeeringConnection,
  useDeletePeeringConnection,
  useRejectPeeringConnection,
} from './peering-connections-queries';

const DELETE_CONFIRMATION = 'delete';
const PENDING_STATUS = 'pending-acceptance';
const ACTIVE_STATUS = 'active';
const NOT_PENDING_REASON = 'The request does not wait for an answer.';
const NOT_ACTIVE_REASON = 'The peering connection is not active.';
const CLOSED_REASON = 'The peering connection is closed. The emulator lists it until it restarts.';

interface PeeringDialogProps {
  connection: PeeringConnectionSummary;
  onDismiss: () => void;
}

function RequestDetails({
  connection: { requester, accepter },
}: Omit<PeeringDialogProps, 'onDismiss'>) {
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'Requester VPC', value: formatValue(requester.vpcId) },
        { label: 'Requester CIDRs', value: formatValue(requester.cidrBlocks.join(', ')) },
        { label: 'Accepter VPC', value: formatValue(accepter.vpcId) },
        { label: 'Requester owner ID', value: formatValue(requester.ownerId) },
      ]}
    />
  );
}

function AcceptModal({ connection, onDismiss }: PeeringDialogProps) {
  const { peeringConnectionId: id } = connection;
  return (
    <ActionDialog
      title="Accept VPC peering connection request"
      confirmLabel="Accept request"
      action={useAcceptPeeringConnection()}
      toInput={() => id}
      successText={`Peering connection ${id} is active. To send traffic through it, add a route to it in the route tables of both VPCs.`}
      failureHeader="Failed to accept the peering connection request"
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>Accept the request of peering connection {id}?</Box>
        <RequestDetails connection={connection} />
      </SpaceBetween>
    </ActionDialog>
  );
}

function RejectModal({ connection, onDismiss }: PeeringDialogProps) {
  const { peeringConnectionId: id } = connection;
  return (
    <ActionDialog
      title="Reject VPC peering connection request"
      confirmLabel="Reject request"
      action={useRejectPeeringConnection()}
      toInput={() => id}
      successText={`The request of peering connection ${id} was rejected.`}
      failureHeader="Failed to reject the peering connection request"
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>Reject the request of peering connection {id}? You can&apos;t undo this action.</Box>
        <RequestDetails connection={connection} />
      </SpaceBetween>
    </ActionDialog>
  );
}

interface DeletePeeringModalProps extends PeeringDialogProps {
  onDeleted?: () => void;
}

function DeletePeeringModal({ connection, onDismiss, onDeleted }: DeletePeeringModalProps) {
  const { peeringConnectionId: id } = connection;
  const flash = useFormFlash(`vpc-delete-${id}`);
  const [deletesRoutes, setDeletesRoutes] = useState(false);
  const deletion = useDeletePeeringConnection({ deletesRoutes });

  function confirmDelete(): void {
    deletion.mutate(id, {
      onSuccess: () => {
        flash.reportSuccess(`Peering connection ${id} was deleted.`);
        onDeleted?.();
      },
      onError: (error) => flash.reportFailure(error, 'Failed to delete peering connection'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete peering connection"
      confirmationText={DELETE_CONFIRMATION}
      fieldLabel={`To confirm deletion, type "${DELETE_CONFIRMATION}" in the field.`}
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Delete peering connection <b>{id}</b>? Traffic between the VPCs stops. You can&apos;t undo
          this action.
        </Box>
        <Checkbox
          checked={deletesRoutes}
          description="Otherwise the routes through the peering connection stay as blackhole routes."
          onChange={({ detail }) => setDeletesRoutes(detail.checked)}
        >
          Delete related route table entries
        </Checkbox>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

function isOpen({ status }: PeeringConnectionSummary): boolean {
  return status === PENDING_STATUS || status === ACTIVE_STATUS;
}

/** The Actions menu of the peering connections list and details. */
export function usePeeringConnectionActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<PeeringConnectionSummary>> {
  const navigate = useNavigate();
  const requirePending = ({ status }: PeeringConnectionSummary) =>
    status === PENDING_STATUS ? undefined : NOT_PENDING_REASON;
  return [
    {
      id: 'accept',
      text: 'Accept request',
      getDisabledReason: requirePending,
      renderDialog: (connection, close) => (
        <AcceptModal connection={connection} onDismiss={close} />
      ),
    },
    {
      id: 'reject',
      text: 'Reject request',
      getDisabledReason: requirePending,
      renderDialog: (connection, close) => (
        <RejectModal connection={connection} onDismiss={close} />
      ),
    },
    {
      id: 'edit-dns',
      text: EDIT_DNS_TITLE,
      getDisabledReason: ({ status }) => (status === ACTIVE_STATUS ? undefined : NOT_ACTIVE_REASON),
      onSelect: ({ peeringConnectionId }) =>
        navigate(peeringConnectionPaths.subpage(peeringConnectionId, EDIT_DNS_SEGMENT)),
    },
    manageTagsAction((connection) => connection.peeringConnectionId, ['peering-connections']),
    {
      id: 'delete',
      text: 'Delete peering connection',
      getDisabledReason: (connection) => (isOpen(connection) ? undefined : CLOSED_REASON),
      renderDialog: (connection, close) => (
        <DeletePeeringModal connection={connection} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
