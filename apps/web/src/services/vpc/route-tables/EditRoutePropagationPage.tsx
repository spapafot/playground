import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useVirtualPrivateGateways } from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatIdWithName } from '../vpc-format';
import { virtualPrivateGatewayPaths, vpcPaths } from '../vpc-paths';
import type { RouteTableDetail } from './route-table-types';
import { useRouteTable, useSaveRoutePropagation } from './route-tables-queries';

const EDIT_PROPAGATION_TITLE = 'Edit route propagation';

interface PropagationFormProps {
  routeTable: RouteTableDetail;
  /** The gateway attached to the VPC of the table. */
  gateway: { id: string; name: string | null } | undefined;
}

function PropagationForm({ routeTable, gateway }: PropagationFormProps) {
  const { routeTableId, propagatingGatewayIds } = routeTable;
  const [isEnabled, setIsEnabled] = useState(
    gateway !== undefined && propagatingGatewayIds.includes(gateway.id),
  );
  return (
    <EditResourceForm
      flashId={`vpc-route-propagation-${routeTableId}`}
      update={useSaveRoutePropagation(routeTableId)}
      toInput={() => (gateway && isEnabled ? [gateway.id] : [])}
      successText={`You have successfully updated route propagation for ${routeTableId}.`}
      failureHeader="Failed to update route propagation"
      returnPath={vpcPaths.routeTable(routeTableId, 'route-propagation')}
    >
      {() => (
        <Container header={<Header variant="h2">Route table {routeTableId}</Header>}>
          {gateway ? (
            <FormField
              label={`Virtual private gateway ${formatIdWithName(gateway.id, gateway.name)}`}
              description="The gateway adds the routes of its VPN connections to this table."
            >
              <Checkbox checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
                Enable
              </Checkbox>
            </FormField>
          ) : (
            <Alert type="info">
              This VPC has no virtual private gateway.{' '}
              <RouterLink href={virtualPrivateGatewayPaths.list}>
                Open virtual private gateways
              </RouterLink>
            </Alert>
          )}
        </Container>
      )}
    </EditResourceForm>
  );
}

export function EditRoutePropagationPage() {
  const { routeTableId = '' } = useParams();
  const routeTable = useRouteTable(routeTableId);
  const gateways = useVirtualPrivateGateways();
  const attached = gateways.data?.find((gateway) => gateway.vpcId === routeTable.data?.vpcId);
  return (
    <ResourceDetailLayout
      id={routeTableId}
      heading={EDIT_PROPAGATION_TITLE}
      resourceType="route table"
      query={{
        data: gateways.data && routeTable.data,
        error: routeTable.error ?? gateways.error,
        isPending: routeTable.isPending || gateways.isPending,
        refetch: () => Promise.all([routeTable.refetch(), gateways.refetch()]),
      }}
      listHref={vpcPaths.routeTables}
      listTitle="Route tables"
    >
      {(loadedTable) => (
        <PropagationForm
          routeTable={loadedTable}
          gateway={attached && { id: attached.virtualPrivateGatewayId, name: attached.name }}
        />
      )}
    </ResourceDetailLayout>
  );
}
