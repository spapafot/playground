import { useState } from 'react';

import type { SubnetChoice } from './endpoint-form';
import { MANAGE_SUBNETS } from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { ManageEndpointForm, ManageEndpointPage } from './ManageEndpointPage';
import { ZoneSubnetsTable } from './ZoneSubnetsTable';

function SubnetsForm({ endpoint }: { endpoint: EndpointSummary }) {
  const [choices, setChoices] = useState<SubnetChoice[]>(() =>
    endpoint.subnetIds.map((subnetId) => ({ subnetId, ipv4Address: '' })),
  );
  const [showErrors, setShowErrors] = useState(false);
  const error = choices.length === 0 ? 'Choose at least one subnet.' : undefined;
  return (
    <ManageEndpointForm
      endpointId={endpoint.endpointId}
      page={MANAGE_SUBNETS}
      settingLabel="subnets"
      toInput={() => {
        setShowErrors(true);
        return error ? null : { subnetIds: choices.map((choice) => choice.subnetId) };
      }}
    >
      <ZoneSubnetsTable
        vpcId={endpoint.vpcId}
        choices={choices}
        errorText={showErrors ? error : undefined}
        onChange={setChoices}
      />
    </ManageEndpointForm>
  );
}

export function ManageSubnetsPage() {
  return (
    <ManageEndpointPage page={MANAGE_SUBNETS}>
      {(endpoint) => <SubnetsForm endpoint={endpoint} />}
    </ManageEndpointPage>
  );
}
