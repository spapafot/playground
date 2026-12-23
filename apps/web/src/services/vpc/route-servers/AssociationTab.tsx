import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ActionDialog } from '../components/ActionDialog';
import { getGoneReason } from '../components/gone-resource';
import { CopyableVpcLink } from '../components/network-links';
import { VpcField } from '../components/VpcField';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { routeServersApi, type RouteServerSummary } from './route-servers-api';
import { useRouteServerChange } from './route-servers-queries';

const ASSOCIATE = 'Associate route server';
const DISASSOCIATE = 'Disassociate route server';
const ASSOCIATED = 'associated';

interface AssociationProps {
  routeServer: RouteServerSummary;
}

function AssociateDialog({ routeServer, onDismiss }: AssociationProps & { onDismiss: () => void }) {
  const { routeServerId } = routeServer;
  const [vpcId, setVpcId] = useState<string | null>(null);
  return (
    <ActionDialog
      title={ASSOCIATE}
      confirmLabel={ASSOCIATE}
      action={useRouteServerChange((id: string) => routeServersApi.associate(routeServerId, id))}
      toInput={() => vpcId}
      successText={`Route server ${routeServerId} was associated with ${vpcId}.`}
      failureHeader={`Failed to associate ${routeServerId}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField label="Route server ID">{routeServerId}</FormField>
          <VpcField
            label="VPC ID"
            description="A route server works in one VPC."
            controlId="route-server-vpc"
            vpcId={vpcId}
            errorText={showErrors && vpcId === null ? 'Select a VPC.' : undefined}
            onChange={setVpcId}
          />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function DisassociateDialog({
  routeServer,
  onDismiss,
}: AssociationProps & { onDismiss: () => void }) {
  const { routeServerId } = routeServer;
  // The refreshed route server has no VPC any more while the dialog still reports the success
  const [vpcId] = useState(routeServer.vpcId);
  return (
    <ActionDialog
      title={DISASSOCIATE}
      confirmLabel={DISASSOCIATE}
      action={useRouteServerChange(routeServersApi.disassociate)}
      toInput={() => routeServerId}
      successText={`Route server ${routeServerId} was disassociated from ${vpcId}.`}
      failureHeader={`Failed to disassociate ${routeServerId}`}
      onDismiss={onDismiss}
    >
      <Box>
        Disassociate {routeServerId} from {vpcId}? Its propagations end. Delete its route server
        endpoints first.
      </Box>
    </ActionDialog>
  );
}

/** The "Association" tab: the VPC of the route server. */
export function AssociationTab({ routeServer }: AssociationProps) {
  const { vpcId, associationState } = routeServer;
  const [openDialog, setOpenDialog] = useState<'associate' | 'disassociate' | null>(null);
  const goneReason = getGoneReason(routeServer);
  const closeDialog = () => setOpenDialog(null);
  const associateButton = (
    <Button
      disabled={goneReason !== undefined}
      disabledReason={goneReason}
      onClick={() => setOpenDialog('associate')}
    >
      {ASSOCIATE}
    </Button>
  );
  return (
    <div>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              vpcId !== null && (
                <Button
                  disabled={associationState !== ASSOCIATED}
                  onClick={() => setOpenDialog('disassociate')}
                >
                  {DISASSOCIATE}
                </Button>
              )
            }
          >
            Association
          </Header>
        }
      >
        {vpcId === null ? (
          <EmptyState
            title="No association"
            description="The route server does not work in a VPC yet."
            action={associateButton}
          />
        ) : (
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'VPC ID', value: <CopyableVpcLink vpcId={vpcId} /> },
              { label: 'State', value: <VpcStateIndicator state={associationState} /> },
            ]}
          />
        )}
      </Container>
      {openDialog === 'associate' && (
        <AssociateDialog routeServer={routeServer} onDismiss={closeDialog} />
      )}
      {openDialog === 'disassociate' && (
        <DisassociateDialog routeServer={routeServer} onDismiss={closeDialog} />
      )}
    </div>
  );
}
