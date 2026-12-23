import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ActionDialog } from '../components/ActionDialog';
import { getGoneReason, getNotAvailableReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { routeServersApi, type RouteServerSummary } from './route-servers-api';
import { useDeleteRouteServer, useRouteServerChange } from './route-servers-queries';
import { PersistRoutesFields } from './RouteServerFields';

const MODIFY_TITLE = 'Modify route server';

interface RouteServerDialogProps {
  routeServer: RouteServerSummary;
  onDismiss: () => void;
}

function ModifyDialog({ routeServer, onDismiss }: RouteServerDialogProps) {
  const { routeServerId } = routeServer;
  const [duration, setDuration] = useState(routeServer.persistRoutesDuration);
  return (
    <ActionDialog
      title={MODIFY_TITLE}
      confirmLabel="Save changes"
      action={useRouteServerChange((change: { persistRoutesDuration: number | null }) =>
        routeServersApi.updatePersistRoutes(routeServerId, change),
      )}
      toInput={() => ({ persistRoutesDuration: duration })}
      successText={`Route server ${routeServerId} was modified.`}
      failureHeader={`Failed to modify ${routeServerId}`}
      onDismiss={onDismiss}
    >
      <PersistRoutesFields duration={duration} onChange={setDuration} />
    </ActionDialog>
  );
}

export function useRouteServerActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<RouteServerSummary>> {
  const deletion = useDeleteRouteServer();
  return [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      getDisabledReason: getNotAvailableReason,
      renderDialog: (routeServer, close) => (
        <ModifyDialog routeServer={routeServer} onDismiss={close} />
      ),
    },
    {
      ...manageTagsAction<RouteServerSummary>(
        (routeServer) => routeServer.routeServerId,
        ['route-servers'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete route server',
      getDisabledReason: (routeServer) =>
        getGoneReason(routeServer) ??
        (routeServer.vpcId === null
          ? undefined
          : `Disassociate it from ${routeServer.vpcId} first.`),
      renderDialog: ({ routeServerId }, close) => (
        <DeleteResourceModal
          resourceType="route server"
          name={routeServerId}
          deletion={deletion}
          variables={routeServerId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
