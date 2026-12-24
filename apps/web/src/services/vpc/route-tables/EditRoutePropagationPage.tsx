import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { UNCHANGED } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { hasSameEntries } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import type { VirtualPrivateGatewaySummary } from '../virtual-private-gateways/virtual-private-gateways-api';
import { useVirtualPrivateGateways } from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatIdWithName } from '../vpc-format';
import { virtualPrivateGatewayPaths, vpcPaths } from '../vpc-paths';
import type { RouteTableDetail } from './route-table-types';
import { useRouteTable, useSaveRoutePropagation } from './route-tables-queries';

const EDIT_PROPAGATION_TITLE = 'Edit route propagation';

interface Gateway {
  id: string;
  name: string | null;
}

interface PropagationFormProps {
  routeTable: RouteTableDetail;
  /** The gateway attached to the VPC of the table, and any other that still propagates to it. */
  gateways: readonly Gateway[];
}

/** A gateway that left the VPC can keep its propagation, so it stays in the form too. */
function toGateways(
  { vpcId, propagatingGatewayIds }: RouteTableDetail,
  gateways: readonly VirtualPrivateGatewaySummary[],
): Gateway[] {
  const attached = gateways
    .filter((gateway) => gateway.vpcId === vpcId)
    .map(({ virtualPrivateGatewayId, name }) => ({ id: virtualPrivateGatewayId, name }));
  const others = propagatingGatewayIds
    .filter((id) => !attached.some((gateway) => gateway.id === id))
    .map((id) => ({ id, name: null }));
  return [...attached, ...others];
}

function PropagationForm({ routeTable, gateways }: PropagationFormProps) {
  const { routeTableId } = routeTable;
  const [previousIds] = useState(routeTable.propagatingGatewayIds);
  const [enabledIds, setEnabledIds] = useState(previousIds);
  const setIsEnabled = (gatewayId: string, isEnabled: boolean) =>
    setEnabledIds((ids) => [
      ...ids.filter((id) => id !== gatewayId),
      ...(isEnabled ? [gatewayId] : []),
    ]);
  return (
    <EditResourceForm
      flashId={`vpc-route-propagation-${routeTableId}`}
      update={useSaveRoutePropagation(routeTableId)}
      toInput={() =>
        hasSameEntries(previousIds, enabledIds)
          ? UNCHANGED
          : { gatewayIds: enabledIds, previousGatewayIds: previousIds }
      }
      successText={`You have successfully updated route propagation for ${routeTableId}.`}
      failureHeader="Failed to update route propagation"
      returnPath={vpcPaths.routeTable(routeTableId, 'route-propagation')}
    >
      {() => (
        <Container header={<Header variant="h2">Route table {routeTableId}</Header>}>
          {gateways.length > 0 ? (
            <SpaceBetween size="l">
              <EmulatorLimitAlert limit="route-propagation" />
              {gateways.map(({ id, name }) => (
                <FormField
                  key={id}
                  label={`Virtual private gateway ${formatIdWithName(id, name)}`}
                  description="The gateway adds the routes of its VPN connections to this table."
                >
                  <Checkbox
                    checked={enabledIds.includes(id)}
                    onChange={({ detail }) => setIsEnabled(id, detail.checked)}
                  >
                    Enable
                  </Checkbox>
                </FormField>
              ))}
            </SpaceBetween>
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
  return (
    <ResourceDetailLayout
      id={routeTableId}
      heading={EDIT_PROPAGATION_TITLE}
      resourceType="route table"
      query={{
        data: gateways.data &&
          routeTable.data && {
            routeTable: routeTable.data,
            gateways: toGateways(routeTable.data, gateways.data),
          },
        error: routeTable.error ?? gateways.error,
        isPending: routeTable.isPending || gateways.isPending,
        refetch: () => Promise.all([routeTable.refetch(), gateways.refetch()]),
      }}
      listHref={vpcPaths.routeTables}
      listTitle="Route tables"
    >
      {(loaded) => <PropagationForm routeTable={loaded.routeTable} gateways={loaded.gateways} />}
    </ResourceDetailLayout>
  );
}
