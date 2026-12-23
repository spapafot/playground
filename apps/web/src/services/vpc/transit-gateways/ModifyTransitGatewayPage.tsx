import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DescriptionField } from '../components/DescriptionField';
import { EditResourceForm } from '../components/EditResourceForm';
import { isGone } from '../components/gone-resource';
import { toListEdit } from '../components/list-edit';
import { LookupSelect } from '../components/LookupSelect';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useTransitGatewayRouteTables } from '../transit-gateway-route-tables/route-tables-queries';
import { formatIdWithName } from '../vpc-format';
import { transitGatewayPaths } from '../vpc-paths';
import { MODIFY_TITLE } from './transit-gateway-pages';
import {
  toTransitGatewayDraft,
  toTransitGatewaySettings,
  type TransitGatewayDraft,
} from './transit-gateway-form';
import { TransitGatewaySections } from './TransitGatewayFields';
import type { TransitGatewaySummary, UpdateTransitGatewayInput } from './transit-gateways-api';
import { useTransitGateway, useUpdateTransitGateway } from './transit-gateways-queries';

interface DefaultRouteTableFieldProps {
  kind: 'association' | 'propagation';
  transitGatewayId: string;
  routeTableId: string | null;
  showErrors: boolean;
  onChange: (routeTableId: string) => void;
}

function DefaultRouteTableField({
  kind,
  transitGatewayId,
  routeTableId,
  showErrors,
  onChange,
}: DefaultRouteTableFieldProps) {
  const routeTables = useTransitGatewayRouteTables();
  const controlId = `transit-gateway-${kind}-route-table`;
  return (
    <FormField
      label={`Default ${kind} route table`}
      controlId={controlId}
      errorText={showErrors && !routeTableId ? 'Select a route table.' : undefined}
    >
      <LookupSelect
        controlId={controlId}
        lookup={routeTables}
        options={(routeTables.data ?? [])
          .filter((table) => table.transitGatewayId === transitGatewayId && !isGone(table))
          .map((table) => ({
            value: table.routeTableId,
            label: formatIdWithName(table.routeTableId, table.name),
          }))}
        selectedValue={routeTableId}
        onChange={onChange}
        resourceLabel="route tables"
        placeholder="Select a route table"
      />
    </FormField>
  );
}

function ModifyForm({ gateway }: { gateway: TransitGatewaySummary }) {
  const { transitGatewayId: id } = gateway;
  const [previousCidrBlocks] = useState(gateway.cidrBlocks);
  const [draft, setDraft] = useState(() => toTransitGatewayDraft(gateway));
  const [associationTableId, setAssociationTableId] = useState(
    gateway.associationDefaultRouteTableId,
  );
  const [propagationTableId, setPropagationTableId] = useState(
    gateway.propagationDefaultRouteTableId,
  );
  const [isEncrypted, setIsEncrypted] = useState(
    gateway.encryptionState?.startsWith('enabl') ?? false,
  );
  const { defaultRouteTableAssociation, defaultRouteTablePropagation } = draft.options;
  const update = (changes: Partial<TransitGatewayDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function toInput(): UpdateTransitGatewayInput | null {
    const settings = toTransitGatewaySettings(draft);
    if (settings?.amazonSideAsn === undefined) return null;
    if (defaultRouteTableAssociation && !associationTableId) return null;
    if (defaultRouteTablePropagation && !propagationTableId) return null;
    return {
      ...settings,
      amazonSideAsn: settings.amazonSideAsn,
      cidrBlocks: toListEdit(previousCidrBlocks, settings.cidrBlocks),
      encryptionSupport: isEncrypted,
      ...(defaultRouteTableAssociation && associationTableId
        ? { associationDefaultRouteTableId: associationTableId }
        : {}),
      ...(defaultRouteTablePropagation && propagationTableId
        ? { propagationDefaultRouteTableId: propagationTableId }
        : {}),
    };
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useUpdateTransitGateway(id)}
      toInput={toInput}
      successText={`Transit gateway ${id} was modified.`}
      failureHeader={`Failed to modify ${id}`}
      returnPath={transitGatewayPaths.details(id)}
    >
      {(showErrors) => [
        <Container key="details" header={<Header variant="h2">Transit gateway {id}</Header>}>
          <DescriptionField
            value={draft.description}
            showErrors={showErrors}
            onChange={(description) => update({ description })}
          />
        </Container>,
        <TransitGatewaySections
          key="sections"
          draft={draft}
          showErrors={showErrors}
          onChange={update}
          isAsnOptional={false}
        >
          <SpaceBetween size="l">
            {defaultRouteTableAssociation && (
              <DefaultRouteTableField
                kind="association"
                transitGatewayId={id}
                routeTableId={associationTableId}
                showErrors={showErrors}
                onChange={setAssociationTableId}
              />
            )}
            {defaultRouteTablePropagation && (
              <DefaultRouteTableField
                kind="propagation"
                transitGatewayId={id}
                routeTableId={propagationTableId}
                showErrors={showErrors}
                onChange={setPropagationTableId}
              />
            )}
            <Checkbox
              checked={isEncrypted}
              description="Encrypt the traffic between the VPCs of the transit gateway."
              onChange={({ detail }) => setIsEncrypted(detail.checked)}
            >
              Encryption support
            </Checkbox>
          </SpaceBetween>
        </TransitGatewaySections>,
      ]}
    </EditResourceForm>
  );
}

export function ModifyTransitGatewayPage() {
  const { transitGatewayId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={transitGatewayId}
      heading={MODIFY_TITLE}
      resourceType="transit gateway"
      query={useTransitGateway(transitGatewayId)}
      listHref={transitGatewayPaths.list}
      listTitle="Transit gateways"
    >
      {(gateway) => <ModifyForm gateway={gateway} />}
    </ResourceDetailLayout>
  );
}
