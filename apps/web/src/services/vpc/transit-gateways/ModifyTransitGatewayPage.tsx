import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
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

interface ModifyDraft extends TransitGatewayDraft {
  associationTableId: string | null;
  propagationTableId: string | null;
  isEncrypted: boolean;
}

function toModifyDraft(gateway: TransitGatewaySummary): ModifyDraft {
  return {
    ...toTransitGatewayDraft(gateway),
    associationTableId: gateway.associationDefaultRouteTableId,
    propagationTableId: gateway.propagationDefaultRouteTableId,
    isEncrypted: gateway.encryptionState?.startsWith('enabl') ?? false,
  };
}

/** The settings of a draft, or null while a field is invalid. */
function toModifySettings(draft: ModifyDraft) {
  const settings = toTransitGatewaySettings(draft);
  const { associationTableId, propagationTableId, isEncrypted } = draft;
  const { defaultRouteTableAssociation, defaultRouteTablePropagation } = draft.options;
  if (settings?.amazonSideAsn === undefined) return null;
  if (defaultRouteTableAssociation && !associationTableId) return null;
  if (defaultRouteTablePropagation && !propagationTableId) return null;
  return {
    ...settings,
    encryptionSupport: isEncrypted,
    associationDefaultRouteTableId:
      (defaultRouteTableAssociation && associationTableId) || undefined,
    propagationDefaultRouteTableId:
      (defaultRouteTablePropagation && propagationTableId) || undefined,
  };
}

/** EC2 documents that it takes no ASN while the gateway has VPN attachments: send only changes. */
function toChanges(opened: ModifyDraft, draft: ModifyDraft): UpdateTransitGatewayInput | null {
  const next = toModifySettings(draft);
  if (!next) return null;
  const { cidrBlocks, ...changes } = changedValues(toModifySettings(opened) ?? {}, next);
  return {
    ...changes,
    ...(cidrBlocks && { cidrBlocks: toListEdit(opened.cidrBlocks, cidrBlocks) }),
    // A new default table does nothing while its option is off
    ...(changes.associationDefaultRouteTableId && { defaultRouteTableAssociation: true }),
    ...(changes.propagationDefaultRouteTableId && { defaultRouteTablePropagation: true }),
  };
}

function ModifyForm({ gateway }: { gateway: TransitGatewaySummary }) {
  const { transitGatewayId: id } = gateway;
  const [opened] = useState(() => toModifyDraft(gateway));
  const [draft, setDraft] = useState(opened);
  const { defaultRouteTableAssociation, defaultRouteTablePropagation } = draft.options;
  const update = (changes: Partial<ModifyDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useUpdateTransitGateway(id)}
      toInput={() => {
        const changes = toChanges(opened, draft);
        return changes && orUnchanged(changes);
      }}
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
                routeTableId={draft.associationTableId}
                showErrors={showErrors}
                onChange={(associationTableId) => update({ associationTableId })}
              />
            )}
            {defaultRouteTablePropagation && (
              <DefaultRouteTableField
                kind="propagation"
                transitGatewayId={id}
                routeTableId={draft.propagationTableId}
                showErrors={showErrors}
                onChange={(propagationTableId) => update({ propagationTableId })}
              />
            )}
            <Checkbox
              checked={draft.isEncrypted}
              description="Encrypt the traffic between the VPCs of the transit gateway."
              onChange={({ detail }) => update({ isEncrypted: detail.checked })}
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
