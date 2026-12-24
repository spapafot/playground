import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { getGoneReason } from '../components/gone-resource';
import { SubnetLink, VpcLink } from '../components/network-links';
import { VpcField } from '../components/VpcField';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { clientVpnApi, type ClientVpnEndpointSummary, type TargetNetwork } from './client-vpn-api';
import { useClientVpnChange, useTargetNetworks } from './client-vpn-queries';

const ASSOCIATE = 'Associate target network';
const DISASSOCIATE = 'Disassociate target network';
const SUBNET_CONTROL_ID = 'client-vpn-target-subnet';

const COLUMNS: TableProps.ColumnDefinition<TargetNetwork>[] = [
  {
    id: 'associationId',
    header: 'Association ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ associationId }) => associationId,
    sortingField: 'associationId',
    isRowHeader: true,
  },
  {
    id: 'subnetId',
    header: 'Subnet ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ subnetId }) => <SubnetLink subnetId={subnetId} />,
    sortingField: 'subnetId',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ vpcId }) => <VpcLink vpcId={vpcId} />,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'securityGroupIds',
    header: 'Security groups',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ securityGroupIds }) => securityGroupIds.join(', ') || MISSING_VALUE,
  },
];

interface EndpointProps {
  endpoint: ClientVpnEndpointSummary;
}

function AssociateDialog({ endpoint, onDismiss }: EndpointProps & { onDismiss: () => void }) {
  const { clientVpnEndpointId: id } = endpoint;
  const [vpcId, setVpcId] = useState(endpoint.vpcId);
  const [subnetId, setSubnetId] = useState<string | null>(null);
  return (
    <ActionDialog
      title={ASSOCIATE}
      confirmLabel={ASSOCIATE}
      action={useClientVpnChange((subnet: string) => clientVpnApi.associate(id, subnet))}
      toInput={() => subnetId}
      successText={`Subnet ${subnetId} was associated with ${id}.`}
      failureHeader={`Failed to associate a target network with ${id}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          {endpoint.vpcId === null ? (
            <VpcField
              description="All target networks of an endpoint are in this VPC."
              controlId="client-vpn-target-vpc"
              vpcId={vpcId}
              errorText={showErrors && vpcId === null ? 'Select a VPC.' : undefined}
              onChange={(newVpcId) => {
                setVpcId(newVpcId);
                setSubnetId(null);
              }}
            />
          ) : (
            <FormField label="VPC">{endpoint.vpcId}</FormField>
          )}
          <FormField
            label="Choose a subnet to associate"
            description="An endpoint can have one subnet per Availability Zone."
            controlId={SUBNET_CONTROL_ID}
            errorText={showErrors && subnetId === null ? 'Select a subnet.' : undefined}
          >
            <SubnetSelect
              controlId={SUBNET_CONTROL_ID}
              vpcId={vpcId ?? undefined}
              selectedSubnetId={subnetId}
              disabled={vpcId === null}
              invalid={showErrors && subnetId === null}
              onChange={setSubnetId}
            />
          </FormField>
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function DisassociateDialog({
  endpointId,
  network: { associationId, subnetId },
  onDismiss,
}: {
  endpointId: string;
  network: TargetNetwork;
  onDismiss: () => void;
}) {
  return (
    <ActionDialog
      title={DISASSOCIATE}
      confirmLabel={DISASSOCIATE}
      action={useClientVpnChange((id: string) => clientVpnApi.disassociate(endpointId, id))}
      toInput={() => associationId}
      successText={`Subnet ${subnetId} was disassociated from ${endpointId}.`}
      failureHeader={`Failed to disassociate ${subnetId}`}
      onDismiss={onDismiss}
    >
      <Box>
        Disassociate {subnetId} from {endpointId}? Clients lose their connections through this
        subnet. Without a target network, no client can connect.
      </Box>
    </ActionDialog>
  );
}

/** The "Target network associations" tab. */
export function TargetNetworksTab({ endpoint }: EndpointProps) {
  const { clientVpnEndpointId: endpointId } = endpoint;
  return (
    <EntriesTable
      title="Target network associations"
      query={useTargetNetworks(endpointId)}
      columns={COLUMNS}
      getKey={(network) => network.associationId}
      getTexts={(network) => [
        network.associationId,
        network.subnetId,
        network.vpcId,
        network.state,
        ...network.securityGroupIds,
      ]}
      emptyDescription="Associate a subnet to connect the endpoint to its VPC."
      creation={{
        label: ASSOCIATE,
        disabledReason: getGoneReason(endpoint),
        renderDialog: (close) => <AssociateDialog endpoint={endpoint} onDismiss={close} />,
      }}
      actions={[
        {
          id: 'disassociate',
          text: DISASSOCIATE,
          getDisabledReason: ({ state }) =>
            state === 'disassociating' ? 'It is being disassociated.' : undefined,
          renderDialog: (network, close) => (
            <DisassociateDialog endpointId={endpointId} network={network} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
