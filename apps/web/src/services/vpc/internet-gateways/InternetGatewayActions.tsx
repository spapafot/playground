import Box from '@cloudscape-design/components/box';
import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { vpcPaths } from '../vpc-paths';
import type { InternetGatewaySummary } from './internet-gateways-api';
import { useDeleteInternetGateway, useDetachInternetGateway } from './internet-gateways-queries';

const DETACH_CONFIRMATION = 'detach';
const DELETE_CONFIRMATION = 'delete';
const DELETE_ATTACHED_REASON = 'Detach the internet gateway from its VPC first.';
const ATTACH_ATTACHED_REASON = 'The internet gateway is already attached to a VPC.';

type GatewayModal = 'detach' | 'delete' | 'tags' | null;

interface InternetGatewayActionsOptions {
  /** The selected gateway; the items stay disabled without one. */
  internetGateway: InternetGatewaySummary | undefined;
  onDeleted: (internetGatewayId: string) => void;
}

interface InternetGatewayActions {
  items: ButtonDropdownProps.Item[];
  onItemClick: (id: string) => void;
  modals: ReactNode;
}

/**
 * The gateway items of the Actions menu, shared by the list and the details page: "Attach to
 * VPC", "Detach from VPC", "Manage tags", "Delete internet gateway", with their dialogs.
 */
export function useInternetGatewayActions({
  internetGateway,
  onDeleted,
}: InternetGatewayActionsOptions): InternetGatewayActions {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const detach = useDetachInternetGateway();
  const deleteGateway = useDeleteInternetGateway();
  const [modal, setModal] = useState<GatewayModal>(null);
  const isAttached = internetGateway?.state === 'attached';

  const items: ButtonDropdownProps.Item[] = [
    {
      id: 'attach',
      text: 'Attach to VPC',
      disabled: !internetGateway || isAttached,
      disabledReason: isAttached ? ATTACH_ATTACHED_REASON : undefined,
    },
    { id: 'detach', text: 'Detach from VPC', disabled: !internetGateway || !isAttached },
    { id: 'tags', text: 'Manage tags', disabled: !internetGateway },
    {
      id: 'delete',
      text: 'Delete internet gateway',
      disabled: !internetGateway || isAttached,
      disabledReason: isAttached ? DELETE_ATTACHED_REASON : undefined,
    },
  ];

  function onItemClick(id: string): void {
    if (!internetGateway) return;
    if (id === 'attach')
      navigate(vpcPaths.attachInternetGateway(internetGateway.internetGatewayId));
    if (id === 'detach' || id === 'delete' || id === 'tags') setModal(id);
  }

  function confirmDetach(gateway: InternetGatewaySummary): void {
    detach.mutate(gateway.internetGatewayId, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Internet gateway ${gateway.internetGatewayId} successfully detached from ${gateway.vpcId ?? 'its VPC'}`,
        }),
      onError: (error) => reportError(error, 'Failed to detach internet gateway'),
      onSettled: () => setModal(null),
    });
  }

  function confirmDelete(gateway: InternetGatewaySummary): void {
    deleteGateway.mutate(gateway.internetGatewayId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted internet gateway ${gateway.internetGatewayId}`,
        });
        onDeleted(gateway.internetGatewayId);
      },
      onError: (error) => reportError(error, 'Failed to delete internet gateway'),
      onSettled: () => setModal(null),
    });
  }

  const modals = internetGateway && (
    <>
      {modal === 'detach' && (
        <TypedConfirmationModal
          visible
          title="Detach from VPC"
          confirmationText={DETACH_CONFIRMATION}
          fieldLabel={`To confirm detachment, type "${DETACH_CONFIRMATION}" in the field:`}
          confirmLabel="Detach internet gateway"
          loading={detach.isPending}
          onConfirm={() => confirmDetach(internetGateway)}
          onDismiss={() => setModal(null)}
        >
          <Box variant="p">
            Are you sure that you want to detach the internet gateway{' '}
            <b>{internetGateway.internetGatewayId}</b> from VPC <b>{internetGateway.vpcId}</b>?
          </Box>
        </TypedConfirmationModal>
      )}
      {modal === 'delete' && (
        <TypedConfirmationModal
          visible
          title="Delete internet gateway"
          confirmationText={DELETE_CONFIRMATION}
          fieldLabel={`To confirm deletion, type "${DELETE_CONFIRMATION}" in the field:`}
          confirmLabel="Delete internet gateway"
          loading={deleteGateway.isPending}
          onConfirm={() => confirmDelete(internetGateway)}
          onDismiss={() => setModal(null)}
        >
          <Box variant="p">
            Are you sure that you want to delete the internet gateway{' '}
            <b>{internetGateway.internetGatewayId}</b>
            {internetGateway.name ? ` (${internetGateway.name})` : ''}?
          </Box>
        </TypedConfirmationModal>
      )}
      {modal === 'tags' && (
        <VpcManageTagsModal
          resourceId={internetGateway.internetGatewayId}
          tags={internetGateway.tags}
          invalidates={['internet-gateways', 'vpcs']}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );

  return { items, onItemClick, modals };
}
