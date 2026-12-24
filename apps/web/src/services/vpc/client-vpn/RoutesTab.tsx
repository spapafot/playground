import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { formatValue } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { DescriptionField, isDescriptionValid } from '../components/DescriptionField';
import { EntriesTable } from '../components/EntriesTable';
import { getGoneReason } from '../components/gone-resource';
import { LookupSelect } from '../components/LookupSelect';
import { SubnetLink } from '../components/network-links';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import {
  clientVpnApi,
  type ClientVpnEndpointSummary,
  type ClientVpnRoute,
  type RouteKey,
} from './client-vpn-api';
import { getCidrError } from './client-vpn-form';
import { LOCAL_TARGET } from './client-vpn-pages';
import { useClientVpnChange, useClientVpnRoutes, useTargetNetworks } from './client-vpn-queries';

const CREATE = 'Create route';
const DELETE = 'Delete route';
const DESTINATION_EXAMPLE = '0.0.0.0/0';
const TARGET_CONTROL_ID = 'client-vpn-route-target';
/** The route that comes and goes with a target network. */
const ASSOCIATION_ORIGIN = 'associate';

const COLUMNS: TableProps.ColumnDefinition<ClientVpnRoute>[] = [
  {
    id: 'destinationCidrBlock',
    header: 'Destination CIDR',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ destinationCidrBlock }) => destinationCidrBlock,
    sortingField: 'destinationCidrBlock',
    isRowHeader: true,
  },
  {
    id: 'targetSubnetId',
    header: 'Target subnet',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ targetSubnetId }) =>
      targetSubnetId === LOCAL_TARGET ? LOCAL_TARGET : <SubnetLink subnetId={targetSubnetId} />,
    sortingField: 'targetSubnetId',
  },
  {
    id: 'type',
    header: 'Type',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ type }) => formatValue(type),
  },
  {
    id: 'origin',
    header: 'Origin',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ origin }) => formatValue(origin),
    sortingField: 'origin',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatValue(description),
  },
];

const describeRoute = ({ destinationCidrBlock, targetSubnetId }: RouteKey) =>
  `${destinationCidrBlock} to ${targetSubnetId}`;

interface DialogProps {
  endpointId: string;
  onDismiss: () => void;
}

function CreateRouteDialog({ endpointId, onDismiss }: DialogProps) {
  const [destination, setDestination] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const networks = useTargetNetworks(endpointId);
  const options = [
    ...(networks.data ?? []).flatMap(({ subnetId, vpcId }) =>
      subnetId ? [{ value: subnetId, label: subnetId, description: vpcId ?? undefined }] : [],
    ),
    {
      value: LOCAL_TARGET,
      label: LOCAL_TARGET,
      description: 'Traffic between the clients of this endpoint',
    },
  ];
  const destinationError = getCidrError(destination, DESTINATION_EXAMPLE);
  const route = {
    destinationCidrBlock: destination.trim(),
    targetSubnetId: target ?? '',
    description: description.trim(),
  };
  const isValid = !destinationError && target !== null && isDescriptionValid(description);
  return (
    <ActionDialog
      title={CREATE}
      confirmLabel={CREATE}
      action={useClientVpnChange((input: typeof route) =>
        clientVpnApi.createRoute(endpointId, input),
      )}
      toInput={() => (isValid ? route : null)}
      successText={`The route ${describeRoute(route)} was created.`}
      failureHeader="Failed to create the route"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField
            label="Route destination"
            description="The IPv4 CIDR block that clients reach through the endpoint. Use 0.0.0.0/0 for the internet."
            errorText={showErrors ? destinationError : undefined}
          >
            <Input
              value={destination}
              placeholder={DESTINATION_EXAMPLE}
              onChange={({ detail }) => setDestination(detail.value)}
            />
          </FormField>
          <FormField
            label="Subnet ID for target network association"
            description="The target network that sends the traffic on."
            controlId={TARGET_CONTROL_ID}
            errorText={showErrors && target === null ? 'Select a target network.' : undefined}
          >
            <LookupSelect
              controlId={TARGET_CONTROL_ID}
              lookup={networks}
              options={options}
              selectedValue={target}
              onChange={setTarget}
              resourceLabel="target networks"
              placeholder="Select a target network"
              invalid={showErrors && target === null}
            />
          </FormField>
          <DescriptionField value={description} showErrors={showErrors} onChange={setDescription} />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function DeleteRouteDialog({ endpointId, route, onDismiss }: DialogProps & { route: RouteKey }) {
  return (
    <ActionDialog
      title={DELETE}
      confirmLabel={DELETE}
      action={useClientVpnChange((key: RouteKey) => clientVpnApi.deleteRoute(endpointId, key))}
      toInput={() => route}
      successText={`The route ${describeRoute(route)} was deleted.`}
      failureHeader="Failed to delete the route"
      onDismiss={onDismiss}
    >
      <Box>Delete the route {describeRoute(route)}? Clients no longer use this path.</Box>
    </ActionDialog>
  );
}

/** The "Route table" tab. */
export function RoutesTab({ endpoint }: { endpoint: ClientVpnEndpointSummary }) {
  const { clientVpnEndpointId: endpointId } = endpoint;
  return (
    <EntriesTable
      title="Routes"
      query={useClientVpnRoutes(endpointId)}
      columns={COLUMNS}
      getKey={describeRoute}
      getTexts={(route) => [
        route.destinationCidrBlock,
        route.targetSubnetId,
        route.type,
        route.origin,
        route.state,
        route.description,
      ]}
      emptyDescription="A target network adds a route to its VPC."
      creation={{
        label: CREATE,
        disabledReason: getGoneReason(endpoint),
        renderDialog: (close) => <CreateRouteDialog endpointId={endpointId} onDismiss={close} />,
      }}
      actions={[
        {
          id: 'delete',
          text: DELETE,
          getDisabledReason: (route) =>
            route.origin === ASSOCIATION_ORIGIN
              ? 'Disassociate the target network to delete this route.'
              : getGoneReason(route),
          renderDialog: (route, close) => (
            <DeleteRouteDialog endpointId={endpointId} route={route} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
