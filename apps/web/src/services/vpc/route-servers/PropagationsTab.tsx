import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { LookupSelect } from '../components/LookupSelect';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useRouteTables } from '../route-tables/route-tables-queries';
import { formatIdWithName } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { NO_VPC_REASON } from './route-server-pages';
import {
  type RouteServerPropagation,
  routeServersApi,
  type RouteServerSummary,
} from './route-servers-api';
import { useRouteServerChange, useRouteServerPropagations } from './route-servers-queries';

const ENABLE = 'Enable propagation';
const DISABLE = 'Disable propagation';
const ROUTE_TABLE_CONTROL_ID = 'route-server-route-table';

const COLUMNS: TableProps.ColumnDefinition<RouteServerPropagation>[] = [
  {
    id: 'routeTableId',
    header: 'Route table ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ routeTableId }) => (
      <RouterLink href={vpcPaths.routeTable(routeTableId)}>{routeTableId}</RouterLink>
    ),
    sortingField: 'routeTableId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
];

interface EnableDialogProps {
  routeServerId: string;
  vpcId: string;
  /** The route tables that get the routes already. */
  takenIds: readonly string[];
  onDismiss: () => void;
}

function EnableDialog({ routeServerId, vpcId, takenIds, onDismiss }: EnableDialogProps) {
  const routeTables = useRouteTables(vpcId);
  const [routeTableId, setRouteTableId] = useState<string | null>(null);
  const errorText = 'Select a route table.';
  return (
    <ActionDialog
      title={ENABLE}
      confirmLabel={ENABLE}
      action={useRouteServerChange((id: string) =>
        routeServersApi.enablePropagation(routeServerId, id),
      )}
      toInput={() => routeTableId}
      successText={`The propagation to ${routeTableId} was enabled.`}
      failureHeader={`Failed to enable the propagation to ${routeTableId}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => {
        const isMissing = showErrors && routeTableId === null;
        return (
          <SpaceBetween size="l">
            <FormField label="Route server ID">{routeServerId}</FormField>
            <FormField
              label="Route table"
              description="The route table that gets the routes the route server learns."
              controlId={ROUTE_TABLE_CONTROL_ID}
              errorText={isMissing ? errorText : undefined}
            >
              <LookupSelect
                controlId={ROUTE_TABLE_CONTROL_ID}
                lookup={routeTables}
                options={(routeTables.data ?? [])
                  .filter((table) => !takenIds.includes(table.routeTableId))
                  .map((table) => ({
                    value: table.routeTableId,
                    label: formatIdWithName(table.routeTableId, table.name),
                  }))}
                selectedValue={routeTableId}
                onChange={setRouteTableId}
                resourceLabel="route tables"
                placeholder="Select a route table"
                empty="No route tables without a propagation"
                invalid={isMissing}
              />
            </FormField>
          </SpaceBetween>
        );
      }}
    </ActionDialog>
  );
}

interface DisableDialogProps {
  routeServerId: string;
  routeTableId: string;
  onDismiss: () => void;
}

function DisableDialog({ routeServerId, routeTableId, onDismiss }: DisableDialogProps) {
  return (
    <ActionDialog
      title={DISABLE}
      confirmLabel={DISABLE}
      action={useRouteServerChange((id: string) =>
        routeServersApi.disablePropagation(routeServerId, id),
      )}
      toInput={() => routeTableId}
      successText={`The propagation to ${routeTableId} was disabled.`}
      failureHeader={`Failed to disable the propagation to ${routeTableId}`}
      onDismiss={onDismiss}
    >
      <Box>
        Disable the propagation to {routeTableId}? The routes of the route server leave the route
        table.
      </Box>
    </ActionDialog>
  );
}

/** The "Propagations" tab: the route tables that get the routes of the route server. */
export function PropagationsTab({ routeServer }: { routeServer: RouteServerSummary }) {
  const { routeServerId, vpcId } = routeServer;
  const propagations = useRouteServerPropagations(routeServerId);
  return (
    <EntriesTable
      title="Propagations"
      query={propagations}
      columns={COLUMNS}
      getKey={(propagation) => propagation.routeTableId}
      getTexts={({ routeTableId, state }) => [routeTableId, state]}
      emptyDescription="No route table gets the routes of this route server."
      creation={{
        label: ENABLE,
        disabledReason: vpcId === null ? NO_VPC_REASON : undefined,
        renderDialog: (close) =>
          vpcId !== null && (
            <EnableDialog
              routeServerId={routeServerId}
              vpcId={vpcId}
              takenIds={(propagations.data ?? []).map((entry) => entry.routeTableId)}
              onDismiss={close}
            />
          ),
      }}
      actions={[
        {
          id: 'disable',
          text: DISABLE,
          getDisabledReason: ({ state }) =>
            state === 'available' ? undefined : 'It is still changing.',
          renderDialog: ({ routeTableId }, close) => (
            <DisableDialog
              routeServerId={routeServerId}
              routeTableId={routeTableId}
              onDismiss={close}
            />
          ),
        },
      ]}
    />
  );
}
