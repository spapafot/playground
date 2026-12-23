import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { ResourceQuery } from '../../../components/ResourceTable';
import { formatStateLabel, MISSING_VALUE } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { UNCHANGED } from '../components/changed-values';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { RouteStatus } from '../route-tables/route-display';
import { attachmentColumns } from './entry-columns';
import { DESTINATION_ERROR, toDestination } from './route-destination';
import {
  routeTablesApi,
  type StaticRouteInput,
  type TransitGatewayRoute,
  type TransitGatewayRouteTableDetail,
} from './route-tables-api';
import { useRouteTableEntryChange } from './route-tables-queries';
import { isTargetMissing, NEW_TARGET, TargetFields, toTarget } from './TargetFields';

const COLUMNS: TableProps.ColumnDefinition<TransitGatewayRoute>[] = [
  {
    id: 'destination',
    header: 'CIDR',
    cell: (route) => route.destination,
    sortingField: 'destination',
    isRowHeader: true,
  },
  // Routes of the same block over several VPN tunnels share one row
  ...attachmentColumns<TransitGatewayRoute>((route) => route.attachments[0]),
  {
    id: 'type',
    header: 'Route type',
    cell: ({ type }) => (type ? formatStateLabel(type) : MISSING_VALUE),
    sortingField: 'type',
  },
  {
    id: 'state',
    header: 'Route state',
    minWidth: COLUMN_WIDTHS.state,
    cell: (route) => <RouteStatus state={route.state} />,
    sortingField: 'state',
  },
];

function getNotStaticReason({ type, prefixListId }: TransitGatewayRoute): string | undefined {
  if (prefixListId) return 'It comes from a prefix list reference.';
  return type === 'static' ? undefined : 'It is propagated by its attachment.';
}

interface DialogProps {
  routeTable: TransitGatewayRouteTableDetail;
  onDismiss: () => void;
}

interface RouteDialogProps extends DialogProps {
  route: TransitGatewayRoute;
}

function CreateDialog({ routeTable, onDismiss }: DialogProps) {
  const [cidr, setCidr] = useState('');
  const [target, setTarget] = useState(NEW_TARGET);
  const destination = toDestination(cidr);
  return (
    <ActionDialog
      title="Create static route"
      confirmLabel="Create static route"
      action={useRouteTableEntryChange((input: StaticRouteInput) =>
        routeTablesApi.createRoute(routeTable.routeTableId, input),
      )}
      toInput={() =>
        destination && !isTargetMissing(target) ? { destination, target: toTarget(target) } : null
      }
      successText={`The static route for ${destination} was created.`}
      failureHeader="Failed to create the static route"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField
            label="CIDR"
            description="The destination of the traffic, an IPv4 or IPv6 block."
            errorText={showErrors && !destination ? DESTINATION_ERROR : undefined}
          >
            <Input
              value={cidr}
              placeholder="10.0.0.0/16"
              onChange={({ detail }) => setCidr(detail.value)}
            />
          </FormField>
          <TargetFields
            transitGatewayId={routeTable.transitGatewayId}
            draft={target}
            showErrors={showErrors}
            onChange={setTarget}
          />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function ReplaceDialog({ routeTable, route, onDismiss }: RouteDialogProps) {
  const { destination, attachments } = route;
  const [opened] = useState({
    isBlackhole: attachments.length === 0,
    attachmentId: attachments[0]?.attachmentId ?? null,
  });
  const [target, setTarget] = useState(opened);

  function toInput() {
    if (isTargetMissing(target)) return null;
    const isSame = toTarget(target) === toTarget(opened);
    return isSame ? UNCHANGED : { destination, target: toTarget(target) };
  }

  return (
    <ActionDialog
      title="Replace static route"
      confirmLabel="Replace static route"
      action={useRouteTableEntryChange((input: StaticRouteInput) =>
        routeTablesApi.replaceRoute(routeTable.routeTableId, input),
      )}
      toInput={toInput}
      successText={`The static route for ${destination} was replaced.`}
      failureHeader="Failed to replace the static route"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField label="CIDR">{destination}</FormField>
          <TargetFields
            transitGatewayId={routeTable.transitGatewayId}
            draft={target}
            showErrors={showErrors}
            onChange={setTarget}
          />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function DeleteDialog({ routeTable, route, onDismiss }: RouteDialogProps) {
  const { destination } = route;
  return (
    <ActionDialog
      title="Delete static route"
      confirmLabel="Delete static route"
      action={useRouteTableEntryChange((input: string) =>
        routeTablesApi.deleteRoute(routeTable.routeTableId, input),
      )}
      toInput={() => destination}
      successText={`The static route for ${destination} was deleted.`}
      failureHeader="Failed to delete the static route"
      onDismiss={onDismiss}
    >
      <Box>Delete the static route for {destination}?</Box>
    </ActionDialog>
  );
}

interface TransitGatewayRoutesTabProps {
  routeTable: TransitGatewayRouteTableDetail;
  query: ResourceQuery<TransitGatewayRoute>;
}

/** The "Routes" tab. Only static routes can be changed; the others follow their attachment. */
export function TransitGatewayRoutesTab({ routeTable, query }: TransitGatewayRoutesTabProps) {
  return (
    <EntriesTable
      title="Routes"
      query={query}
      columns={COLUMNS}
      getKey={(route) => route.destination}
      getTexts={(route) => [
        route.destination,
        route.type,
        route.state,
        ...route.attachments.flatMap(({ attachmentId, resourceId }) => [attachmentId, resourceId]),
      ]}
      emptyDescription="Create a static route, or a propagation for the routes of an attachment."
      creation={{
        label: 'Create static route',
        renderDialog: (close) => <CreateDialog routeTable={routeTable} onDismiss={close} />,
      }}
      actions={[
        {
          id: 'replace',
          text: 'Replace static route',
          getDisabledReason: getNotStaticReason,
          renderDialog: (route, close) => (
            <ReplaceDialog routeTable={routeTable} route={route} onDismiss={close} />
          ),
        },
        {
          id: 'delete',
          text: 'Delete static route',
          getDisabledReason: getNotStaticReason,
          renderDialog: (route, close) => (
            <DeleteDialog routeTable={routeTable} route={route} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
