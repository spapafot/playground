import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { DescriptionField } from '../components/DescriptionField';
import { transitGatewayPaths } from '../vpc-paths';
import {
  NEW_TRANSIT_GATEWAY,
  toTransitGatewaySettings,
  type TransitGatewayDraft,
} from './transit-gateway-form';
import { TransitGatewaySections } from './TransitGatewayFields';
import { useCreateTransitGateway } from './transit-gateways-queries';

export function CreateTransitGatewayPage() {
  const [draft, setDraft] = useState(NEW_TRANSIT_GATEWAY);
  const update = (changes: Partial<TransitGatewayDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  return (
    <CreateResourceForm
      resourceType="transit gateway"
      description="A transit gateway is a hub that connects your VPCs and your on-premises networks."
      paths={transitGatewayPaths}
      namePlaceholder="my-transit-gateway-01"
      creation={useCreateTransitGateway()}
      toSettings={() => toTransitGatewaySettings(draft)}
      getId={(gateway) => gateway.transitGatewayId}
      renderSections={(showErrors) => (
        <TransitGatewaySections
          draft={draft}
          showErrors={showErrors}
          onChange={update}
          isAsnOptional
        />
      )}
    >
      {(showErrors) => (
        <DescriptionField
          value={draft.description}
          showErrors={showErrors}
          onChange={(description) => update({ description })}
        />
      )}
    </CreateResourceForm>
  );
}
